// شاشة الكشف: everything the doctor needs while a patient is in the room, on one page,
// ending with a single "خلص واللي بعده" button. Same flow as the mobile app's VisitScreen.
'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, Chip, CircularProgress, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, Paper, Snackbar, Stack, Switch, TextField, Typography,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import HistoryIcon from '@mui/icons-material/History';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import DescriptionIcon from '@mui/icons-material/Description';
import MedicationIcon from '@mui/icons-material/Medication';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import {
  doc, onSnapshot, getDoc, getDocs, collection, query, where, limit, serverTimestamp,
} from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { db } from '@/lib/firebase';
import { addDoc, updateDoc } from '@/lib/offlineFirestore';
import { useAuth } from '@/providers/AuthProvider';
import { dentalBookingLabel, getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import {
  setQueueStatus, callNextPatient, subscribeDayAppointments, partitionQueue, minutesSince, isPaid,
  format12h, nameWithRelation, toYMD,
} from '@/lib/clinic/queue';
import { findFreeSlots, bookFollowUp, pickClinic, dayLabel } from '@/lib/clinic/booking';
import { structureDictation, summarizePatient } from '@/lib/clinic/server';
import AttachmentsGallery from '@/components/clinic/AttachmentsGallery';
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
const LabTrendAnalyzer = dynamic(() => import('@/components/ai/LabTrendAnalyzer'), { ssr: false });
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

const listText = (v) => (Array.isArray(v) ? v.filter(Boolean).join('، ') : String(v || '').trim());
const EMPTY_MED = { name: '', dose: '', frequency: '', duration: '', notes: '' };
const REBOOK = [
  { days: 3, ar: '3 أيام', en: '3 days' }, { days: 7, ar: 'أسبوع', en: '1 week' },
  { days: 14, ar: 'أسبوعين', en: '2 weeks' }, { days: 30, ar: 'شهر', en: '1 month' },
];
const FOLLOWUP_LABEL = {
  better: { ar: 'اتحسّن ✓', en: 'Better ✓', color: '#059669' },
  unwell: { ar: 'لسه تعبان', en: 'Still unwell', color: '#dc2626' },
  rebooked: { ar: 'حجز إعادة', en: 'Rebooked', color: '#2563eb' },
  sent: { ar: 'اتبعتله سؤال المتابعة', en: 'Follow-up question sent', color: '#64748b' },
};

const toWaDigits = (raw) => {
  let d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!d) return '';
  if (!d.startsWith('20')) d = `20${d}`;
  return d;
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

function Card({ icon, title, children, sx, hidden = false, id }) {
  if (hidden) return null;
  return (
    <Paper id={id} elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider', ...sx }}>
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

export default function VisitPage() {
  const router = useRouter();
  const appointmentId = router.query.id;
  const { user } = useAuth();
  const uid = user?.uid;

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    return true;
  }, [router?.query]);
  const t = (ar, en) => (isArabic ? ar : en);
  const withLang = (p) => `${p}${p.includes('?') ? '&' : '?'}lang=${isArabic ? 'ar' : 'en'}`;

  const [appt, setAppt] = React.useState(null);
  const [notFound, setNotFound] = React.useState(false);
  const [patient, setPatient] = React.useState(null);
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
  const [, tick] = React.useState(0);

  const [vitals, setVitals] = React.useState({ bp: '', hr: '', temp: '', spo2: '', weight: '' });
  const vitalsLoaded = React.useRef(false);

  const [noteTemplate, setNoteTemplate] = React.useState(null);
  const [form, setForm] = React.useState({ complaint: '', findings: '', diagnosis: '', plan: '' });
  const [step, setStep] = React.useState(0);
  const [advancedOpen, setAdvancedOpen] = React.useState(false);
  const visitSteps = dentist
    ? [
        { key: 'report', label: t('التقرير', 'Report') },
        { key: 'dental', label: t('الأسنان', 'Dental') },
        { key: 'vitals', label: t('العلامات', 'Vitals') },
        { key: 'follow', label: t('المتابعة', 'Follow-up') },
      ]
    : [
        { key: 'report', label: t('التقرير', 'Report') },
        ...(spec ? [{ key: 'specialty', label: t(spec.panelAr, spec.panelEn) }] : []),
        { key: 'vitals', label: t('العلامات', 'Vitals') },
        { key: 'follow', label: t('المتابعة', 'Follow-up') },
      ];
  const activeStep = visitSteps[Math.min(step, visitSteps.length - 1)]?.key || 'report';
  const [meds, setMeds] = React.useState([{ ...EMPTY_MED }]);
  const [tests, setTests] = React.useState('');
  const [transcript, setTranscript] = React.useState('');
  const [structuring, setStructuring] = React.useState(false);
  const [sessionRecord, setSessionRecord] = React.useState(null); // reviewed session waiting to be saved with the report
  const [sessionOpen, setSessionOpen] = React.useState(false);
  const [dictating, setDictating] = React.useState(false);
  const [sendRx, setSendRx] = React.useState(true);
  const [savedReportId, setSavedReportId] = React.useState(null);
  const [dirty, setDirty] = React.useState(false);
  const [rxUrl, setRxUrl] = React.useState(null);

  const [rebookDays, setRebookDays] = React.useState(null);
  const [slots, setSlots] = React.useState(null);
  const [slotsLoading, setSlotsLoading] = React.useState(false);
  const [booked, setBooked] = React.useState(null);
  const [slotToBook, setSlotToBook] = React.useState(null);

  const [finishing, setFinishing] = React.useState(false);
  const [confirmFinish, setConfirmFinish] = React.useState(null); // null | { callNext }
  const [waitingNext, setWaitingNext] = React.useState(false);
  const [today, setToday] = React.useState([]);
  const [summary, setSummary] = React.useState({ loading: false, text: '', error: '' });
  const [toast, setToast] = React.useState(null);

  // Proactive AI: Calculators, Egyptian Drug Alternatives, Safety Check, Lab Trend
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [clinicalScores, setClinicalScores] = React.useState([]);
  const [latestCreatinine, setLatestCreatinine] = React.useState(null);
  const [altDialog, setAltDialog] = React.useState({ open: false, index: -1, drugName: '', matched: null });
  const [checkingSafety, setCheckingSafety] = React.useState(false);
  const [safetyReport, setSafetyReport] = React.useState(null);
  const [showLabTrend, setShowLabTrend] = React.useState(false);

  const notify = (text, severity = 'error') => setToast({ text, severity });

  // ── Load ──────────────────────────────────────────────
  React.useEffect(() => {
    if (!appointmentId) return undefined;
    // A new patient: reset the per-visit state.
    vitalsLoaded.current = false;
    setNoteTemplate(null);
    setForm({ complaint: '', findings: '', diagnosis: '', plan: '' });
    setMeds([{ ...EMPTY_MED }]);
    setSessionRecord(null); setSessionOpen(false);
    setTests(''); setTranscript(''); setSavedReportId(null); setDirty(false); setRxUrl(null);
    setRebookDays(null); setSlots(null); setBooked(null); setWaitingNext(false);
    setSummary({ loading: false, text: '', error: '' });
    setClinicalScores([]); setSafetyReport(null); setShowLabTrend(false);
    return onSnapshot(doc(db, 'appointments', String(appointmentId)), (snap) => {
      if (snap.exists()) setAppt({ id: snap.id, ...snap.data() });
      else setNotFound(true);
    });
  }, [appointmentId]);

  React.useEffect(() => {
    if (!uid) return;
    getDoc(doc(db, 'doctors', uid)).then((s) => s.exists() && setDoctor(s.data())).catch(() => {});
  }, [uid]);

  const patientId = appt?.patientId || appt?.patientUid || appt?.patientID || null;
  const dental = useDentalRecords({doctorUid: dentist ? uid : null, patientId});
  const performed = dental.rows.filter(row => row.kind === 'performed' && row.appointmentId === appointmentId);
  const procedureSummary = performed.map(row => [row.procedure, row.tooth].filter(Boolean).join(' · ')).join('، ');

  React.useEffect(() => {
    if (!patientId || !uid) { setLatestCreatinine(null); return; }
    fetchPatientLabHistory({ patientId, doctorUid: uid })
      .then((hist) => setLatestCreatinine(findLatestCreatinine(hist)))
      .catch(() => {});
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
        });
      }
    }, () => {});
    getDocs(query(collection(db, 'appointments'), where('patientId', '==', patientId), limit(15)))
      .then((s) => setHistory(s.docs.map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => a.id !== appointmentId)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))))
      .catch((e) => console.warn('[Visit] history', e?.message));
    if (uid) {
      getDocs(query(collection(db, 'reports'), where('doctorUID', '==', uid), where('patientID', '==', patientId), limit(15)))
        .then((s) => setReports(s.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => String(b.dateStr || b.date || '').localeCompare(String(a.dateStr || a.date || '')))))
        .catch((e) => console.warn('[Visit] reports', e?.message));
    }
    return unsub;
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
      if (next) router.replace(withLang(`/visit/${next.id}`));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingNext, uid, appointmentId]);

  // ── Derived ───────────────────────────────────────────
  const todayYMD = toYMD();
  const lastVisit = history.find((a) => String(a.date || '') <= todayYMD && a.status !== 'cancelled' && a.status !== 'no_show');
  const lastReport = reports[0];
  const alerts = React.useMemo(() => {
    if (!patient) return [];
    const out = [];
    const allergies = listText(patient.allergies);
    if (allergies && !/^(لا يوجد|لا|none|no)$/i.test(allergies)) out.push({ t: `${t('حساسية', 'Allergy')}: ${allergies}`, c: '#dc2626' });
    if (listText(patient.conditions)) out.push({ t: `${t('أمراض مزمنة', 'Chronic conditions')}: ${listText(patient.conditions)}`, c: '#d97706' });
    if (listText(patient.medications)) out.push({ t: `${t('أدوية حالية', 'Current medications')}: ${listText(patient.medications)}`, c: '#2563eb' });
    if (patient.isPregnant) out.push({ t: t('حامل', 'Pregnant'), c: '#db2777' });
    if (patient.isDiabetic) out.push({ t: t('سكري', 'Diabetic'), c: '#d97706' });
    if (dentist) out.push(...dentalAlerts(patient));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient, isArabic, dentist]);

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

  const loadSlots = async (days) => {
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

  const onDictated = async (text) => {
    setTranscript((x) => (x ? `${x} ${text}` : text));
    setStructuring(true);
    const res = await structureDictation({ transcript: text, patientName: appt?.patientName, patientContext: patientContext(), vitals });
    setStructuring(false);
    if (!res.success || !res.data) {
      notify(t('ماقدرناش نحوّل الكلام لتقرير. النص محفوظ تحت وتقدر تكتبه بنفسك.', 'Could not turn the dictation into a report. The text is kept below.'));
      return;
    }
    const d = res.data;
    // Dictation adds to what is already there instead of wiping it.
    const merge = (a, b) => (a && b ? `${a}\n${b}` : a || b || '');
    setForm((f) => ({
      complaint: merge(f.complaint, d.complaint),
      findings: merge(f.findings, d.findings),
      diagnosis: merge(f.diagnosis, d.diagnosis),
      plan: merge(f.plan, d.plan),
    }));
    if (Array.isArray(d.medications) && d.medications.length) {
      setMeds((m) => [...m.filter((x) => x.name.trim()), ...d.medications.map((x) => ({ ...EMPTY_MED, ...x, name: x?.name || '' }))]);
    }
    if (Array.isArray(d.tests) && d.tests.length) {
      setTests((x) => [x, ...d.tests.map((y) => (typeof y === 'string' ? y : y?.name)).filter(Boolean)].filter(Boolean).join('، '));
    }
    if (d.followUpDays && !booked) loadSlots(Number(d.followUpDays));
    setDirty(true);
  };

  const book = async (slot) => {
    setSlotToBook(null);
    try {
      await bookFollowUp({ doctorUid: uid, doctor, clinic: pickClinic(doctor, appt?.clinicId), orig: appt, slot });
      setBooked(slot);
    } catch (e) {
      if (e?.message === 'slot_taken') {
        notify(t('حد حجز الميعاد ده دلوقتي، اختار غيره.', 'Someone just took that slot, pick another one.'));
        loadSlots(rebookDays);
      } else notify(t('ماقدرناش نحجز الإعادة.', 'Could not book the follow-up.'));
    }
  };

  /** Saves vitals + report. Returns the saved report data (or true), false if something failed. */
  const saveAll = async () => {
    try {
      if (patientId) {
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
          chiefComplaint: form.complaint, findings: form.findings, diagnosis: form.diagnosis, procedures: [form.plan, procedureSummary].filter(Boolean).join('\n'),
          vitalsBP: vitals.bp, vitalsHR: vitals.hr, vitalsTemp: vitals.temp, vitalsSpO2: vitals.spo2,
          patientID: patientId || '', patientId: patientId || '', patientName: appt?.patientName || '',
          appointmentId,
          doctorUID: uid, doctorName: doctor?.name_ar || doctor?.name_en || 'Doctor',
          medicationsList: meds.filter((m) => m.name.trim()),
          testsList: tests.split(/[،,\n]/).map((x) => x.trim()).filter(Boolean).map((name) => ({ name, notes: '' })),
          clinicalScores: clinicalScores.length ? clinicalScores : null,
          dictation: transcript || null,
          ...(sessionRecord ? { sessionRecord } : {}),
          createdAt: serverTimestamp(),
          date: now.toISOString(),
          dateStr: todayYMD,
          source: 'visit_screen',
          ...(spec?.problemSystem && patientProblems.rows.length ? { specialtySnapshot: { key: spec.key, system: spec.problemSystem, ...problemsSnapshot(patientProblems.rows, appointmentId) } } : {}),
        };
        const firstSave = !savedReportId;
        if (savedReportId) {
          await updateDoc(doc(db, 'reports', savedReportId), reportData);
        } else {
          const ref = await addDoc(collection(db, 'reports'), reportData);
          setSavedReportId(ref?.id || null);
        }
        await updateDoc(doc(db, 'appointments', appt.id), {
          doctorNote: [form.diagnosis, form.plan, procedureSummary].filter(Boolean).join('\n'),
          updatedAt: serverTimestamp(),
        });
        setDirty(false);
        if (sessionRecord && !sessionOpen) clearDraft(localStorage, uid, appt.id);
        if (firstSave && sendRx && reportData.medicationsList.length) sendPrescription(reportData);
      }
      return true;
    } catch (e) {
      console.error('[Visit] save', e);
      notify(t('ماقدرناش نحفظ التقرير. اتأكد من النت.', 'Could not save the report. Check your connection.'));
      return false;
    }
  };

  // The web has no WhatsApp API key: open WhatsApp with the prescription ready to send.
  const sendPrescription = (reportData) => {
    const phone = toWaDigits(appt?.patientPhone || patient?.phone || patient?.mobile || '');
    if (!phone) return;
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(prescriptionText(reportData, isArabic))}`;
    setRxUrl(url);
    // Browsers may block a window opened after the save; the button under the report stays as a fallback.
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const finish = async (callNext) => {
    setConfirmFinish(null);
    setFinishing(true);
    const ok = await saveAll();
    if (!ok) { setFinishing(false); return; }
    try {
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

  const askFinish = (callNext) => {
    if (sessionOpen) {
      setStep(visitSteps.findIndex((s) => s.key === 'report'));
      notify(t('فيه جلسة لسه ما اتضافتش للتقرير. أنهيها أو الغيها الأول.', 'A session has not been added to the report yet. Finish or discard it first.'), 'warning');
      return;
    }
    if (!hasReport && !booked) setConfirmFinish({ callNext });
    else finish(callNext);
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
      <AppLayout>
        <Container sx={{ py: 6 }}><Alert severity="error">{t('الموعد مش موجود.', 'Appointment not found.')}</Alert></Container>
      </AppLayout>
    );
  }

  if (!appt) {
    return (
      <AppLayout>
        <Stack alignItems="center" sx={{ py: 10 }}><CircularProgress /></Stack>
      </AppLayout>
    );
  }

  if (waitingNext) {
    const { waiting } = partitionQueue(today);
    return (
      <AppLayout>
        <Container maxWidth="sm" sx={{ py: 8 }} dir={dir}>
          <Stack alignItems="center" spacing={2} textAlign="center">
            <NotificationsActiveIcon sx={{ fontSize: 56, color: '#059669' }} />
            <Typography variant="h5" fontWeight={900}>{t('اتبعت للمساعد', 'Sent to the assistant')}</Typography>
            <Typography color="text.secondary" fontWeight={600}>
              {t('أول ما يدخّل المريض اللي بعده، شاشة الكشف بتاعته هتفتح لوحدها.', 'As soon as the next patient goes in, their visit screen opens by itself.')}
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
            <Button onClick={() => router.push(withLang('/'))}>{t('ارجع للرئيسية', 'Back to dashboard')}</Button>
          </Stack>
        </Container>
      </AppLayout>
    );
  }

  const typeInfo = getAppointmentTypeInfo(appt, isArabic);
  const inside = minutesSince(appt.enteredAt);
  const p = patient || {};
  const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: '#f8fafc' } };

  return (
    <AppLayout>
      <Box dir={dir} sx={{ pb: 14 }}>
        {/* Header */}
        <Box sx={{ background: 'var(--dental-hero-gradient, linear-gradient(135deg, #1e3a8a, #2563eb))', color: '#fff', borderRadius: 5, p: { xs: 2.5, md: 3 }, mb: 2.5 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
            <IconButton onClick={() => router.back()} sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,0.15)' }}>
              <ArrowBackIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />
            </IconButton>
            <Typography fontWeight={800}>{t('شاشة الكشف', 'Visit screen')}</Typography>
            <IconButton
              disabled={!patientId}
              onClick={() => patientId && router.push(withLang(`/patients/${patientId}`))}
              sx={{ color: '#fff', bgcolor: 'rgba(255,255,255,0.15)' }}
              title={t('ملف المريض', 'Patient file')}
            >
              <FolderOpenIcon />
            </IconButton>
          </Stack>
          <Typography variant="h4" fontWeight={900} noWrap>{nameWithRelation(appt, isArabic)}</Typography>
          <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1} sx={{ mt: 1 }}>
            <Chip size="small" label={dentalBookingLabel(appt, isArabic) || typeInfo.label} sx={{ bgcolor: '#fff', color: 'var(--brand-900)', fontWeight: 900 }} />
            {isPaid(appt) ? <Chip size="small" label={t('مدفوع', 'Paid')} sx={{ bgcolor: '#d1fae5', color: '#059669', fontWeight: 900 }} /> : null}
            {p.age ? <Typography variant="body2" fontWeight={700}>{p.age} {t('سنة', 'yrs')}</Typography> : null}
            {p.gender ? <Typography variant="body2" fontWeight={700}>{p.gender === 'male' ? t('ذكر', 'Male') : t('أنثى', 'Female')}</Typography> : null}
            {p.bloodType ? <Typography variant="body2" fontWeight={700}>{t('فصيلة', 'Blood')} {p.bloodType}</Typography> : null}
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ bgcolor: 'rgba(255,255,255,0.15)', borderRadius: 1.5, px: 1, py: 0.2 }}>
              <AccessTimeIcon sx={{ fontSize: 15 }} />
              <Typography variant="body2" fontWeight={700}>
                {inside != null ? t(`جوه من ${inside} د`, `In for ${inside} min`) : appt.queueStatus === 'in_room' ? t('دخل دلوقتي', 'Just went in') : t('لسه مادخلش', 'Not in yet')}
              </Typography>
            </Stack>
          </Stack>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '5fr 7fr' }, gap: 2.5, alignItems: 'start' }}>
          {/* Left: what the doctor needs to know */}
          <Stack spacing={2.5}>
            {appt.queueStatus !== 'in_room' && appt.queueStatus !== 'done' ? (
              <Alert
                severity="warning" sx={{ borderRadius: 3, cursor: 'pointer', fontWeight: 800 }}
                onClick={() => setQueueStatus(appt, 'in_room').catch(() => notify(t('تعذر تحديث الحالة', 'Could not update the status')))}
              >
                {t('المريض لسه متعلّمش إنه دخل. دوس هنا عشان تبدأ الكشف.', 'The patient is not marked as in the room yet. Click here to start the visit.')}
              </Alert>
            ) : null}

            {alerts.length > 0 && (
              <Card icon={<WarningAmberIcon sx={{ color: '#dc2626' }} />} title={t('انتبه', 'Watch out')}>
                {alerts.map((a) => <Typography key={a.t} fontWeight={800} sx={{ color: a.c, mt: 0.5 }}>• {a.t}</Typography>)}
              </Card>
            )}

            {appt.note ? (
              <Card title={t('شكوى المريض عند الحجز', 'Complaint at booking')}>
                <Typography fontWeight={600} sx={{ whiteSpace: 'pre-wrap' }}>{appt.note}</Typography>
              </Card>
            ) : null}

            <Card icon={<HistoryIcon sx={{ color: '#2563eb' }} />} title={t('آخر زيارة', 'Last visit')}>
              {lastVisit || lastReport ? (
                <>
                  {lastVisit ? (
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography fontWeight={800} color="text.secondary">
                        {lastVisit.date} • {getAppointmentTypeInfo(lastVisit, isArabic).label}
                      </Typography>
                      {FOLLOWUP_LABEL[lastVisit.followUpStatus] ? (
                        <Typography variant="body2" fontWeight={900} sx={{ color: FOLLOWUP_LABEL[lastVisit.followUpStatus].color }}>
                          {t('المتابعة:', 'Follow-up:')} {isArabic ? FOLLOWUP_LABEL[lastVisit.followUpStatus].ar : FOLLOWUP_LABEL[lastVisit.followUpStatus].en}
                        </Typography>
                      ) : null}
                    </Stack>
                  ) : null}
                  {lastReport?.diagnosis ? <Typography sx={{ mt: 0.5 }}><b>{t('التشخيص:', 'Diagnosis:')}</b> {lastReport.diagnosis}</Typography> : null}
                  {lastReport?.medicationsList?.length ? (
                    <Typography sx={{ mt: 0.5 }}>
                      <b>{t('العلاج:', 'Treatment:')}</b> {lastReport.medicationsList.map((m) => [m.name, m.dose, m.frequency].filter(Boolean).join(' ')).join(isArabic ? '، ' : ', ')}
                    </Typography>
                  ) : null}
                  {!lastReport && lastVisit?.doctorNote ? <Typography sx={{ mt: 0.5 }}>{lastVisit.doctorNote}</Typography> : null}
                  {lastReport?.medicationsList?.length ? (
                    <Button size="small" sx={{ mt: 1, fontWeight: 800 }} onClick={() => { setMeds(lastReport.medicationsList.map((m) => ({ ...EMPTY_MED, ...m }))); setDirty(true); }}>
                      {t('كرّر نفس العلاج', 'Repeat the same treatment')}
                    </Button>
                  ) : null}
                </>
              ) : <Typography color="text.secondary" fontWeight={600}>{t('دي أول زيارة للمريض.', 'This is the patient’s first visit.')}</Typography>}
            </Card>

            <Card icon={<AutoAwesomeIcon sx={{ color: '#7c3aed' }} />} title={t('ملخص المريض قبل الكشف', 'Patient summary before the visit')}>
              {summary.text ? (
                <Typography sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{summary.text}</Typography>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t('من الزيارات والتقارير اللي فاتت', 'From previous visits and reports')}</Typography>
              )}
              {summary.error ? <Alert severity="error" sx={{ mt: 1 }}>{summary.error}</Alert> : null}
              <Button
                variant="outlined" sx={{ mt: 1.5, borderRadius: 3, fontWeight: 800 }} onClick={runSummary}
                disabled={summary.loading || !patient} startIcon={summary.loading ? <CircularProgress size={16} /> : <AutoAwesomeIcon />}
              >
                {summary.text ? t('لخّص تاني', 'Summarize again') : t('لخّص الملف', 'Summarize the file')}
              </Button>
            </Card>

            <Button
              variant="text"
              onClick={() => setAdvancedOpen((open) => !open)}
              sx={{ alignSelf: 'start', fontWeight: 800, textTransform: 'none', color: 'text.secondary' }}
            >
              {advancedOpen
                ? t('إخفاء الأدوات الإضافية', 'Hide extra tools')
                : t('＋ أدوات إضافية (مرفقات، تحاليل، طلبات)', '+ Extra tools (attachments, labs, requests)')}
            </Button>

            {advancedOpen && patientId ? <AttachmentsGallery patientId={patientId} appointmentId={appt.id} isArabic={isArabic} /> : null}

            {advancedOpen && patientId && !dentist ? (
              showLabTrend ? (
                <LabTrendAnalyzer
                  patientId={patientId}
                  doctorUid={uid}
                  isArabic={isArabic}
                  patientContext={patientContext()}
                  onInsertSummary={(line) => {
                    setForm((f) => ({ ...f, findings: f.findings ? `${f.findings}\n${line}` : line }));
                    setDirty(true);
                    notify(t('تمت إضافة ملخص التحليل للتقرير', 'Lab trend summary added to report'), 'success');
                  }}
                />
              ) : (
                <Button
                  variant="outlined"
                  startIcon={<ScienceRoundedIcon />}
                  onClick={() => setShowLabTrend(true)}
                  sx={{
                    borderRadius: 3.5,
                    py: 1.25,
                    fontWeight: 900,
                    textTransform: 'none',
                    bgcolor: '#f0f9ff',
                    borderColor: '#7dd3fc',
                    color: '#0369a1',
                  }}
                >
                  {t('تصوير ومقارنة تحليل بالقديم (AI Lab Trend)', 'Scan & Compare Lab Trend (AI)')}
                </Button>
              )
            ) : null}

            {advancedOpen && <Card title={t('اطلب من المساعد', 'Ask the assistant')}>
              <QuickRequests doctorUid={uid} currentUid={uid} patient={appt} isArabic={isArabic} />
            </Card>}
          </Stack>

          {/* Right: what the doctor writes, one step at a time */}
          <Stack spacing={2.5}>
            <StepFlow
              steps={visitSteps}
              value={Math.min(step, visitSteps.length - 1)}
              onChange={setStep}
              isArabic={isArabic}
              sticky={false}
            />
            {uid && ownsAppt ? (
              <SessionRecorder
                key={appt.id}
                uid={uid}
                appointmentId={appt.id}
                isArabic={isArabic}
                collapsed={activeStep !== 'report'}
                micBusy={dictating}
                onOpenChange={setSessionOpen}
                onApply={(record, text) => {
                  setSessionRecord((previous) => mergeSessions(previous, record));
                  if (text) setForm((f) => ({ ...f, complaint: f.complaint ? `${f.complaint}\n${text}` : text }));
                  setDirty(true);
                  notify(t('اتضاف للتقرير. راجعه واحفظ.', 'Added to the report. Review it and save.'), 'success');
                }}
              />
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
                appointmentId={appt.id}
                appointment={appt}
                editable
                onInsert={(field, text) => {
                  const target = field === 'procedures' ? 'plan' : field;
                  setForm((f) => ({ ...f, [target]: f[target] ? `${f[target]}\n${text}` : text }));
                  setDirty(true);
                }}
              />
            )}
            {dentist && activeStep === 'dental' && dental.error && <Typography color="error">{t('تعذر تحميل سجل الأسنان','Could not load dental records')}</Typography>}
            {dentist && activeStep === 'dental' && patient?.id === patientId && !dental.loading && !dental.error && <DentalVisitPanel key={appointmentId} doctor={doctor} doctorUid={uid} patient={patient} patientId={patientId} appointment={appt} rows={dental.rows} onProceduresChange={() => setDirty(true)} isArabic={isArabic}/>}
            {spec && (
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
            {spec && <Card hidden={activeStep !== 'report'} title={t(`قوالب ${spec.panelAr}`, `${spec.panelEn} templates`)}>
              <SpecialtyPresets
                spec={spec}
                isArabic={isArabic}
                activeKey={noteTemplate?.key}
                onApply={(template) => {
                  const written = Object.values(form).some(value => String(value || '').trim());
                  if (written && !window.confirm(t('هيتم استبدال اللي مكتوب في التقرير. تكمل؟','This replaces the text already written in the report. Continue?'))) return;
                  setForm({ complaint: template.complaint, findings: template.findings, diagnosis: template.diagnosis, plan: template.plan });
                  setNoteTemplate(template);
                  setDirty(true);
                }}
              />
            </Card>}
            {dentist && <Card hidden={activeStep !== 'report'} title={t('قوالب تقارير الأسنان','Dental note templates')}>
              <DentalNoteTemplates
                isArabic={isArabic}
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
            </Card>}
            <Card hidden={activeStep !== 'vitals'} icon={<MonitorHeartIcon sx={{ color: '#10b981' }} />} title={t('العلامات الحيوية', 'Vitals')}>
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
                    bgcolor: '#eff6ff',
                    borderColor: '#bfdbfe',
                    color: '#1d4ed8',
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
                    onChange={(e) => setVitals((x) => ({ ...x, [k]: e.target.value }))}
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
                      sx={{ fontWeight: 800, bgcolor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                    />
                  ))}
                </Stack>
              )}
            </Card>

            <Card hidden={activeStep !== 'report'} icon={<DescriptionIcon sx={{ color: '#7c3aed' }} />} title={t('التقرير والروشتة', 'Report & prescription')}>
              <DictationButton disabled={sessionOpen} onListeningChange={setDictating} onText={onDictated} onError={(m) => notify(m)} isArabic={isArabic} />
              {structuring ? (
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
                  <CircularProgress size={18} sx={{ color: '#7c3aed' }} />
                  <Typography fontWeight={800} sx={{ color: '#7c3aed' }}>{t('شافي AI بيرتّب كلامك في تقرير…', 'Shafy AI is turning your words into a report…')}</Typography>
                </Stack>
              ) : null}
              {transcript ? (
                <Typography variant="body2" sx={{ mt: 1.5, bgcolor: '#f5f3ff', color: '#6d28d9', borderRadius: 2, p: 1.2 }}>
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
                    diagnosis: { minRows: 2 },
                    procedure: { minRows: 2 },
                  }}
                />
              </Box>

              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2.5, mb: 1 }}>
                <MedicationIcon sx={{ color: '#16a34a' }} fontSize="small" />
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
                  <Box key={i} sx={{ bgcolor: '#f8fafc', borderRadius: 3, p: 1.2 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <TextField size="small" fullWidth placeholder={t('اسم الدواء (عربي أو إنجليزي)', 'Drug name')} value={m.name} onChange={(e) => setMed(i, 'name', e.target.value)} sx={{ bgcolor: '#fff' }} />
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

              <FormControlLabel
                sx={{ mt: 1.5 }}
                control={<Switch checked={sendRx} onChange={(e) => setSendRx(e.target.checked)} />}
                label={t('افتح واتساب بالروشتة للمريض بعد الحفظ', 'Open WhatsApp with the prescription after saving')}
              />
              {savedReportId ? (
                <Typography variant="body2" fontWeight={800} sx={{ color: '#059669', mt: 1 }}>
                  ✓ {t('التقرير محفوظ', 'Report saved')}{dirty ? t(' (فيه تعديلات لسه ماتحفظتش)', ' (unsaved changes)') : ''}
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

            <Card hidden={activeStep !== 'follow'} icon={<EventRepeatIcon sx={{ color: '#2563eb' }} />} title={t('إعادة كشف', 'Follow-up visit')}>
              {booked ? (
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ bgcolor: '#ecfdf5', borderRadius: 2, p: 1.5 }}>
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
                            key={`${sl.date}_${sl.time}`} variant="outlined" color="success" onClick={() => setSlotToBook(sl)}
                            sx={{ flexDirection: 'column', borderRadius: 2.5, bgcolor: '#ecfdf5', lineHeight: 1.3, textTransform: 'none' }}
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

            <Button color="inherit" sx={{ alignSelf: 'center', textDecoration: 'underline', fontWeight: 800, color: '#64748b' }} onClick={() => askFinish(false)} disabled={finishing}>
              {t('خلص الكشف من غير ما تنادي على حد', 'Finish without calling anyone')}
            </Button>
          </Stack>
        </Box>
      </Box>

      {/* Sticky footer */}
      <Paper
        elevation={8} dir={dir}
        sx={{ position: 'fixed', bottom: 16, insetInline: { xs: 12, md: '50%' }, transform: { md: 'translateX(50%)' }, width: { md: 560 }, p: 1.5, borderRadius: 4, display: 'flex', gap: 1.2, zIndex: 1200 }}
      >
        <Button
          variant="outlined" color="inherit" sx={{ borderRadius: 3, fontWeight: 900, px: 3 }} disabled={finishing}
          onClick={async () => { if (await saveAll()) notify(t('اتحفظ', 'Saved'), 'success'); }}
        >
          {t('حفظ', 'Save')}
        </Button>
        <Button
          fullWidth variant="contained" disabled={finishing} onClick={() => askFinish(true)}
          startIcon={finishing ? null : <CheckCircleIcon />}
          sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, borderRadius: 3, py: 1.5, fontWeight: 900, fontSize: 18 }}
        >
          {finishing ? <CircularProgress size={24} color="inherit" /> : t('خلص واللي بعده', 'Finish & next patient')}
        </Button>
      </Paper>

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

      <Dialog open={!!confirmFinish} onClose={() => setConfirmFinish(null)} dir={dir}>
        <DialogTitle sx={{ fontWeight: 900 }}>{t('تنهي الكشف من غير تقرير؟', 'Finish without a report?')}</DialogTitle>
        <DialogContent>{t('مفيش تشخيص أو علاج متسجل للزيارة دي.', 'No diagnosis or treatment has been written for this visit.')}</DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmFinish(null)}>{t('ارجع', 'Go back')}</Button>
          <Button variant="contained" onClick={() => finish(confirmFinish?.callNext)}>{t('أيوه خلص', 'Yes, finish')}</Button>
        </DialogActions>
      </Dialog>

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

      <Snackbar open={!!toast} autoHideDuration={4500} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </AppLayout>
  );
}
