// صفحة الموعد: the booking, the examination and its report on one page, ending with a single
// "خلص واللي بعده" button. Same flow as the mobile app's VisitScreen.
'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, Chip, CircularProgress, Container, Dialog, DialogActions, DialogContent, DialogTitle, Drawer,
  FormControlLabel, IconButton, Paper, Snackbar, Stack, Switch, TextField, Typography, useMediaQuery,
} from '@mui/material';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import DescriptionIcon from '@mui/icons-material/Description';
import MedicationIcon from '@mui/icons-material/Medication';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import {
  doc, onSnapshot, getDoc, getDocs, collection, query, where, limit, serverTimestamp,
} from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { db } from '@/lib/firebase';
import { addDoc, updateDoc } from '@/lib/offlineFirestore';
import { useAuth } from '@/providers/AuthProvider';
import { dentalBookingLabel, getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import {
  STATUS_INFO, apptTotal, setQueueStatus, callNextPatient, subscribeDayAppointments, partitionQueue, minutesSince, isPaid,
  format12h, nameWithRelation, toYMD,
} from '@/lib/clinic/queue';
import { findFreeSlots, bookFollowUp, pickClinic, dayLabel } from '@/lib/clinic/booking';
import { requestVisitDraft, structureDictation, summarizePatient } from '@/lib/clinic/server';
import { createVisitDraft } from '@/lib/visit/draft';
import { addMeds, applyTemplate, listTests } from '@/lib/visit/templates';
import { pastVisits } from '@/lib/visit/history';
import { handNote, inactive, medicalRep, noteWithReport, physical, savesReportOnly } from '@/lib/visit/target';
import { listText, patientAlerts } from '@/lib/patientFile';
import AppointmentQueueCard from '@/components/clinic/AppointmentQueueCard';
import AttachmentsGallery from '@/components/clinic/AttachmentsGallery';
import ReportViewDialog from '@/components/reports/ReportViewDialog';
import AppointmentInfo, { longDate } from '@/components/visit/AppointmentInfo';
import PatientFilePanel from '@/components/visit/PatientFilePanel';
import MyTemplates from '@/components/visit/MyTemplates';
import FinishReview from '@/components/visit/FinishReview';
import DictationButton from '@/components/clinic/DictationButton';
import { clearDraft } from '@/lib/session/draft';
import { mergeSessions } from '@/lib/session/report';
import QuickRequests from '@/components/clinic/QuickRequests';
import { EgyptianDrugHelperStrip } from '@/components/ai/EgyptianDrugHelper';
import { dentalNotePrompt } from '@/components/dental/visitPrompts';
import { isDentistProfile, dentalAlerts } from '@/lib/dental';
import { detectSpecialty, getSpecialty, specialtyVisits, medAlerts } from '@/lib/specialties';
import { usePatientProblems, problemsSnapshot } from '@/lib/patientProblems';
import StepFlow from '@/components/ui/StepFlow';
import ClinicalNoteFields from '@/components/clinical/ClinicalNoteFields';
import { useDentalRecords } from '@/lib/dentalRecords';
import { checkMedicationSafetyWeb } from '@/lib/proactiveAI';

// Panels/dialogs open on demand — keep their JS out of the first visit load.
const SessionRecorder = dynamic(() => import('@/components/clinic/SessionRecorder'), { ssr: false });
const SavedSession = dynamic(() => import('@/components/clinic/SessionReportView').then((m) => m.SavedSession), { ssr: false });
const DentalCasePanel = dynamic(() => import('@/components/dental/DentalCasePanel'), { ssr: false });
const DentalVisitPanel = dynamic(() => import('@/components/dental/DentalVisitPanel'), { ssr: false });
const DentalCalculatorsDialog = dynamic(() => import('@/components/dental/DentalCalculatorsDialog'), { ssr: false });
const SpecialtyVisitPanel = dynamic(() => import('@/components/specialty/SpecialtyVisitPanel'), { ssr: false });
const SpecialtyPresets = dynamic(() => import('@/components/specialty/SpecialtyPresets'), { ssr: false });
const DentalNoteTemplates = dynamic(() => import('@/components/dental/DentalNoteTemplates'), { ssr: false });
const DentalRxPresets = dynamic(() => import('@/components/dental/DentalRxPresets'), { ssr: false });
const ClinicalCalculatorsDialog = dynamic(() => import('@/components/ai/ClinicalCalculatorsDialog'), { ssr: false });
const EgyptianDrugAlternativesDialog = dynamic(
  () => import('@/components/ai/EgyptianDrugHelper').then((m) => m.EgyptianDrugAlternativesDialog),
  { ssr: false }
);
import { fetchPatientLabHistory, findLatestCreatinine } from '@/lib/labTrends';

const EMPTY_MED = { name: '', dose: '', frequency: '', duration: '', notes: '' };
const REBOOK = [
  { days: 3, ar: '3 أيام', en: '3 days' }, { days: 7, ar: 'أسبوع', en: '1 week' },
  { days: 14, ar: 'أسبوعين', en: '2 weeks' }, { days: 30, ar: 'شهر', en: '1 month' },
];
const toWaDigits = (raw) => {
  let d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return '';
  if (!d.startsWith('20')) d = `20${d}`;
  return d;
};

/** The plan plus today's recorded procedures, without repeating the ones a reopened report already lists. */
const withProcedures = (plan, performed) => {
  const listed = new Set(String(plan || '').split(/[\n،]/).map((x) => x.trim()));
  const added = performed.map((row) => [row.procedure, row.tooth].filter(Boolean).join(' · ')).filter((x) => x && !listed.has(x));
  return [plan, added.join('، ')].filter(Boolean).join('\n');
};

/** This visit's reports: `own` is the one written on this page, here or on the phone; `linked` is all of them. */
const loadVisitReports = async (appointmentId, uid) => {
  const snap = await getDocs(query(collection(db, 'reports'), where('appointmentId', '==', appointmentId), where('doctorUID', '==', uid)));
  const linked = snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return { linked, own: linked.find((x) => x.source === 'visit_screen') || null };
};

const prescriptionText = (r, isAr) => {
  const lines = [isAr ? `روشتة — ${r.patientName}` : `Prescription — ${r.patientName}`];
  if (r.diagnosis) lines.push(`${isAr ? 'التشخيص' : 'Diagnosis'}: ${r.diagnosis}`);
  r.medicationsList.forEach((m, i) => lines.push(`${i + 1}. ${[m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' - ')}`));
  if (r.procedures) lines.push(`${isAr ? 'التعليمات' : 'Instructions'}: ${r.procedures}`);
  if (r.testsList?.length) lines.push(`${isAr ? 'تحاليل/أشعة' : 'Tests'}: ${r.testsList.map((x) => x.name).join(isAr ? '، ' : ', ')}`);
  lines.push(r.doctorName);
  return lines.join('\n');
};

const DRAFT_NOTE = {
  saved: { ar: 'المسودة محفوظة', en: 'Draft saved' },
  restored: { ar: 'رجّعنا اللي كنت كاتبه', en: 'Your unsaved work is back' },
  device: { ar: 'المسودة محفوظة على الجهاز ده', en: 'Draft kept on this device' },
  failed: { ar: 'المسودة مش محفوظة. احفظ التقرير قبل ما تخرج', en: 'Draft not saved. Save the report before leaving' },
};
function DraftNote({ status, t }) {
  const note = DRAFT_NOTE[status];
  return note ? <Typography role="status" variant="body2" fontWeight={700}>{t(note.ar, note.en)}</Typography> : null;
}

function Card({ icon, title, children, sx, hidden = false, id, ref }) {
  if (hidden) return null;
  return (
    <Paper ref={ref} id={id} elevation={0} sx={{ p: { xs: 2, md: 2.5 }, borderRadius: '16px', border: '1px solid', borderColor: 'divider', ...sx }}>
      {title ? (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
          {icon}
          <Typography fontWeight={900} fontSize={16}>{title}</Typography>
        </Stack>
      ) : null}
      {children}
    </Paper>
  );
}

const FIELD_NAMES = {
  complaint: ['الشكوى', 'Complaint'], findings: ['الكشف', 'Examination'], diagnosis: ['التشخيص', 'Diagnosis'], plan: ['الخطة', 'Plan'],
};

export default function AppointmentPage() {
  const router = useRouter();
  // /appointments/report?patientId=… is the same page for a patient who has no appointment today.
  const reportOnly = router.query.id === 'report';
  const reportPatientId = reportOnly && router.query.patientId ? String(router.query.patientId) : null;
  const appointmentId = reportOnly ? (reportPatientId ? `report_${reportPatientId}` : undefined) : router.query.id;
  const wantsReport = Boolean(router.query.report); // opened to write, even before the patient is in
  const { user } = useAuth();
  const uid = user?.uid;

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    return true;
  }, [router?.query]);
  const t = (ar, en) => (isArabic ? ar : en);
  const withLang = (p) => `${p}${p.includes('?') ? '&' : '?'}lang=${isArabic ? 'ar' : 'en'}`;

  const [booking, setBooking] = React.useState(null);
  const [notFound, setNotFound] = React.useState(false);
  const [patient, setPatient] = React.useState(null);
  const appt = React.useMemo(() => {
    if (!reportOnly) return booking;
    if (!reportPatientId || !uid) return null;
    const known = patient?.id === reportPatientId ? patient : {};
    return {
      id: `report_${reportPatientId}`, doctorId: uid, patientId: reportPatientId,
      patientName: known.name || known.name_ar || known.name_en || '', patientPhone: known.phone || known.mobile || '',
    };
  }, [reportOnly, reportPatientId, uid, booking, patient]);
  const [doctor, setDoctor] = React.useState(null);
  const [history, setHistory] = React.useState([]);
  const ownsAppt = !!uid && appt?.id === appointmentId && [appt?.doctorId, appt?.doctorUID, appt?.doctorUid].includes(uid);
  const dentist = isDentistProfile(doctor) && ownsAppt;
  const spec = !dentist && ownsAppt ? getSpecialty(detectSpecialty(doctor)) : null;
  const patientProblems = usePatientProblems({ doctorUid: spec?.problemSystem ? uid : null, patientId: appt?.patientId || appt?.patientUid || appt?.patientID || null, system: spec?.problemSystem });
  const prevVisit = React.useMemo(() => {
    const last = spec ? specialtyVisits(history, spec.key, uid)[0] : null;
    return last ? { values: last.specialtyData.values, date: last.date } : null;
  }, [history, spec, uid]);
  const [reports, setReports] = React.useState([]);
  const [linkedReports, setLinkedReports] = React.useState([]);
  const [viewReport, setViewReport] = React.useState(null);
  const [reportLoaded, setReportLoaded] = React.useState(false); // saving earlier could write a second report
  const [savedNote, setSavedNote] = React.useState(null); // what the saved report put in the appointment's note
  const [reportOpen, setReportOpen] = React.useState(false);
  const [detailsChoice, setDetailsChoice] = React.useState(null); // null: open until the report is
  const detailsOpen = detailsChoice ?? !reportOpen;
  const [, tick] = React.useState(0);

  const [vitals, setVitals] = React.useState({ bp: '', hr: '', temp: '', spo2: '', weight: '' });
  const vitalsLoaded = React.useRef(false);
  const reportVitals = React.useRef({}); // what the saved report says wins over the patient file

  const [noteTemplate, setNoteTemplate] = React.useState(null);
  const [form, setForm] = React.useState({ complaint: '', findings: '', diagnosis: '', plan: '' });
  const [step, setStep] = React.useState(0);
  const [requestsOpen, setRequestsOpen] = React.useState(false);
  const wide = useMediaQuery('(min-width: 1200px)', { noSsr: true });
  const [fileOpen, setFileOpen] = React.useState(null); // null: beside the report when there is room
  const showFile = fileOpen ?? wide;
  const visitSteps = dentist
    ? [
        { key: 'report', label: t('التقرير', 'Report') },
        { key: 'dental', label: t('الأسنان', 'Dental') },
        { key: 'vitals', label: t('العلامات', 'Vitals') },
        { key: 'follow', label: t('المتابعة', 'Follow-up') },
      ]
    : [
        { key: 'report', label: t('التقرير', 'Report') },
        ...(spec && !reportOnly ? [{ key: 'specialty', label: t(spec.panelAr, spec.panelEn) }] : []),
        { key: 'vitals', label: t('العلامات', 'Vitals') },
        { key: 'follow', label: t('المتابعة', 'Follow-up') },
      ];
  const activeStep = visitSteps[Math.min(step, visitSteps.length - 1)]?.key || 'report';
  const [meds, setMeds] = React.useState([{ ...EMPTY_MED }]);
  const [tests, setTests] = React.useState('');
  const [transcript, setTranscript] = React.useState('');
  const [toCheck, setToCheck] = React.useState([]); // what the last dictation may have got wrong
  const [dictationOpen, setDictationOpen] = React.useState(false);
  const [sessionRecord, setSessionRecord] = React.useState(null); // reviewed session waiting to be saved with the report
  const [sessionOpen, setSessionOpen] = React.useState(false);
  // While a session is open the header scrolls up until only its recording bar is left on screen.
  const [pinned, setPinned] = React.useState({ above: 0, height: 0 });
  const headerSpace = pinned.height;
  const headerWatch = React.useRef(null);
  const headerRef = React.useCallback((node) => {
    headerWatch.current?.disconnect();
    if (!node || !sessionOpen) { setPinned({ above: 0, height: 0 }); return; }
    headerWatch.current = new ResizeObserver(() => {
      const above = Math.max(0, node.lastElementChild.offsetTop - 8);
      setPinned({ above, height: node.offsetHeight - above + 8 });
    });
    headerWatch.current.observe(node);
  }, [sessionOpen]);
  const [dictating, setDictating] = React.useState(false);
  const [sendRx, setSendRx] = React.useState(true);
  const [savedReportId, setSavedReportId] = React.useState(null);
  const [dirty, setDirty] = React.useState(false);
  const [rxUrl, setRxUrl] = React.useState(null);
  const [draftStatus, setDraftStatus] = React.useState('');
  const draftRef = React.useRef(null);

  const [rebookDays, setRebookDays] = React.useState(null);
  const [slots, setSlots] = React.useState(null);
  const [slotsLoading, setSlotsLoading] = React.useState(false);
  const [booked, setBooked] = React.useState(null);
  const [slotToBook, setSlotToBook] = React.useState(null);

  const [finishing, setFinishing] = React.useState(false);
  const [review, setReview] = React.useState(false);
  const [pickedSlot, setPickedSlot] = React.useState(null); // booked when the visit is finished
  const [noFollowUp, setNoFollowUp] = React.useState(false);
  const [waitingNext, setWaitingNext] = React.useState(false);
  const [today, setToday] = React.useState([]);
  const [summary, setSummary] = React.useState({ loading: false, text: '', error: '' });
  const [toast, setToast] = React.useState(null);

  // Proactive AI: Calculators, Egyptian Drug Alternatives, Safety Check, Lab Trend
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [clinicalScores, setClinicalScores] = React.useState([]);
  const [labs, setLabs] = React.useState([]);
  const latestCreatinine = React.useMemo(() => findLatestCreatinine(labs), [labs]);
  const [altDialog, setAltDialog] = React.useState({ open: false, index: -1, drugName: '', matched: null });
  const [checkingSafety, setCheckingSafety] = React.useState(false);
  const [safetyReport, setSafetyReport] = React.useState(null);

  const notify = (text, severity = 'error', undo = null) => setToast({ text, severity, undo });

  // ── Load ──────────────────────────────────────────────
  React.useEffect(() => {
    if (!appointmentId) return undefined;
    // A new patient: reset the per-visit state.
    vitalsLoaded.current = false;
    reportVitals.current = {};
    setNoteTemplate(null);
    setForm({ complaint: '', findings: '', diagnosis: '', plan: '' });
    setMeds([{ ...EMPTY_MED }]);
    setSessionRecord(null); setSessionOpen(false); setBooking(null);
    setTests(''); setTranscript(''); setToCheck([]); setSavedReportId(null); setDirty(false); setRxUrl(null);
    setRebookDays(null); setSlots(null); setBooked(null); setWaitingNext(false);
    setReview(false); setPickedSlot(null); setNoFollowUp(false); setSendRx(true); setRequestsOpen(false); setToast(null);
    setPatient(null); setHistory([]); setReports([]); setNotFound(false); setStep(0);
    setLinkedReports([]); setViewReport(null); setReportLoaded(false); setSavedNote(null); setReportOpen(false); setDetailsChoice(null);
    setSummary({ loading: false, text: '', error: '' });
    setClinicalScores([]); setSafetyReport(null);
    if (reportOnly) return undefined;
    return onSnapshot(doc(db, 'appointments', String(appointmentId)), (snap) => {
      if (snap.exists()) setBooking({ id: snap.id, ...snap.data() });
      else setNotFound(true);
    }, (e) => { console.error('[Appointment] load', e?.message); setNotFound(true); });
  }, [appointmentId, reportOnly]);

  // Adding to a finished or past visit must not move today's queue.
  const saveOnly = reportOnly || (!!appt && savesReportOnly(appt, toYMD()));
  // The report comes first once the patient is in or the visit is over. It never closes by itself.
  const opensReport = reportOnly || wantsReport || (!!appt && appt.id === appointmentId && !inactive(appt) && (saveOnly || appt.queueStatus === 'in_room'));
  React.useEffect(() => { if (opensReport) setReportOpen(true); }, [opensReport, appointmentId]);

  React.useEffect(() => {
    if (reportOnly && router.isReady && !reportPatientId) router.replace(withLang('/visit/new'));
  }, [reportOnly, router.isReady, reportPatientId]);

  // ── Unsaved work ──────────────────────────────────────
  const draftData = React.useMemo(
    () => ({ form, meds, vitals, tests, transcript, clinicalScores }),
    [form, meds, vitals, tests, transcript, clinicalScores]
  );
  const serialized = React.useMemo(() => JSON.stringify(draftData), [draftData]);
  const latest = React.useRef('');
  latest.current = serialized;
  const applied = React.useRef(''); // what a restored draft put on screen: not a new change

  const showDraft = (d) => {
    const next = {
      form: { complaint: '', findings: '', diagnosis: '', plan: '', ...d.form },
      meds: d.meds?.length ? d.meds.map((m) => ({ ...EMPTY_MED, ...m })) : [{ ...EMPTY_MED }],
      vitals: { bp: '', hr: '', temp: '', spo2: '', weight: '', ...d.vitals },
      tests: d.tests || '', transcript: d.transcript || '', clinicalScores: d.clinicalScores || [],
    };
    if (d.vitals) { vitalsLoaded.current = true; setVitals(next.vitals); applied.current = JSON.stringify(next); }
    setForm(next.form); setMeds(next.meds); setTests(next.tests);
    setTranscript(next.transcript); setClinicalScores(next.clinicalScores);
    setDirty(true);
  };

  React.useEffect(() => {
    if (!appointmentId || !uid) return undefined;
    let active = true;
    setDraftStatus('');
    const draft = createVisitDraft({
      request: reportOnly ? null : requestVisitDraft, storage: localStorage, uid, visitId: String(appointmentId),
      onStatus: (status) => { if (active) setDraftStatus(status); },
    });
    draftRef.current = draft;
    const local = draft.peek();
    if (local) { showDraft(local); setReportOpen(true); }
    const ownReport = reportOnly ? Promise.resolve(null) : loadVisitReports(String(appointmentId), uid).then(({ linked, own }) => {
      if (!active) return null;
      setLinkedReports(linked);
      if (own) {
        setSavedReportId(own.id);
        setSavedNote({ diagnosis: own.diagnosis || '', plan: own.procedures || '' });
        setReportOpen(true);
        if (own.sessionRecord) setSessionRecord((x) => x || own.sessionRecord);
      }
      return own;
    }).catch((e) => { console.warn('[Appointment] reports', e?.message); return null; });
    ownReport.then(() => { if (active) setReportLoaded(true); });
    Promise.all([ownReport, draft.load()]).then(([report, saved]) => {
      if (!active) return;
      if (saved) setReportOpen(true);
      if (saved) showDraft(saved);
      else if (report && !local) {
        reportVitals.current = Object.fromEntries(Object.entries({ bp: report.vitalsBP, hr: report.vitalsHR, temp: report.vitalsTemp, spo2: report.vitalsSpO2 })
          .filter(([, value]) => value).map(([key, value]) => [key, String(value)]));
        setVitals((x) => ({ ...x, ...reportVitals.current }));
        // Anything typed while this was loading stays.
        setForm((x) => ({
          complaint: x.complaint || report.chiefComplaint || '', findings: x.findings || report.findings || '',
          diagnosis: x.diagnosis || report.diagnosis || '', plan: x.plan || report.procedures || '',
        }));
        if (report.medicationsList?.length) setMeds((x) => (x.some((m) => m.name.trim()) ? x : report.medicationsList.map((m) => ({ ...EMPTY_MED, ...m }))));
        setTests((x) => x || (report.testsList || []).map((y) => y.name).filter(Boolean).join('، '));
        setTranscript((x) => x || report.dictation || '');
        setClinicalScores((x) => (x.length ? x : report.clinicalScores || []));
      }
    });
    const onHide = () => { if (document.visibilityState === 'hidden') draft.flush(); };
    const onUnload = (e) => { if (draft.atRisk()) { e.preventDefault(); e.returnValue = ''; } };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
      draft.flush();
      if (draftRef.current === draft) draftRef.current = null;
    };
  }, [appointmentId, uid, reportOnly]);

  React.useEffect(() => {
    if (!dirty || applied.current === serialized) return;
    applied.current = '';
    draftRef.current?.change(draftData);
  }, [dirty, serialized, draftData]);

  React.useEffect(() => {
    if (!uid) return;
    getDoc(doc(db, 'doctors', uid)).then((s) => s.exists() && setDoctor(s.data())).catch(() => {});
  }, [uid]);

  const patientId = appt?.patientId || appt?.patientUid || appt?.patientID || null;
  const dental = useDentalRecords({doctorUid: dentist ? uid : null, patientId});
  const performed = dental.rows.filter(row => row.kind === 'performed' && row.appointmentId === appointmentId);
  const procedureSummary = performed.map(row => [row.procedure, row.tooth].filter(Boolean).join(' · ')).join('، ');

  React.useEffect(() => {
    setLabs([]);
    if (!patientId || !uid) return undefined;
    let active = true;
    fetchPatientLabHistory({ patientId, doctorUid: uid }).then((x) => { if (active) setLabs(x); }).catch(() => {});
    return () => { active = false; };
  }, [patientId, uid]);

  const applyEgyptianDrug = (index, drug) => {
    setMeds((arr) =>
      arr.map((x, j) =>
        j === index
          ? {
              ...x,
              name: drug.brand,
              dose: x.dose || drug.defaultDose || '',
              frequency: x.frequency || drug.defaultFrequency || '',
              duration: x.duration || drug.defaultDuration || '',
            }
          : x
      )
    );
    setDirty(true);
  };

  const handleInsertCalcScore = (score) => {
    if (!score?.reportLine) return;
    setClinicalScores((prev) => [
      ...prev.filter((s) => s.id !== score.id),
      { id: score.id, name: score.name, scoreText: score.scoreText, levelAr: score.levelAr, reportLine: score.reportLine },
    ]);
    setForm((f) => ({
      ...f,
      findings: f.findings ? `${f.findings}\n${score.reportLine}` : score.reportLine,
    }));
    setDirty(true);
    notify(t(`تم إدراج ${score.name} في التقرير`, `${score.name} inserted into report`), 'success');
  };

  const handleCheckSafety = async () => {
    const activeMeds = meds.filter((m) => m.name.trim());
    if (!activeMeds.length) {
      notify(t('اكتب اسم دواء واحد على الأقل للفحص', 'Add at least one medication to check'), 'warning');
      return;
    }
    setCheckingSafety(true);
    setSafetyReport(null);
    const res = await checkMedicationSafetyWeb({
      drugName: activeMeds.map((m) => [m.name, m.dose, m.frequency].filter(Boolean).join(' ')).join(', '),
      patientAge: patient?.age ? String(patient.age) : '',
      gender: patient?.gender || '',
      pregnant: Boolean(patient?.isPregnant),
      conditions: [listText(patient?.conditions), listText(patient?.chronicDiseases), form.diagnosis].filter(Boolean).join(', '),
      allergies: listText(patient?.allergies),
      currentMeds: listText(patient?.medications) || listText(patient?.currentMedications),
      language: isArabic ? 'ar' : 'en',
    });
    setCheckingSafety(false);
    if (res.success && res.data) setSafetyReport(res.data);
    else notify(res.error || t('تعذر فحص الأمان', 'Safety check failed'));
  };

  React.useEffect(() => {
    if (!patientId) return undefined;
    let active = true; // a slow reply about the previous patient must not land in this file
    const unsub = onSnapshot(doc(db, 'patients', patientId), (s) => {
      if (!s.exists()) return;
      const p = { id: s.id, ...s.data() };
      setPatient(p);
      if (!vitalsLoaded.current) {
        vitalsLoaded.current = true;
        setVitals({
          bp: p.bloodPressure ? String(p.bloodPressure) : '',
          hr: p.heartRate ? String(p.heartRate) : '',
          temp: p.temperature ? String(p.temperature) : '',
          spo2: p.oxygenSaturation ? String(p.oxygenSaturation) : '',
          weight: p.weight ? String(p.weight) : '',
          ...reportVitals.current,
        });
      }
    }, () => {});
    getDocs(query(collection(db, 'appointments'), where('patientId', '==', patientId), limit(60)))
      .then((s) => active && setHistory(s.docs.map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => a.id !== appointmentId)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))))
      .catch((e) => console.warn('[Visit] history', e?.message));
    if (uid) {
      getDocs(query(collection(db, 'reports'), where('doctorUID', '==', uid), where('patientID', '==', patientId), limit(60)))
        .then((s) => active && setReports(s.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.dateStr || b.date || '').localeCompare(String(a.dateStr || a.date || '')))))
        .catch((e) => console.warn('[Visit] reports', e?.message));
    }
    return () => { active = false; unsub(); };
  }, [patientId, appointmentId, uid]);

  React.useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // While waiting for the assistant to send the next patient in, open their visit automatically.
  React.useEffect(() => {
    if (!waitingNext || !uid) return undefined;
    return subscribeDayAppointments({ doctorUid: uid, date: toYMD() }, (list) => {
      setToday(list);
      const next = list.find((a) => a.queueStatus === 'in_room' && a.id !== appointmentId);
      if (next) router.replace(withLang(`/appointments/${next.id}`));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingNext, uid, appointmentId]);

  // ── Derived ───────────────────────────────────────────
  const todayYMD = toYMD();
  const visits = React.useMemo(
    () => pastVisits({ appointments: history, reports, today: todayYMD, currentId: appointmentId, currentReportId: savedReportId }),
    [history, reports, todayYMD, appointmentId, savedReportId]
  );
  const alerts = React.useMemo(
    () => (patient ? [...patientAlerts(patient, isArabic), ...(dentist ? dentalAlerts(patient) : [])] : []),
    [patient, isArabic, dentist]
  );
  const ownNote = handNote(appt?.doctorNote, savedNote);

  // Bookings made without a price take the doctor's own, so the payment button shows the right amount.
  const missingPrice = ownsAppt && !reportOnly && !inactive(appt) && !medicalRep(appt) && !appt.procedureKey && appt.doctorPrice == null && appt.checkupFee == null && !apptTotal(appt)
    ? Number(doctor?.checkupPrice || doctor?.price || 0) : 0;
  React.useEffect(() => {
    if (missingPrice) updateDoc(doc(db, 'appointments', String(appointmentId)), { doctorPrice: missingPrice }).catch(() => {});
  }, [missingPrice, appointmentId]);

  const hasReport = !!(sessionRecord || procedureSummary || form.complaint || form.findings || form.diagnosis || form.plan || meds.some((m) => m.name.trim()) || tests.trim());

  const patientContext = () => {
    const p = patient || {};
    return [
      p.age ? `Age ${p.age}` : '', p.gender ? `Gender ${p.gender}` : '',
      listText(p.conditions) ? `Conditions: ${listText(p.conditions)}` : '',
      listText(p.allergies) ? `Allergies: ${listText(p.allergies)}` : '',
      listText(p.medications) ? `Current meds: ${listText(p.medications)}` : '',
    ].filter(Boolean).join(', ');
  };

  // ── Actions ───────────────────────────────────────────
  const setF = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setDirty(true); };
  const setMed = (i, k, v) => { setMeds((m) => m.map((x, j) => (j === i ? { ...x, [k]: v } : x))); setDirty(true); };

  /** Adds a saved diagnosis or treatment to the report, keeping what is written, with a way back. */
  const addToReport = (template, message) => {
    const before = { form, meds, tests };
    const next = applyTemplate(before, template);
    if (!next.meds.length) next.meds = [{ ...EMPTY_MED }];
    const written = (x) => JSON.stringify([x.form, addMeds([], x.meds), x.tests]);
    setStep(0);
    setReportOpen(true);
    if (written(next) === written(before)) { notify(t('كله مكتوب في التقرير بالفعل', 'It is already in the report'), 'info'); return; }
    const show = (x) => { setForm(x.form); setMeds(x.meds); setTests(x.tests); setDirty(true); };
    show(next);
    notify(message, 'success', () => show(before));
  };

  const loadSlots = async (days) => {
    setPickedSlot(null);
    setNoFollowUp(false);
    setRebookDays(days);
    setSlots(null);
    setSlotsLoading(true);
    try {
      setSlots(await findFreeSlots({ doctorUid: uid, clinic: pickClinic(doctor, appt?.clinicId), afterDays: days }));
    } catch (e) {
      console.warn('[Visit] slots', e?.message);
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const onDictated = async (words) => {
    const res = await structureDictation({ transcript: words });
    if (!res.success || !res.data) return false;
    const d = res.data;
    const before = JSON.parse(latest.current); // with anything typed while this was being written
    // Dictation adds to what is already there instead of wiping it.
    const merge = (a, b) => (a && b ? `${a}\n${b}` : a || b || '');
    setTranscript((x) => (x ? `${x} ${words}` : words));
    setForm((f) => ({
      complaint: merge(f.complaint, d.complaint),
      findings: merge(f.findings, d.findings),
      diagnosis: merge(f.diagnosis, d.diagnosis),
      plan: merge(f.plan, d.plan),
    }));
    setVitals((x) => ({ ...x, ...d.vitals }));
    if (d.medications.length) setMeds((m) => [...m.filter((x) => x.name.trim()), ...d.medications.map((x) => ({ ...EMPTY_MED, ...x }))]);
    if (d.tests.length) setTests((x) => [...new Set([...listTests(x), ...d.tests])].join('، '));
    if (d.followUpDays && !booked) loadSlots(d.followUpDays);
    setToCheck(d.check);
    setDirty(true);
    notify(t('كلامك اتكتب في التقرير. راجعه قبل ما تحفظ.', 'Your words are in the report. Review it before saving.'), 'success', () => {
      setForm(before.form); setMeds(before.meds); setTests(before.tests); setVitals(before.vitals);
      setTranscript(before.transcript); setToCheck([]);
    });
    return true;
  };

  const book = async (slot) => {
    setSlotToBook(null);
    try {
      await bookFollowUp({ doctorUid: uid, doctor, clinic: pickClinic(doctor, appt?.clinicId), orig: reportOnly ? { ...appt, id: null } : appt, slot });
      setBooked(slot);
      setPickedSlot(null);
      return true;
    } catch (e) {
      if (e?.message === 'slot_taken') {
        notify(t('حد حجز الميعاد ده دلوقتي، اختار غيره.', 'Someone just took that slot, pick another one.'));
        loadSlots(rebookDays);
      } else notify(t('ماقدرناش نحجز الإعادة.', 'Could not book the follow-up.'));
      return false;
    }
  };

  /** Saves vitals + report, then opens WhatsApp with the prescription when asked. False if something failed. */
  const saveAll = async ({ send = false } = {}) => {
    const saving = serialized;
    try {
      // An old visit's numbers are not the patient's current ones.
      if (patientId && (reportOnly || !(String(appt?.date || todayYMD) < todayYMD))) {
        const p = patient || {};
        const changed = {};
        if (vitals.bp !== String(p.bloodPressure || '')) changed.bloodPressure = vitals.bp;
        if (vitals.hr !== String(p.heartRate || '')) changed.heartRate = vitals.hr;
        if (vitals.temp !== String(p.temperature || '')) changed.temperature = vitals.temp;
        if (vitals.spo2 !== String(p.oxygenSaturation || '')) changed.oxygenSaturation = vitals.spo2;
        if (vitals.weight !== String(p.weight || '')) changed.weight = vitals.weight;
        if (Object.keys(changed).length) await updateDoc(doc(db, 'patients', patientId), { ...changed, updatedAt: serverTimestamp() });
      }
      if ((hasReport || savedReportId) && dirty) {
        const now = new Date();
        const reportData = {
          titleAr: 'تقرير كشف', titleEn: 'Visit Report', type: 'clinical',
          chiefComplaint: form.complaint, findings: form.findings, diagnosis: form.diagnosis, procedures: withProcedures(form.plan, performed),
          vitalsBP: vitals.bp, vitalsHR: vitals.hr, vitalsTemp: vitals.temp, vitalsSpO2: vitals.spo2,
          patientID: patientId || '', patientId: patientId || '', patientName: appt?.patientName || '',
          appointmentId: reportOnly ? null : appointmentId,
          doctorUID: uid, doctorName: doctor?.name_ar || doctor?.name_en || 'Doctor',
          medicationsList: meds.filter((m) => m.name.trim()),
          testsList: listTests(tests).map((name) => ({ name, notes: '' })),
          clinicalScores: clinicalScores.length ? clinicalScores : null,
          dictation: transcript || null,
          ...(sessionRecord ? { sessionRecord } : {}),
          // Editing keeps the report's own date.
          ...(savedReportId ? { updatedAt: serverTimestamp() } : { createdAt: serverTimestamp(), date: now.toISOString(), dateStr: todayYMD }),
          source: 'visit_screen',
          ...(spec?.problemSystem && patientProblems.rows.length ? { specialtySnapshot: { key: spec.key, system: spec.problemSystem, ...problemsSnapshot(patientProblems.rows, appointmentId) } } : {}),
        };
        if (savedReportId) {
          await updateDoc(doc(db, 'reports', savedReportId), reportData);
        } else {
          const ref = await addDoc(collection(db, 'reports'), reportData);
          setSavedReportId(ref?.id || null);
        }
        if (!reportOnly) {
          await updateDoc(doc(db, 'appointments', appt.id), {
            doctorNote: noteWithReport({ diagnosis: form.diagnosis, plan: reportData.procedures }, ownNote),
            updatedAt: serverTimestamp(),
          });
          setSavedNote({ diagnosis: form.diagnosis, plan: reportData.procedures });
        }
        if (sessionRecord && !sessionOpen) clearDraft(localStorage, uid, appt.id);
      }
      if (send && meds.some((m) => m.name.trim())) sendPrescription();
      // Anything typed while this was saving is still unsaved, so its draft stays.
      if (latest.current === saving) { setDirty(false); draftRef.current?.clear(); }
      return true;
    } catch (e) {
      console.error('[Visit] save', e);
      notify(t('ماقدرناش نحفظ التقرير. اتأكد من النت.', 'Could not save the report. Check your connection.'));
      return false;
    }
  };

  // The web has no WhatsApp API key: open WhatsApp with the prescription ready to send.
  const phone = toWaDigits(appt?.patientPhone || patient?.phone || patient?.mobile || '');
  const sendPrescription = () => {
    if (!phone) return;
    const text = prescriptionText({
      patientName: appt?.patientName || '', doctorName: doctor?.name_ar || doctor?.name_en || 'Doctor', diagnosis: form.diagnosis,
      procedures: withProcedures(form.plan, performed), medicationsList: meds.filter((m) => m.name.trim()), testsList: listTests(tests).map((name) => ({ name })),
    }, isArabic);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    setSendRx(false); // one send per visit unless the doctor asks again
    setRxUrl(url);
    // Browsers may block a window opened after the save; the button under the report stays as a fallback.
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const finish = async (callNext) => {
    setFinishing(true);
    const ok = (!pickedSlot || booked || await book(pickedSlot)) && await saveAll({ send: sendRx });
    if (!ok) { setFinishing(false); return; } // the review stays open with what went wrong
    try {
      setReview(false);
      if (callNext) {
        await callNextPatient({ doctorUid: uid, currentUid: uid, inRoom: [appt] });
        setWaitingNext(true);
      } else {
        await setQueueStatus(appt, 'done');
        router.push(withLang('/'));
      }
    } catch (e) {
      notify(t('ماقدرناش ننهي الكشف.', 'Could not finish the visit.'));
    } finally {
      setFinishing(false);
    }
  };

  const saveReport = async () => {
    if (sessionOpen || dictationOpen) { askFinish(); return; }
    if (!hasReport && !savedReportId) {
      notify(t('اكتب حاجة في التقرير الأول.', 'Write something in the report first.'), 'warning');
      return;
    }
    setFinishing(true);
    if (await saveAll({ send: sendRx && !savedReportId })) notify(t('التقرير اتحفظ في ملف المريض', 'The report is saved in the patient file'), 'success');
    setFinishing(false);
  };

  const askFinish = () => {
    if (sessionOpen || dictationOpen) {
      setStep(visitSteps.findIndex((s) => s.key === 'report'));
      notify(sessionOpen
        ? t('فيه جلسة لسه ما اتضافتش للتقرير. أنهيها أو الغيها الأول.', 'A session has not been added to the report yet. Finish or discard it first.')
        : t('فيه إملاء لسه ما اتكتبش في التقرير. دوس «خلّصت، اكتب التقرير» أو الغيه.', 'Your dictation is not in the report yet. Press Done or cancel it.'), 'warning');
      return;
    }
    setReview(true);
  };

  const editFromReview = (target) => {
    setReview(false);
    setStep(0);
    // Once the dialog has closed and given focus back.
    setTimeout(() => {
      const field = document.getElementById(target === 'meds' ? 'visit-first-med' : 'visit-diagnosis');
      field?.scrollIntoView({ block: 'center' });
      field?.focus({ preventScroll: true });
    }, 300);
  };

  const runSummary = async () => {
    setSummary({ loading: true, text: '', error: '' });
    const res = await summarizePatient({ patient, reports, appointments: history, lang: isArabic ? 'ar' : 'en' });
    setSummary(res.success ? { loading: false, text: res.text, error: '' } : { loading: false, text: '', error: res.error || 'error' });
  };

  // ── Render ────────────────────────────────────────────
  const dir = isArabic ? 'rtl' : 'ltr';

  if (notFound) {
    return (
      <AppLayout title={reportOnly ? t('تقرير جديد', 'New report') : t('تفاصيل الموعد', 'Appointment details')} subtitle="">
        <Container sx={{ py: 6 }}><Alert severity="error">{t('الموعد مش موجود.', 'Appointment not found.')}</Alert></Container>
      </AppLayout>
    );
  }

  if (!appt) {
    return (
      <AppLayout title={reportOnly ? t('تقرير جديد', 'New report') : t('تفاصيل الموعد', 'Appointment details')} subtitle="">
        <Stack alignItems="center" sx={{ py: 10 }}><CircularProgress /></Stack>
      </AppLayout>
    );
  }

  if (waitingNext) {
    const { waiting } = partitionQueue(today);
    return (
      <AppLayout title={reportOnly ? t('تقرير جديد', 'New report') : t('تفاصيل الموعد', 'Appointment details')} subtitle="">
        <Container maxWidth="sm" sx={{ py: 8 }} dir={dir}>
          <Stack alignItems="center" spacing={2} textAlign="center">
            <NotificationsActiveIcon sx={{ fontSize: 56, color: '#059669' }} />
            <Typography variant="h5" fontWeight={900}>{t('اتبعت للمساعد', 'Sent to the assistant')}</Typography>
            <Typography color="text.secondary" fontWeight={600}>
              {t('أول ما يدخّل المريض اللي بعده، صفحة ميعاده هتفتح لوحدها.', 'As soon as the next patient goes in, their appointment page opens by itself.')}
            </Typography>
            <Typography fontWeight={900} sx={{ color: '#b45309' }}>
              {waiting[0] ? `${t('عليه الدور:', 'Up next:')} ${waiting[0].patientName}` : t('مفيش حد في الانتظار دلوقتي', 'Nobody is waiting right now')}
            </Typography>
            {waiting[0] ? (
              <Button
                fullWidth variant="contained" size="large"
                sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, borderRadius: 3, fontWeight: 900 }}
                onClick={() => setQueueStatus(waiting[0], 'in_room').catch(() => notify(t('تعذر إدخال المريض', 'Could not send the patient in')))}
              >
                {t('دخّله أنا', "I'll take them in")}
              </Button>
            ) : null}
            {rxUrl ? <Button component="a" href={rxUrl} target="_blank" rel="noopener noreferrer" variant="outlined">{t('افتح الروشتة على واتساب', 'Open the prescription in WhatsApp')}</Button> : null}
            <Button onClick={() => router.push(withLang('/'))}>{t('ارجع للرئيسية', 'Back to dashboard')}</Button>
          </Stack>
        </Container>
      </AppLayout>
    );
  }

  const typeInfo = getAppointmentTypeInfo(appt, isArabic);
  const inside = minutesSince(appt.enteredAt);
  const p = patient || {};
  const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: '10px' } };
  const gone = inactive(appt); // cancelled or no-show: nothing to examine
  const rep = medicalRep(appt); // no patient, so no report
  const writing = reportOpen && !rep && !gone;
  const needsAdmit = !saveOnly && !gone && physical(appt) && appt.queueStatus !== 'in_room';
  const statusInfo = STATUS_INFO[String(appt.status || 'pending').toLowerCase()] || STATUS_INFO.pending;
  const statusLabel = t(statusInfo.ar, statusInfo.en);
  const admit = () => setQueueStatus(appt, 'in_room').catch(() => notify(t('تعذر تحديث الحالة', 'Could not update the status')));
  const otherReports = linkedReports.filter((r) => !writing || r.id !== savedReportId);

  const filePanel = patientId ? (
    <PatientFilePanel
      key={patientId}
      patientId={patientId} doctorUid={uid} appointmentId={appt.id} visits={visits} labs={labs}
      summary={summary} onSummarize={runSummary}
      onRepeat={rep || gone ? null : (visit) => {
        if (!wide) setFileOpen(false);
        addToReport({ meds: visit.meds }, t('علاج الزيارة اللي فاتت اتضاف. راجع الجرعات.', 'The previous treatment was added. Check the doses.'));
      }}
      onInsertLab={rep || gone ? undefined : (line) => {
        setReportOpen(true);
        setForm((f) => ({ ...f, findings: f.findings ? `${f.findings}\n${line}` : line }));
        setDirty(true);
        notify(t('تمت إضافة ملخص التحليل للتقرير', 'Lab trend summary added to report'), 'success');
      }}
      patientContext={patientContext()} showLabTrend={!dentist} fileHref={withLang(`/patients/${patientId}`)}
      isArabic={isArabic} onClose={() => setFileOpen(false)}
    />
  ) : null;
  const facts = [
    p.age ? `${p.age} ${t('سنة', 'yrs')}` : '',
    p.gender ? (p.gender === 'male' ? t('ذكر', 'Male') : t('أنثى', 'Female')) : '',
    p.bloodType ? `${t('فصيلة', 'Blood')} ${p.bloodType}` : '',
    reportOnly ? t('تقرير من غير ميعاد', 'Report without an appointment') : medicalRep(appt) ? t('مندوب', 'Medical rep') : dentalBookingLabel(appt, isArabic) || typeInfo.label,
    isPaid(appt) ? t('مدفوع', 'Paid') : '',
    gone || (!saveOnly && !physical(appt)) ? statusLabel : saveOnly ? '' : inside != null ? t(`جوه من ${inside} د`, `In for ${inside} min`) : appt.queueStatus === 'in_room' ? t('دخل دلوقتي', 'Just went in') : t('لسه مادخلش', 'Not in yet'),
  ].filter(Boolean);

  return (
    <AppLayout title={reportOnly ? t('تقرير جديد', 'New report') : t('تفاصيل الموعد', 'Appointment details')} subtitle="">
      <Box dir={dir} sx={{ pb: 16, '& .MuiButton-startIcon': { marginInline: '0 6px' } }}>
        {/* Stays in sight while a session is open, so recording can always be paused. */}
        <Card ref={headerRef} sx={{ mb: 2, ...(sessionOpen ? { position: 'sticky', top: { xs: 68 - pinned.above, md: 82 - pinned.above }, zIndex: 30 } : {}) }}>
          <Stack direction="row" alignItems="center" gap={1.5}>
            <IconButton onClick={() => router.back()} aria-label={t('رجوع', 'Back')} edge="start">
              <ArrowBackIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />
            </IconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography component="h1" fontWeight={800} noWrap sx={{ fontSize: { xs: 19, md: 22 }, lineHeight: 1.4 }}>{nameWithRelation(appt, isArabic)}</Typography>
              <Typography variant="body2" color="text.secondary">{facts.join(isArabic ? '، ' : ', ')}</Typography>
            </Box>
            {writing ? <Box sx={{ display: { xs: 'none', sm: 'block' }, color: draftStatus === 'failed' ? 'error.main' : 'text.secondary' }}><DraftNote status={draftStatus} t={t} /></Box> : null}
            {patientId && !(wide && showFile) ? (
              <Button variant="outlined" startIcon={<FolderOpenIcon />} onClick={() => setFileOpen(true)} sx={{ fontWeight: 700, flexShrink: 0 }}>{t('ملف المريض', 'Patient file')}</Button>
            ) : null}
          </Stack>
          {alerts.length ? (
            <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1.25 }}>
              {alerts.map((a) => (
                <Chip
                  key={a.t} label={a.t} size="small" color={a.c === '#dc2626' ? 'error' : 'default'} variant={a.c === '#dc2626' ? 'filled' : 'outlined'}
                  sx={{ fontWeight: 700, height: 'auto', maxWidth: '100%', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.4 } }}
                />
              ))}
            </Stack>
          ) : null}
          {writing ? <Box sx={{ display: { xs: 'block', sm: 'none' }, mt: draftStatus ? 1 : 0, color: draftStatus === 'failed' ? 'error.main' : 'text.secondary' }}><DraftNote status={draftStatus} t={t} /></Box> : null}
          {uid && ownsAppt && !rep && !gone ? (
            <SessionRecorder
              key={appt.id} uid={uid} appointmentId={appt.id} isArabic={isArabic} micBusy={dictating} quiet={saveOnly} ready={reportLoaded}
              onOpenChange={(open) => { setSessionOpen(open); if (open) setReportOpen(true); }}
              onApply={(record, text) => {
                setSessionRecord((previous) => mergeSessions(previous, record));
                if (text) setForm((f) => ({ ...f, complaint: f.complaint ? `${f.complaint}\n${text}` : text }));
                setDirty(true);
                notify(t('اتضاف للتقرير. راجعه واحفظ.', 'Added to the report. Review it and save.'), 'success');
              }}
            />
          ) : null}
        </Card>

        <Box sx={{ display: 'grid', gridTemplateColumns: wide && showFile ? 'minmax(0, 1fr) 380px' : 'minmax(0, 1fr)', gap: 2, alignItems: 'start' }}>
          <Stack spacing={2} sx={{ minWidth: 0, ...(wide && !showFile ? { width: '100%', maxWidth: 960, mx: 'auto' } : {}) }}>
            {!reportOnly ? (
              <>
                <AppointmentQueueCard appointment={appt} isArabic={isArabic} onFinish={writing && (hasReport || sessionOpen || dictationOpen) ? askFinish : undefined} />
                <Card>
                  <Box
                    component="button" type="button" aria-expanded={detailsOpen} onClick={() => setDetailsChoice(!detailsOpen)}
                    sx={{ all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', borderRadius: '10px', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 4 } }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography fontWeight={900} fontSize={16}>{t('تفاصيل الموعد', 'Appointment details')}</Typography>
                      <Typography variant="body2" color="text.secondary">{[statusLabel, longDate(appt.date, isArabic), format12h(appt.time, isArabic)].filter(Boolean).join(isArabic ? '، ' : ', ')}</Typography>
                    </Box>
                    <ExpandMoreIcon sx={{ color: 'text.secondary', transform: detailsOpen ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
                  </Box>
                  {detailsOpen ? <Box sx={{ mt: 1.5 }}><AppointmentInfo appointment={appt} doctor={doctor} isArabic={isArabic} /></Box> : null}
                </Card>
              </>
            ) : null}
            {writing && needsAdmit ? (
              <Alert
                severity="warning" sx={{ borderRadius: '12px' }}
                action={(
                  <Button size="small" color="inherit" sx={{ fontWeight: 800 }} onClick={admit}>
                    {t('ابدأ الكشف', 'Start the visit')}
                  </Button>
                )}
              >
                {t('المريض لسه متعلّمش إنه دخل.', 'The patient is not marked as in the room yet.')}
              </Alert>
            ) : null}
            {appt.note ? (
              <Typography sx={{ whiteSpace: 'pre-wrap' }}><b>{t('الشكوى عند الحجز:', 'Complaint at booking:')}</b> {appt.note}</Typography>
            ) : null}
            {ownNote && reportLoaded ? (
              <Typography sx={{ whiteSpace: 'pre-wrap' }}><b>{t('ملاحظات الدكتور:', "Doctor's note:")}</b> {ownNote}</Typography>
            ) : null}
            {gone && !rep && patientId ? (
              <Button component={Link} href={withLang(`/visit/new?patientId=${encodeURIComponent(patientId)}`)} variant="outlined" startIcon={<DescriptionIcon />} sx={{ borderRadius: '10px', py: 1.25, fontWeight: 800 }}>
                {t('اكتب تقرير من غير ميعاد', 'Write a report without an appointment')}
              </Button>
            ) : null}
            {!reportOpen && !rep && !gone ? (
              <Button variant="outlined" startIcon={<DescriptionIcon />} onClick={() => setReportOpen(true)} sx={{ borderRadius: '10px', py: 1.25, fontWeight: 800 }}>
                {t('اكتب التقرير', 'Write the report')}
              </Button>
            ) : null}
            {writing ? (
              <>
            {draftStatus === 'conflict' ? (
              <Alert
                severity="warning" sx={{ borderRadius: 3, fontWeight: 700 }}
                action={(
                  <Stack direction="row" gap={1} flexWrap="wrap">
                    <Button size="small" color="inherit" variant="outlined" onClick={() => { const d = draftRef.current?.resolve('theirs'); if (d) showDraft(d); }}>
                      {t('هات النسخة التانية', 'Use the other copy')}
                    </Button>
                    <Button size="small" color="inherit" onClick={() => { setDraftStatus(''); draftRef.current?.resolve('mine'); }}>
                      {t('خلّي اللي هنا', 'Keep this one')}
                    </Button>
                  </Stack>
                )}
              >
                {t('الكشف ده اتكتب فيه كلام من جهاز تاني. تكمل على أنهي نسخة؟', 'This visit was also edited on another device. Which copy do you want?')}
              </Alert>
            ) : null}
            <StepFlow
              steps={visitSteps}
              value={Math.min(step, visitSteps.length - 1)}
              onChange={setStep}
              isArabic={isArabic}
              sticky={false}
            />
            {uid && doctor ? (
              <Card hidden={activeStep !== 'report'}>
                <MyTemplates
                  uid={uid} saved={doctor.visitTemplates} note={{ form, meds, tests }} notify={notify} isArabic={isArabic}
                  onSaved={(id, template) => setDoctor((d) => {
                    const visitTemplates = { ...d?.visitTemplates };
                    if (template) visitTemplates[id] = template; else delete visitTemplates[id];
                    return { ...d, visitTemplates };
                  })}
                  onApply={(x) => addToReport(x, t(`«${x.name}» اتضاف للتقرير`, `“${x.name}” added to the report`))}
                />
              {spec && <Box sx={{ mt: 1.5 }}>
                <SpecialtyPresets
                  spec={spec}
                  isArabic={isArabic}
                  dense
                  activeKey={noteTemplate?.key}
                  onApply={(template) => {
                    const written = Object.values(form).some(value => String(value || '').trim());
                    if (written && !window.confirm(t('هيتم استبدال اللي مكتوب في التقرير. تكمل؟','This replaces the text already written in the report. Continue?'))) return;
                    setForm({ complaint: template.complaint, findings: template.findings, diagnosis: template.diagnosis, plan: template.plan });
                    setNoteTemplate(template);
                    setDirty(true);
                  }}
                />
              </Box>}
              {dentist && <Box sx={{ mt: 1.5 }}>
                <DentalNoteTemplates
                  isArabic={isArabic}
                  dense
                  activeKey={noteTemplate?.key}
                  onApply={(template) => {
                    const written = Object.values(form).some(value => String(value || '').trim());
                    if (written && !window.confirm(t('هيتم استبدال اللي مكتوب في التقرير. تكمل؟','This replaces the text already written in the report. Continue?'))) return;
                    setForm({ complaint: template.complaint, findings: template.findings, diagnosis: template.diagnosis, plan: template.plan });
                    setNoteTemplate(template);
                    setDirty(true);
                  }}
                />
                {procedureSummary && <Typography variant="body2" sx={{ mt: 1, fontWeight: 700 }}>{procedureSummary}</Typography>}
              </Box>}
              </Card>
            ) : null}
            {activeStep === 'report' && sessionRecord ? <SavedSession record={sessionRecord} isArabic={isArabic} /> : null}
            {dentist && activeStep === 'dental' && patientId && (
              <DentalCasePanel
                key={appt.id}
                patientId={patientId}
                patientName={patient?.name || patient?.name_ar || appt.patientName || ''}
                doctorUid={uid}
                doctor={doctor}
                isArabic={isArabic}
                appointmentId={reportOnly ? null : appt.id}
                appointment={reportOnly ? null : appt}
                editable={!reportOnly}
                onInsert={(field, text) => {
                  const target = field === 'procedures' ? 'plan' : field;
                  setForm((f) => ({ ...f, [target]: f[target] ? `${f[target]}\n${text}` : text }));
                  setDirty(true);
                }}
              />
            )}
            {dentist && activeStep === 'dental' && dental.error && <Typography color="error">{t('تعذر تحميل سجل الأسنان','Could not load dental records')}</Typography>}
            {dentist && !reportOnly && activeStep === 'dental' && patient?.id === patientId && !dental.loading && !dental.error && <DentalVisitPanel key={appointmentId} doctor={doctor} doctorUid={uid} patient={patient} patientId={patientId} appointment={appt} rows={dental.rows} onProceduresChange={() => setDirty(true)} isArabic={isArabic}/>}
            {spec && !reportOnly && (
              <Box hidden={activeStep !== 'specialty'} sx={{ display: activeStep === 'specialty' ? 'block' : 'none' }}>
              <SpecialtyVisitPanel
                key={`${appt.id}:${spec.key}`}
                spec={spec}
                isArabic={isArabic}
                weight={vitals.weight || patient?.weight}
                initialValues={appt.specialtyData?.key === spec.key ? appt.specialtyData.values : undefined}
                previous={prevVisit}
                patientId={patientId}
                doctorUid={uid}
                appointmentId={appt.id}
                onProblemsChange={() => setDirty(true)}
                patientName={patient?.name || patient?.name_ar || appt.patientName || ''}
                doctorName={doctor?.name_ar || doctor?.name_en || ''}
                onSave={async (values) => {
                  try {
                    await updateDoc(doc(db, 'appointments', appt.id), { specialtyData: { key: spec.key, values, updatedAt: serverTimestamp() } });
                  } catch {
                    notify(t('تعذر حفظ بيانات الفحص', 'Could not save the exam data'));
                  }
                }}
                onInsert={(field, text) => {
                  if (!text) return;
                  if (field === 'tests') setTests((x) => [x, text].filter(Boolean).join('، '));
                  else setForm((f) => ({ ...f, findings: f.findings ? `${f.findings}\n${text}` : text }));
                  setDirty(true);
                }}
              />
              </Box>
            )}
            <Card hidden={activeStep !== 'vitals'} icon={<MonitorHeartIcon color="primary" fontSize="small" />} title={t('العلامات الحيوية', 'Vitals')}>
              <Stack direction="row" justifyContent="flex-end" sx={{ mb: 1.5, mt: -0.5 }}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<CalculateRoundedIcon fontSize="small" />}
                  onClick={() => setCalcOpen(true)}
                  sx={{
                    borderRadius: 2.5,
                    fontWeight: 800,
                    textTransform: 'none',
                  }}
                >
                  {dentist ? t('حاسبات الأسنان','Dental calculators') : t('حاسبات طبية (CHA₂DS₂ / eGFR / BMI)', 'Clinical Calculators')}
                </Button>
              </Stack>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1.2 }}>
                {[
                  ['bp', t('الضغط', 'BP'), '120/80'], ['hr', t('النبض', 'Pulse'), '80'], ['temp', t('الحرارة', 'Temp'), '37'],
                  ['spo2', t('الأكسجين %', 'SpO2 %'), '98'], ['weight', t('الوزن كجم', 'Weight kg'), '70'],
                ].map(([k, lbl, ph]) => (
                  <TextField
                    key={k} size="small" label={lbl} placeholder={ph} value={vitals[k]} sx={fieldSx}
                    onChange={(e) => { vitalsLoaded.current = true; setVitals((x) => ({ ...x, [k]: e.target.value })); setDirty(true); }}
                    inputProps={{ style: { textAlign: 'center', fontWeight: 800 }, dir: 'ltr' }}
                  />
                ))}
              </Box>
              {clinicalScores.length > 0 && (
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                  {clinicalScores.map((s) => (
                    <Chip
                      key={s.id}
                      size="small"
                      label={`${s.name}: ${s.scoreText}`}
                      sx={{ fontWeight: 700 }}
                    />
                  ))}
                </Stack>
              )}
            </Card>

            <Card hidden={activeStep !== 'report'} icon={<DescriptionIcon color="primary" fontSize="small" />} title={t('التقرير والروشتة', 'Report & prescription')}>
              <DictationButton key={String(appointmentId)} uid={uid} visitId={String(appointmentId)} disabled={sessionOpen} onListeningChange={setDictating} onOpenChange={setDictationOpen} onText={onDictated} isArabic={isArabic} />
              {toCheck.length ? (
                <Alert severity="warning" sx={{ mt: 1.5 }} onClose={() => setToCheck([])}>
                  {t('راجع دول قبل ما تحفظ: ', 'Check these before saving: ')}
                  <b>{toCheck.filter((x) => !x.said).map((x) => (x.drug ? t(`اسم وجرعة ${x.drug}`, `${x.drug} name and dose`) : FIELD_NAMES[x.field][isArabic ? 0 : 1])).join(isArabic ? '، ' : ', ')}</b>
                  {toCheck.filter((x) => x.said).map((x) => <Box key={x.said} dir="auto">{t('ما دخلش التقرير: ', 'Not in the report: ')}«{x.said}»</Box>)}
                </Alert>
              ) : null}
              {transcript ? (
                <Typography variant="body2" sx={{ mt: 1.5, bgcolor: 'action.hover', color: 'text.secondary', borderRadius: '10px', p: 1.2 }}>
                  {t('اللي اتقال:', 'Transcript:')} {transcript}
                </Typography>
              ) : null}

              <Box sx={{ mt: 2 }}>
                <ClinicalNoteFields
                  isArabic={isArabic}
                  isDental={dentist}
                  value={{ complaint: form.complaint, findings: form.findings, diagnosis: form.diagnosis, procedure: form.plan }}
                  onChange={(key, value) => setF(key === 'procedure' ? 'plan' : key, value)}
                  helper={(key) => (dentist && noteTemplate ? dentalNotePrompt(noteTemplate.key, key === 'procedure' ? 'plan' : key, isArabic) : undefined)}
                  fieldSx={fieldSx}
                  config={{
                    complaint: { minRows: 2 },
                    findings: { minRows: 2 },
                    diagnosis: { minRows: 2, id: 'visit-diagnosis' },
                    procedure: { minRows: 2 },
                  }}
                />
              </Box>

              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2.5, mb: 1 }}>
                <MedicationIcon color="primary" fontSize="small" />
                <Typography fontWeight={900}>{t('الأدوية', 'Medications')}</Typography>
              </Stack>
              {spec && (
                <Box sx={{ mb: 1.5 }}>
                  <SpecialtyPresets
                    spec={spec}
                    kind="rx"
                    isArabic={isArabic}
                    dense
                    onApply={(preset) => {
                      if (meds.some(m => m.name.trim()) && !window.confirm(t('هيتم استبدال الأدوية المكتوبة. تكمل؟','This replaces the medications already added. Continue?'))) return;
                      setMeds(preset.meds.map(med => ({ ...EMPTY_MED, ...med })));
                      setSendRx(false); setDirty(true);
                    }}
                  />
                </Box>
              )}
              {spec && medAlerts(meds, { conditions: [listText(patient?.conditions), listText(patient?.chronicDiseases)].join(' '), creatinine: latestCreatinine }, isArabic).map((a) => (
                <Alert key={a.text} severity={a.level} sx={{ mb: 1, borderRadius: 2.5, py: 0 }}>{a.text}</Alert>
              ))}
              {dentist && <Stack spacing={1}>
                <DentalRxPresets
                  isArabic={isArabic}
                  dense
                  onApply={(preset) => {
                    if (meds.some(m => m.name.trim()) && !window.confirm(t('هيتم استبدال الأدوية المكتوبة. تكمل؟','This replaces the medications already added. Continue?'))) return;
                    setMeds(preset.meds.map(med => ({ ...EMPTY_MED, ...med })));
                    setSendRx(false); setDirty(true);
                  }}
                />
                <Stack direction="row" flexWrap="wrap" gap={1}>
                  {['Ibuprofen','Paracetamol'].map(name => <Button size="small" key={name} disabled={meds.some(m=>m.name === name)} onClick={()=>{
                    setMeds(prev=>[...prev.filter(m=>m.name.trim()),{...EMPTY_MED,name}]);
                    setSendRx(false); setDirty(true);
                  }}>{name}</Button>)}
                </Stack>
              </Stack>}
              <Stack spacing={1.2}>
                {meds.map((m, i) => (
                  <Box key={i} sx={{ bgcolor: '#f8fafc', borderRadius: '12px', p: 1.2 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <TextField id={i === 0 ? 'visit-first-med' : undefined} size="small" fullWidth placeholder={t('اسم الدواء (عربي أو إنجليزي)', 'Drug name')} value={m.name} onChange={(e) => setMed(i, 'name', e.target.value)} sx={{ bgcolor: '#fff' }} />
                      <IconButton size="small" color="error" onClick={() => { setMeds((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [{ ...EMPTY_MED }])); setDirty(true); }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                    <EgyptianDrugHelperStrip
                      med={m}
                      isArabic={isArabic}
                      onSelectDrug={(drug) => applyEgyptianDrug(i, drug)}
                      onPickDose={(dose, drug) => {
                        setMeds((arr) =>
                          arr.map((x, j) => (j === i ? { ...x, dose, frequency: x.frequency || drug.defaultFrequency || '' } : x))
                        );
                        setDirty(true);
                      }}
                      onOpenAlternatives={(drugName, matched) => setAltDialog({ open: true, index: i, drugName, matched })}
                    />
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1 }}>
                      <TextField size="small" placeholder={t('الجرعة', 'Dose')} value={m.dose} onChange={(e) => setMed(i, 'dose', e.target.value)} sx={{ bgcolor: '#fff' }} />
                      <TextField size="small" placeholder={t('كام مرة', 'How often')} value={m.frequency} onChange={(e) => setMed(i, 'frequency', e.target.value)} sx={{ bgcolor: '#fff' }} />
                      <TextField size="small" placeholder={t('المدة', 'Duration')} value={m.duration} onChange={(e) => setMed(i, 'duration', e.target.value)} sx={{ bgcolor: '#fff' }} />
                    </Box>
                    {m.notes ? <Typography variant="caption" fontWeight={700} sx={{ color: '#d97706', display: 'block', mt: 0.5 }}>{m.notes}</Typography> : null}
                  </Box>
                ))}
              </Stack>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
                <Button startIcon={<AddIcon />} sx={{ fontWeight: 800 }} onClick={() => setMeds((x) => [...x, { ...EMPTY_MED }])}>
                  {t('دواء تاني', 'Add medication')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  onClick={handleCheckSafety}
                  disabled={checkingSafety}
                  startIcon={checkingSafety ? <CircularProgress size={14} color="inherit" /> : <SecurityRoundedIcon fontSize="small" />}
                  sx={{ borderRadius: 2.5, fontWeight: 800, textTransform: 'none' }}
                >
                  {t('فحص التعارضات (AI)', 'AI Safety Check')}
                </Button>
              </Stack>

              {safetyReport && (
                <Alert
                  severity={safetyReport.is_safe === false ? 'error' : 'success'}
                  icon={safetyReport.is_safe === false ? <SecurityRoundedIcon /> : <CheckCircleOutlineRoundedIcon />}
                  sx={{ mt: 1.5, borderRadius: 2.5 }}
                >
                  <Typography variant="subtitle2" fontWeight={900}>
                    {safetyReport.is_safe === false ? t('تحذير تعارضات دوائية', 'Drug Safety Warning') : t('الروشتة آمنة', 'Prescription Safe')}
                  </Typography>
                  {safetyReport.summary && <Typography variant="body2" fontWeight={700} sx={{ mt: 0.5 }}>{safetyReport.summary}</Typography>}
                  {Array.isArray(safetyReport.warnings) && safetyReport.warnings.map((w, idx) => (
                    <Typography key={idx} variant="body2" sx={{ mt: 0.25 }}>• {w}</Typography>
                  ))}
                  {Array.isArray(safetyReport.alternatives) && safetyReport.alternatives.length > 0 && (
                    <Box sx={{ mt: 0.75 }}>
                      <Typography variant="caption" fontWeight={900} sx={{ display: 'block' }}>
                        {t('بدائل مصرية آمنة:', 'Safer Egyptian Alternatives:')}
                      </Typography>
                      {safetyReport.alternatives.map((alt, idx) => (
                        <Typography key={idx} variant="caption" sx={{ display: 'block', fontWeight: 700 }}>✓ {alt}</Typography>
                      ))}
                    </Box>
                  )}
                </Alert>
              )}

              <TextField
                label={t('تحاليل / أشعة مطلوبة', 'Requested labs / imaging')} placeholder={t('CBC، صورة دم…', 'CBC, X-ray…')}
                value={tests} onChange={(e) => { setTests(e.target.value); setDirty(true); }} fullWidth sx={{ ...fieldSx, mt: 2 }}
              />

              {saveOnly && !savedReportId ? <FormControlLabel
                sx={{ mt: 1.5 }}
                control={<Switch checked={sendRx} onChange={(e) => setSendRx(e.target.checked)} />}
                label={t('افتح واتساب بالروشتة للمريض بعد الحفظ', 'Open WhatsApp with the prescription after saving')}
              /> : null}
              {savedReportId ? (
                <Typography variant="body2" fontWeight={800} sx={{ color: '#059669', mt: 1 }}>
                  ✓ {t('التقرير محفوظ', 'Report saved')}{dirty ? t(' (فيه تعديلات لسه ماتحفظتش)', ' (unsaved changes)') : ''}
                  {' '}
                  <Link href={withLang(`/patient-reports/${savedReportId}`)} style={{ color: '#1d4ed8', textDecoration: 'underline' }}>
                    {t('افتحه للطباعة', 'Open to print')}
                  </Link>
                </Typography>
              ) : null}
              {rxUrl ? (
                <Button
                  component="a" href={rxUrl} target="_blank" rel="noopener noreferrer" variant="outlined" color="success"
                  sx={{ mt: 1, borderRadius: 3, fontWeight: 800 }}
                >
                  {t('ابعت الروشتة على واتساب', 'Send the prescription on WhatsApp')}
                </Button>
              ) : null}
            </Card>

            <Card hidden={activeStep !== 'follow'} icon={<EventRepeatIcon color="primary" fontSize="small" />} title={t('إعادة كشف', 'Follow-up visit')}>
              {booked ? (
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ bgcolor: '#ecfdf5', borderRadius: '10px', p: 1.5 }}>
                  <Typography fontWeight={900} sx={{ color: '#047857' }}>
                    ✓ {t('اتحجزت', 'Booked')} {dayLabel(booked.date, isArabic)} {t('الساعة', 'at')} {format12h(booked.time, isArabic)}
                  </Typography>
                  <IconButton size="small" onClick={() => setBooked(null)}><CloseIcon fontSize="small" /></IconButton>
                </Stack>
              ) : (
                <>
                  {spec && noteTemplate?.followDays && (
                    <Alert severity="info" sx={{ mb: 1, borderRadius: 2.5, py: 0 }}>
                      {t(`المتابعة المقترحة لهذه الحالة: بعد ${noteTemplate.followDays} يوم`, `Suggested follow-up for this case: in ${noteTemplate.followDays} days`)}
                    </Alert>
                  )}
                  <Stack direction="row" flexWrap="wrap" gap={1}>
                    {REBOOK.map((r) => (
                      <Chip
                        key={r.days} clickable onClick={() => loadSlots(r.days)}
                        icon={spec && noteTemplate?.followDays && r.days === REBOOK.reduce((b, x) => (Math.abs(x.days - noteTemplate.followDays) < Math.abs(b.days - noteTemplate.followDays) ? x : b)).days ? <AutoAwesomeIcon fontSize="small" /> : undefined}
                        label={t(`بعد ${r.ar}`, `In ${r.en}`)}
                        color={rebookDays === r.days ? 'primary' : 'default'}
                        variant={rebookDays === r.days ? 'filled' : 'outlined'}
                        sx={{ fontWeight: 800 }}
                      />
                    ))}
                  </Stack>
                  {slotsLoading ? <CircularProgress size={22} sx={{ mt: 1.5 }} /> : null}
                  {slots && !slotsLoading ? (
                    slots.length ? (
                      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.5 }}>
                        {slots.map((sl) => (
                          <Button
                            key={`${sl.date}_${sl.time}`} variant="outlined" onClick={() => setSlotToBook(sl)}
                            sx={{ flexDirection: 'column', borderRadius: '12px', lineHeight: 1.3, textTransform: 'none' }}
                          >
                            <Typography variant="caption" fontWeight={800}>{dayLabel(sl.date, isArabic)}</Typography>
                            <Typography fontWeight={900}>{format12h(sl.time, isArabic)}</Typography>
                          </Button>
                        ))}
                      </Stack>
                    ) : (
                      <Typography color="text.secondary" fontWeight={600} sx={{ mt: 1.5 }}>
                        {t('مفيش مواعيد فاضية في الفترة دي. جرّب مدة تانية أو احجز من صفحة الحجز.', 'No free slots in that window. Try another period or book from the appointments page.')}
                      </Typography>
                    )
                  ) : null}
                </>
              )}
            </Card>

              </>
            ) : null}

            {otherReports.length ? (
              <Card icon={<DescriptionIcon color="primary" fontSize="small" />} title={t('تقارير مربوطة بالموعد', 'Reports linked to this appointment')}>
                {otherReports.map((r) => (
                  <Stack key={r.id} direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ py: 0.75 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography fontWeight={700}>{(isArabic ? r.titleAr || r.titleEn : r.titleEn || r.titleAr) || r.title || t('تقرير طبي', 'Medical report')}</Typography>
                      {r.diagnosis ? <Typography variant="body2" color="text.secondary">{r.diagnosis}</Typography> : null}
                    </Box>
                    <Button size="small" variant="outlined" onClick={() => setViewReport(r)}>{t('عرض', 'View')}</Button>
                  </Stack>
                ))}
              </Card>
            ) : null}

            {patientId && !rep && !(wide && showFile) ? (
              <AttachmentsGallery patientId={patientId} appointmentId={reportOnly ? null : appt.id} isArabic={isArabic} sx={{ borderRadius: '16px' }} />
            ) : null}

            {saveOnly || gone ? null : (
              <Box>
                <Button color="inherit" size="small" aria-expanded={requestsOpen} onClick={() => setRequestsOpen((x) => !x)} sx={{ fontWeight: 700, color: 'text.secondary' }}>
                  {t('اطلب حاجة من المساعد', 'Ask the assistant for something')}
                </Button>
                {requestsOpen ? <Card sx={{ mt: 1 }}><QuickRequests doctorUid={uid} currentUid={uid} patient={appt} isArabic={isArabic} /></Card> : null}
              </Box>
            )}
          </Stack>

          {wide && showFile && filePanel ? (
            <Paper elevation={0} component="aside" sx={{ position: 'sticky', top: 88 + headerSpace, display: 'flex', maxHeight: `max(360px, calc(100vh - ${330 + headerSpace}px))`, '& > section': { flex: 1, height: 'auto', minWidth: 0 }, borderRadius: '16px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
              {filePanel}
            </Paper>
          ) : null}
        </Box>
      </Box>

      {!wide && filePanel ? (
        <Drawer
          anchor={isArabic ? 'left' : 'right'} open={showFile} onClose={() => setFileOpen(false)} sx={{ zIndex: 1300 }}
          PaperProps={{ sx: { width: { xs: '100%', sm: 420 }, maxWidth: '100%' } }}
        >
          {filePanel}
        </Drawer>
      ) : null}

      <ReportViewDialog open={Boolean(viewReport)} onClose={() => setViewReport(null)} report={viewReport} isAr={isArabic} />

      {/* Sticky footer: a cancelled visit has nothing to save, and a finished one only its report. */}
      {gone || (rep && saveOnly) || !(saveOnly || reportOpen || needsAdmit) ? null : <Paper
        elevation={6} dir={dir}
        sx={{ position: 'fixed', bottom: 16, '@media (max-width: 1024px)': { bottom: 'calc(76px + env(safe-area-inset-bottom))' }, left: 12, right: 12, mx: 'auto', maxWidth: 480, p: 1, borderRadius: '16px', display: 'flex', gap: 1.2, zIndex: 1200 }}
      >
        {saveOnly ? (
          <Button
            fullWidth variant="contained" disabled={finishing || !reportLoaded || (reportOnly && !patient)} onClick={saveReport}
            sx={{ borderRadius: '10px', py: 1.25, fontWeight: 800, fontSize: 16 }}
          >
            {finishing ? <CircularProgress size={24} color="inherit" /> : t('احفظ التقرير', 'Save the report')}
          </Button>
        ) : needsAdmit && !reportOpen ? (
          <Button fullWidth variant="contained" onClick={admit} sx={{ borderRadius: '10px', py: 1.25, fontWeight: 800, fontSize: 16 }}>
            {rep ? t('دخّله', 'Send in') : t('دخّله وابدأ الكشف', 'Send in and start the visit')}
          </Button>
        ) : (
          <>
            <Button
              color="inherit" sx={{ borderRadius: '10px', fontWeight: 700, px: 3, display: rep ? 'none' : undefined }} disabled={finishing || !reportLoaded}
              onClick={async () => { if (await saveAll()) notify(t('اتحفظ', 'Saved'), 'success'); }}
            >
              {t('حفظ', 'Save')}
            </Button>
            <Button
              fullWidth variant="contained" disabled={finishing || !reportLoaded} onClick={askFinish}
              sx={{ borderRadius: '10px', py: 1.25, fontWeight: 800, fontSize: 16 }}
            >
              {finishing ? <CircularProgress size={24} color="inherit" /> : t('خلص واللي بعده', 'Finish & next patient')}
            </Button>
          </>
        )}
      </Paper>}

      <Dialog open={!!slotToBook} onClose={() => setSlotToBook(null)} dir={dir}>
        <DialogTitle sx={{ fontWeight: 900 }}>{t('حجز إعادة كشف', 'Book a follow-up')}</DialogTitle>
        <DialogContent>
          {slotToBook ? `${dayLabel(slotToBook.date, isArabic)} ${t('الساعة', 'at')} ${format12h(slotToBook.time, isArabic)}؟` : ''}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSlotToBook(null)}>{t('إلغاء', 'Cancel')}</Button>
          <Button variant="contained" onClick={() => book(slotToBook)}>{t('احجز', 'Book')}</Button>
        </DialogActions>
      </Dialog>

      <FinishReview
        open={review} onClose={() => setReview(false)} onEdit={editFromReview} onFinish={finish} busy={finishing} empty={!hasReport}
        diagnosis={form.diagnosis.trim()} meds={meds.filter((m) => m.name.trim())} isArabic={isArabic}
        periods={REBOOK} days={rebookDays} onDays={loadSlots} slots={slots} slotsLoading={slotsLoading}
        slot={pickedSlot} onSlot={setPickedSlot} booked={booked} notNeeded={noFollowUp} onNotNeeded={() => { setNoFollowUp(true); setPickedSlot(null); }}
        sendRx={sendRx} onSendRx={setSendRx} phone={phone} alreadySent={!!rxUrl}
      />

      {dentist && <DentalCalculatorsDialog key={appointmentId} open={calcOpen} onClose={()=>setCalcOpen(false)} weight={vitals.weight || patient?.weight} isArabic={isArabic} onInsertToReport={handleInsertCalcScore}/>}
      <ClinicalCalculatorsDialog
        open={calcOpen && !dentist}
        onClose={() => setCalcOpen(false)}
        patient={patient || {}}
        vitals={vitals}
        specialty={doctor?.specialty_ar || doctor?.specialty_en || ''}
        latestCreatinine={latestCreatinine}
        isArabic={isArabic}
        onInsertToReport={handleInsertCalcScore}
      />

      <EgyptianDrugAlternativesDialog
        open={altDialog.open}
        onClose={() => setAltDialog({ open: false, index: -1, drugName: '', matched: null })}
        drugName={altDialog.drugName}
        matchedDrug={altDialog.matched}
        isArabic={isArabic}
        patientContext={patientContext()}
        currentMeds={[
          listText(patient?.medications),
          ...meds.filter((_, idx) => idx !== altDialog.index).map((m) => m.name).filter(Boolean),
        ].filter(Boolean).join(', ')}
        onReplace={({ name, dose, frequency }) => {
          if (altDialog.index < 0) return;
          setMeds((arr) =>
            arr.map((x, j) =>
              j === altDialog.index
                ? { ...x, name, dose: dose || x.dose, frequency: frequency || x.frequency }
                : x
            )
          );
          setDirty(true);
        }}
      />

      <Snackbar open={!!toast} autoHideDuration={toast?.undo ? 8000 : 4500} onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} variant="filled" dir={dir} onClose={toast.undo ? undefined : () => setToast(null)}
          action={toast.undo ? <Button color="inherit" size="small" sx={{ fontWeight: 800 }} onClick={() => { toast.undo(); setToast(null); }}>{t('تراجع', 'Undo')}</Button> : undefined}
        >{toast.text}</Alert> : undefined}
      </Snackbar>
    </AppLayout>
  );
}
