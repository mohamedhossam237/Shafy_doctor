// ملف المريض: who the patient is and what to watch for stay on top, the rest is one tab away.
// Same layout as the mobile app's PatientDetailScreen.
'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  Alert, Badge, Box, Button, Chip, CircularProgress, IconButton, ListItemIcon, Menu, MenuItem, Paper, Snackbar, Stack, Tab, Tabs, Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import DescriptionIcon from '@mui/icons-material/Description';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import EventIcon from '@mui/icons-material/Event';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PhoneIcon from '@mui/icons-material/Phone';
import PrintIcon from '@mui/icons-material/Print';
import ScienceIcon from '@mui/icons-material/Science';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { collection, doc, getDocs, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import Protected from '@/components/Protected';
import AppLayout from '@/components/AppLayout';
import AttachmentsGallery from '@/components/clinic/AttachmentsGallery';
import { SavedSession } from '@/components/clinic/SessionReportView';
import DentalPatientSummary from '@/components/dental/DentalPatientSummary';
import PatientProblemsCard from '@/components/specialty/PatientProblemsCard';
import SpecialtyPatientSummary from '@/components/specialty/SpecialtyPatientSummary';
import ExternalLabs, { fetchExternalLabs } from '@/components/patients/ExternalLabs';
import { LabResult } from '@/components/visit/PatientFilePanel';
import { db } from '@/lib/firebase';
import { updateDoc } from '@/lib/offlineFirestore';
import { useAuth } from '@/providers/AuthProvider';
import { dentalBookingLabel, getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import { subscribeAttachments } from '@/lib/clinic/attachments';
import { followUpInfo } from '@/lib/clinic/followUps';
import { format12h, toYMD } from '@/lib/clinic/queue';
import { dentalAlerts } from '@/lib/dental';
import { fetchPatientLabHistory, findLatestCreatinine } from '@/lib/labTrends';
import {
  genderLabel, historyFlags, listText, maritalLabel, measurements, patientAlerts, patientVisits, recorded,
} from '@/lib/patientFile';
import { apptDate, fmtNiceDate, patientPrintHtml, toDate } from '@/lib/patientPrint';
import { getSpecialty } from '@/lib/specialties';
import { handNote } from '@/lib/visit/target';

// Opened on demand: keep them out of the route's initial JS.
const EditPatientDrawer = dynamic(() => import('@/components/patients/EditPatientDrawer'), { ssr: false });
const MedicalFileIntake = dynamic(() => import('@/components/patients/MedicalFileIntake'), { ssr: false, loading: () => <Box sx={{ height: 96 }} /> });
const AddLabReportDialog = dynamic(() => import('@/components/reports/AddLabReportDialog'), { ssr: false });
const LabReportDialog = dynamic(() => import('@/components/reports/LabReportDialog'), { ssr: false });
const ReportViewDialog = dynamic(() => import('@/components/reports/ReportViewDialog'), { ssr: false });
const LabTrendAnalyzer = dynamic(() => import('@/components/ai/LabTrendAnalyzer'), { ssr: false });
const ClinicalCalculatorsDialog = dynamic(() => import('@/components/ai/ClinicalCalculatorsDialog'), { ssr: false });
const DentalCalculatorsDialog = dynamic(() => import('@/components/dental/DentalCalculatorsDialog'), { ssr: false });

const PAGE = 10;
const TABS = [['summary', 'الملخص', 'Summary'], ['visits', 'الزيارات', 'Visits'], ['files', 'الملفات', 'Files'], ['data', 'البيانات', 'Details']];
const PATIENT_FIELDS = ['patientId', 'patientUID', 'patientID', 'patientUid'];
const cardSx = { p: { xs: 2, md: 2.5 }, borderRadius: '16px', border: '1px solid', borderColor: 'divider' };
// MUI pushes an alert's button with a left margin, which is the wrong side in Arabic.
const alertSx = { borderRadius: '12px', '& .MuiAlert-action': { ml: 0, mr: 0, marginInlineStart: 'auto' } };
const btnSx = { borderRadius: '10px', fontWeight: 700, '& .MuiButton-startIcon': { marginInline: '0 6px' } };

const apptLine = (a, isArabic) => [a.date, format12h(a.time, isArabic), dentalBookingLabel(a, isArabic) || getAppointmentTypeInfo(a, isArabic).label]
  .filter(Boolean).join(isArabic ? '، ' : ', ');
/** Older rows keep their day in other fields; the lists need it as YYYY-MM-DD. */
const withDay = (a) => {
  if (a.date) return a;
  const d = apptDate(a);
  return d ? { ...a, date: toYMD(d) } : a;
};
const withReportDay = (r) => {
  if (r.dateStr || !r.date || typeof r.date === 'string') return r;
  const d = toDate(r.date);
  return d ? { ...r, dateStr: toYMD(d) } : r;
};
const isLab = (r) => String(r.type || '').toLowerCase() === 'lab';

function Section({ title, action, children }) {
  return (
    <Box component="section">
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ mb: 1, minHeight: 32 }}>
        <Typography component="h2" fontWeight={800} fontSize={16}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function VisitCard({ visit, hrefOf, onView, isArabic }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const { appointment, report } = visit;
  const note = handNote(appointment?.doctorNote, report && { diagnosis: report.diagnosis, plan: report.procedures });
  const follow = appointment?.followUpStatus !== 'pending' && followUpInfo(appointment?.followUpStatus);
  const cancelled = ['cancelled', 'canceled'].includes(String(appointment?.status || '').toLowerCase());
  const empty = !visit.missed && !visit.diagnosis && !visit.meds.length && !note;
  return (
    <Paper elevation={0} sx={cardSx}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="body2" color="text.secondary">
          {appointment ? apptLine({ ...appointment, date: visit.date }, isArabic) : `${visit.date}${t('، تقرير من غير ميعاد', ', report without an appointment')}`}
        </Typography>
        <Stack direction="row" alignItems="center" gap={0.5}>
          {visit.missed ? <Chip size="small" label={cancelled ? t('اتلغى', 'Cancelled') : t('ما جاش', 'No-show')} /> : null}
          {report ? <Button size="small" onClick={() => onView(report)} sx={{ fontWeight: 700 }}>{t('عرض التقرير', 'View report')}</Button> : null}
          {appointment ? <Button size="small" component={Link} href={hrefOf(appointment.id)} sx={{ fontWeight: 700 }}>{t('افتح الموعد', 'Open appointment')}</Button> : null}
        </Stack>
      </Stack>
      {visit.diagnosis ? <Typography fontWeight={800} sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>{visit.diagnosis}</Typography> : null}
      {visit.meds.map((m, i) => <Typography key={i} variant="body2" sx={{ mt: 0.25 }}><bdi>{[m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' - ')}</bdi></Typography>)}
      {note ? <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>{note}</Typography> : null}
      {empty ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{t('مفيش تفاصيل مكتوبة للزيارة دي', 'Nothing was written for this visit')}</Typography> : null}
      {follow ? <Chip size="small" label={`${t('المتابعة', 'Follow-up')}: ${isArabic ? follow.ar : follow.en}`} sx={{ mt: 1, fontWeight: 700, color: follow.color, bgcolor: follow.bg }} /> : null}
      {report?.sessionRecord ? <Box sx={{ mt: 1.5 }}><SavedSession record={report.sessionRecord} isArabic={isArabic} /></Box> : null}
    </Paper>
  );
}

function Fact({ label, value, onAdd, isArabic, ltr }) {
  const t = (ar, en) => (isArabic ? ar : en);
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={2} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>{label}</Typography>
      {recorded(value) ? <Typography variant="body2" fontWeight={700} dir={ltr ? 'ltr' : undefined} sx={{ textAlign: 'end', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{listText(value)}</Typography> : (
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography variant="body2" color="text.secondary">{t('غير مسجّل', 'Not recorded')}</Typography>
          {onAdd ? <Button size="small" onClick={onAdd} aria-label={`${t('أضف', 'Add')} ${label}`} sx={{ fontWeight: 700, minWidth: 0, py: 0 }}>{t('أضف', 'Add')}</Button> : null}
        </Stack>
      )}
    </Stack>
  );
}

export default function PatientDetailsPage() {
  const router = useRouter();
  const id = router.query.id ? String(router.query.id) : '';
  const isArabic = router.query.lang === 'ar' || router.query.ar === '1';
  // Another patient on the same page starts clean: two files must never mix.
  return <Protected>{id ? <PatientFile key={id} patientId={id} isArabic={isArabic} /> : null}</Protected>;
}

function PatientFile({ patientId, isArabic }) {
  const router = useRouter();
  const { user, profile, doctorUid, isDentist, specialtyKey } = useAuth();
  const uid = user?.uid;
  const specialty = getSpecialty(specialtyKey);
  const t = (ar, en) => (isArabic ? ar : en);
  const withLang = (p) => `${p}${p.includes('?') ? '&' : '?'}lang=${isArabic ? 'ar' : 'en'}`;

  const [patient, setPatient] = React.useState(null);
  const [problem, setProblem] = React.useState('');
  const [appointments, setAppointments] = React.useState(null); // null while loading
  const [reports, setReports] = React.useState([]);
  const [historyFailed, setHistoryFailed] = React.useState(false);
  const [labs, setLabs] = React.useState([]);
  const [externalLabs, setExternalLabs] = React.useState(null);
  const [files, setFiles] = React.useState([]);
  const [shown, setShown] = React.useState(PAGE);
  const [viewReport, setViewReport] = React.useState(null);
  const [viewLab, setViewLab] = React.useState(null);
  const [editTab, setEditTab] = React.useState(null); // the drawer is open while set
  const [labOpen, setLabOpen] = React.useState(false);
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [menuAt, setMenuAt] = React.useState(null);
  const [ai, setAi] = React.useState({ busy: false, text: '', error: '' });
  const [toast, setToast] = React.useState(null);

  // In the address, so coming back from a report returns to the same tab.
  const tab = TABS.some(([key]) => key === router.query.tab) ? router.query.tab : 'summary';
  const setTab = (next) => router.replace({ pathname: router.pathname, query: { ...router.query, tab: next } }, undefined, { shallow: true, scroll: false });
  // An opened tab stays mounted, so anything typed in it is kept.
  const opened = React.useRef(new Set());
  opened.current.add(tab);

  React.useEffect(() => onSnapshot(doc(db, 'patients', patientId), (s) => {
    if (s.exists()) { setPatient({ ...s.data(), id: s.id }); setProblem(''); } else if (!s.metadata.fromCache) setProblem('missing');
  }, (e) => { console.error('[Patient]', e?.message); setProblem('failed'); }), [patientId]);

  React.useEffect(() => subscribeAttachments(patientId, setFiles), [patientId]);

  const loadHistory = React.useCallback(async () => {
    if (!uid) return;
    fetchPatientLabHistory({ patientId, doctorUid: uid }).then(setLabs).catch(() => {});
    try {
      const rows = (snaps) => [...new Map(snaps.flatMap((s) => s.docs).map((d) => [d.id, { ...d.data(), id: d.id }])).values()];
      const [visits, written] = await Promise.all([
        Promise.all(['doctorId', 'doctorUID'].flatMap((mine) => PATIENT_FIELDS.map((theirs) => (
          getDocs(query(collection(db, 'appointments'), where(mine, '==', uid), where(theirs, '==', patientId))))))),
        Promise.all(['patientID', 'patientId'].map((theirs) => (
          getDocs(query(collection(db, 'reports'), where('doctorUID', '==', uid), where(theirs, '==', patientId)))))),
      ]);
      setAppointments(rows(visits).map(withDay).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))));
      setReports(rows(written).map(withReportDay).sort((a, b) => String(b.dateStr || b.date || '').localeCompare(String(a.dateStr || a.date || ''))));
      setHistoryFailed(false);
    } catch (e) {
      console.error('[Patient] history', e?.message);
      setHistoryFailed(true);
    }
  }, [uid, patientId]);
  React.useEffect(() => { loadHistory(); }, [loadHistory]);

  const loaded = Boolean(patient);
  React.useEffect(() => {
    if (!loaded) return undefined;
    let active = true;
    fetchExternalLabs({ id: patientId, phone: patient.phone }).then((x) => { if (active) setExternalLabs(x); })
      .catch((e) => { console.warn('[Patient] external labs', e?.message); if (active) setExternalLabs([]); });
    return () => { active = false; };
  }, [loaded, patientId, patient?.phone]);

  const today = toYMD();
  const labReports = React.useMemo(() => reports.filter(isLab), [reports]);
  const { upcoming, past } = React.useMemo(
    () => patientVisits({ appointments: appointments || [], reports: reports.filter((r) => !isLab(r)), today }),
    [appointments, reports, today]
  );

  if (!patient) {
    return (
      <AppLayout title={t('ملف المريض', 'Patient file')}>
        {problem ? (
          <Paper elevation={0} sx={{ ...cardSx, textAlign: 'center' }} dir={isArabic ? 'rtl' : 'ltr'}>
            <Typography fontWeight={800} sx={{ mb: 2 }}>{problem === 'missing' ? t('المريض ده مش موجود', 'Patient not found') : t('ماقدرناش نحمّل ملف المريض', 'Could not load the patient file')}</Typography>
            <Button variant="contained" component={Link} href={withLang('/patients')}>{t('ارجع للمرضى', 'Back to patients')}</Button>
          </Paper>
        ) : <Stack alignItems="center" sx={{ py: 10 }}><CircularProgress /></Stack>}
      </AppLayout>
    );
  }

  const last = past.find((v) => !v.missed);
  const labFiles = files.filter((f) => f.kind === 'lab');
  const otherFiles = files.filter((f) => f.kind !== 'lab');
  const unseen = files.filter((f) => !f.seenByDoctor).length;
  const alerts = patientAlerts(patient, isArabic);
  const vitals = measurements(patient, isArabic);
  const flags = historyFlags(patient, isArabic);
  const phone = [patient.phone, patient.mobile].find((n) => n && !String(n).startsWith('ID-')) || ''; // ID-… stands for no number
  const waDigits = String(phone).replace(/\D/g, '').replace(/^0+/, '');
  const hrefOf = (appointmentId) => withLang(`/appointments/${appointmentId}`);
  const facts = [patient.age ? t(`${patient.age} سنة`, `${patient.age} yrs`) : '', genderLabel(patient, isArabic), listText(patient.bloodType)].filter(Boolean);

  const savePatient = async (changes) => {
    await updateDoc(doc(db, 'patients', patientId), { ...changes, updatedAt: serverTimestamp(), updatedBy: uid });
    setToast({ severity: 'success', text: t('البيانات اتحفظت', 'Saved') });
  };

  const generateSummary = async () => {
    const core = {
      id: patientId, name: patient.name || null, age: patient.age || null, gender: patient.gender || null, bloodType: patient.bloodType || null,
      allergies: patient.allergies || null, conditions: patient.conditions || null, medications: patient.medications || null, lastVisit: last?.date || patient.lastVisit || null,
      recentReports: reports.slice(0, 8).map((r) => ({
        type: r.type || 'clinical', date: r.date || null, title: r.titleAr || r.titleEn || r.title || '', diagnosis: r.diagnosis || null, followUp: r.followUp || null,
      })),
      externalLabs: (externalLabs || []).slice(0, 8).map((l) => ({
        date: l.resultDate || l.createdAt || null, labId: l.labId || null, status: l.status || null, value: l.resultValue || null,
        ref: l.referenceRange || null, tests: Number.isFinite(l.testCount) ? l.testCount : null, notes: l.notes || null,
      })),
      recentAppointments: (appointments || []).slice(0, 8).map((a) => ({ date: a.date, status: a.status || 'pending' })),
    };
    const res = await fetch('/api/ask-shafy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({
        use_server_context: false, doctorContext: '', message: JSON.stringify(core), lang: isArabic ? 'ar' : 'en', temperature: 0.1, enable_rag: false,
        system_extras: [
          'Use ONLY the JSON object provided by the user. Do NOT use any other context.',
          'Do NOT mention or infer any other doctors or patients. Focus solely on this patient.',
          'Write a concise 5–7 line clinical summary with bullets: history, key findings, current meds/conditions/allergies, last visit, external lab highlights, and next steps. Avoid generic disclaimers.',
          'Do not include provider names or clinic names. No speculation beyond the provided data.',
        ],
      }),
    });
    const j = await res.json();
    if (!res.ok || !j?.ok) throw new Error(j?.error || 'AI failed');
    return String(j.text || '').trim();
  };

  const summarize = async () => {
    setAi({ busy: true, text: '', error: '' });
    try {
      const text = await generateSummary();
      setAi({ busy: false, text, error: '' });
      return text;
    } catch (e) {
      console.error('[Patient] summary', e);
      setAi({ busy: false, text: '', error: t('ماقدرناش نلخّص الملف. جرّب تاني.', 'Could not summarize the file. Try again.') });
      return '';
    }
  };

  const print = async () => {
    setMenuAt(null);
    // Opened on the click itself: browsers block a window opened after waiting.
    const page = window.open('', '_blank');
    if (!page) { setToast({ severity: 'error', text: t('المتصفح منع نافذة الطباعة. اسمح بالنوافذ وجرّب تاني.', 'The browser blocked the print window. Allow pop-ups and try again.') }); return; }
    page.opener = null;
    page.document.write(`<p style="font-family:sans-serif;padding:24px" dir="auto">${t('بنجهّز الملخص…', 'Preparing the summary…')}</p>`);
    const summary = ai.text || await summarize();
    page.document.open();
    page.document.write(patientPrintHtml({
      patient, reports, appointments: appointments || [], externalLabs: externalLabs || [], summary,
      doctorName: (isArabic ? profile?.name_ar : profile?.name_en) || user?.displayName || '', lang: isArabic ? 'ar' : 'en',
    }));
    page.document.close();
  };

  const historyState = historyFailed && !appointments ? (
    <Alert severity="error" sx={alertSx} action={<Button color="inherit" size="small" onClick={loadHistory}>{t('جرّب تاني', 'Try again')}</Button>}>{t('ماقدرناش نحمّل الزيارات.', 'Could not load the visits.')}</Alert>
  ) : appointments === null ? <Stack alignItems="center" sx={{ py: 3 }}><CircularProgress size={26} /></Stack> : null;
  const noVisits = <Paper elevation={0} sx={cardSx}><Typography color="text.secondary">{t('مفيش زيارات قبل كده.', 'No previous visits.')}</Typography></Paper>;
  const visitCard = (v) => <VisitCard key={v.id} visit={v} hrefOf={hrefOf} onView={setViewReport} isArabic={isArabic} />;
  const upcomingRow = (a, title) => (
    <Paper
      key={a.id} component={Link} href={hrefOf(a.id)} elevation={0}
      sx={{ ...cardSx, display: 'flex', alignItems: 'center', gap: 1.5, color: 'inherit', textDecoration: 'none', '&:hover': { borderColor: 'primary.main' } }}
    >
      <EventIcon color="primary" />
      <Box sx={{ minWidth: 0 }}>
        {title ? <Typography variant="body2" color="text.secondary">{title}</Typography> : null}
        <Typography fontWeight={800}>{apptLine(a, isArabic)}</Typography>
      </Box>
    </Paper>
  );
  const editButton = (where, text = t('تعديل', 'Edit')) => (
    <Button size="small" startIcon={<EditOutlinedIcon fontSize="small" />} onClick={() => setEditTab(where)} sx={btnSx}>{text}</Button>
  );
  const twoColumns = { display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.5fr) minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' };

  const panes = {
    summary: () => (
      <Box sx={twoColumns}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          {unseen ? (
            <Alert severity="info" icon={<AttachFileIcon />} sx={alertSx} action={<Button color="inherit" size="small" sx={{ fontWeight: 800 }} onClick={() => setTab('files')}>{t('افتح الملفات', 'Open files')}</Button>}>
              {unseen === 1 ? t('ملف جديد ما اتفتحش', '1 new file not opened yet') : unseen === 2 ? t('ملفين جداد ما اتفتحوش', '2 new files not opened yet') : t(`ملفات جديدة ما اتفتحتش: ${unseen}`, `${unseen} new files not opened yet`)}
            </Alert>
          ) : null}
          {upcoming[0] ? upcomingRow(upcoming[0], upcoming[0].date === today ? t('ميعاده النهارده', "Today's appointment") : t('الميعاد الجاي', 'Next appointment')) : null}
          <Section title={t('آخر زيارة', 'Last visit')}>{historyState || (last ? visitCard(last) : noVisits)}</Section>
          <Stack spacing={2.5} sx={{ '&& > *': { borderRadius: '16px', borderColor: 'divider' }, '&:empty': { display: 'none' } }}>
          {isDentist ? <DentalPatientSummary patientId={patientId} doctorUid={doctorUid} isArabic={isArabic} router={router} /> : null}
          {specialty ? <SpecialtyPatientSummary spec={specialty} patientId={patientId} doctorUid={doctorUid} isArabic={isArabic} /> : null}
          {specialty?.problemSystem ? <PatientProblemsCard spec={specialty} patientId={patientId} patientName={patient.name || patient.name_ar || ''} doctorUid={doctorUid} isArabic={isArabic} /> : null}
          </Stack>
        </Stack>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <Section title={t('آخر قياسات مسجّلة', 'Latest measurements')} action={editButton('medical', vitals.length ? undefined : t('أضف', 'Add'))}>
            <Paper elevation={0} sx={cardSx}>
              {vitals.length ? (
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', rowGap: 2 }}>
                  {vitals.map(([name, value]) => (
                    <Box key={name} sx={{ textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">{name}</Typography>
                      <Typography fontWeight={900}><bdi>{value}</bdi></Typography>
                    </Box>
                  ))}
                </Box>
              ) : <Typography variant="body2" color="text.secondary">{t('مفيش قياسات مسجّلة', 'No measurements recorded')}</Typography>}
            </Paper>
          </Section>
          <Section title={t('ملخص الملف', 'File summary')}>
            <Paper elevation={0} sx={cardSx}>
              {ai.text ? <Typography sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, mb: 1.5 }}>{ai.text}</Typography>
                : <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t('شافي يلخّص الزيارات والتقارير والتحاليل في كام سطر.', 'Shafy sums up the visits, reports and labs in a few lines.')}</Typography>}
              {ai.error ? <Alert severity="error" sx={{ mb: 1.5 }}>{ai.error}</Alert> : null}
              <Button variant="outlined" disabled={ai.busy} onClick={summarize} startIcon={ai.busy ? <CircularProgress size={16} /> : <AutoAwesomeIcon />} sx={btnSx}>
                {ai.busy ? t('بيلخّص…', 'Summarizing…') : ai.text ? t('لخّص تاني', 'Summarize again') : t('لخّص الملف', 'Summarize the file')}
              </Button>
            </Paper>
          </Section>
          <Button variant="outlined" startIcon={<CalculateRoundedIcon />} onClick={() => setCalcOpen(true)} sx={btnSx}>{isDentist ? t('حاسبات الأسنان', 'Dental calculators') : t('حاسبات طبية', 'Clinical calculators')}</Button>
        </Stack>
      </Box>
    ),

    visits: () => (
      <Stack spacing={2.5} sx={{ maxWidth: 900 }}>
        {upcoming.length ? <Section title={t('المواعيد الجاية', 'Upcoming appointments')}><Stack spacing={1.5}>{upcoming.map((a) => upcomingRow(a))}</Stack></Section> : null}
        <Section title={t('الزيارات السابقة', 'Previous visits')}>
          {historyState || (past.length ? <Stack spacing={1.5}>{past.slice(0, shown).map(visitCard)}</Stack> : noVisits)}
          {past.length > shown ? <Button onClick={() => setShown((n) => n + PAGE)} sx={{ mt: 1.5, fontWeight: 700 }}>{t('زيارات أقدم', 'Older visits')}</Button> : null}
        </Section>
      </Stack>
    ),

    files: () => (
      <Stack spacing={2.5}>
        {files.length ? null : <AttachmentsGallery patientId={patientId} items={files} isArabic={isArabic} sx={cardSx} />}
        {labFiles.length ? <AttachmentsGallery patientId={patientId} items={labFiles} title={t('صور التحاليل', 'Lab photos')} isArabic={isArabic} sx={cardSx} /> : null}
        {otherFiles.length ? <AttachmentsGallery patientId={patientId} items={otherFiles} title={t('أشعة وملفات', 'X-rays & files')} isArabic={isArabic} sx={cardSx} /> : null}
        <Section title={t('نتائج التحاليل', 'Lab results')} action={<Button size="small" startIcon={<ScienceIcon fontSize="small" />} onClick={() => setLabOpen(true)} sx={btnSx}>{t('أضف تحليل', 'Add a lab')}</Button>}>
          <Paper elevation={0} sx={cardSx}>
            {labReports.map((r) => (
              <Stack key={r.id} direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ py: 0.75 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography fontWeight={700}>{(isArabic ? r.titleAr || r.titleEn : r.titleEn || r.titleAr) || r.title || t('تقرير معملي', 'Lab report')}</Typography>
                  <Typography variant="body2" color="text.secondary">{[r.dateStr || fmtNiceDate(r.date), r.labName].filter(Boolean).join(t('، ', ', '))}</Typography>
                </Box>
                <Button size="small" variant="outlined" onClick={() => setViewLab(r)}>{t('عرض', 'View')}</Button>
              </Stack>
            ))}
            <Stack spacing={2} sx={{ mt: labReports.length ? 1.5 : 0 }}>
              {labs.filter((lab) => !labReports.some((r) => lab.id === `report_${r.id}`)).map((lab) => <LabResult key={lab.id} lab={lab} />)}
            </Stack>
            {!labs.length && !labReports.length ? <Typography variant="body2" color="text.secondary">{t('مفيش نتائج مسجّلة', 'No results recorded')}</Typography> : null}
          </Paper>
        </Section>
        {!isDentist ? (
          <LabTrendAnalyzer
            patientId={patientId} doctorUid={uid} isArabic={isArabic}
            patientContext={`Age: ${patient.age || 'N/A'}, Gender: ${patient.gender || 'N/A'}, Conditions: ${listText(patient.conditions) || 'None'}, Meds: ${listText(patient.medications) || 'None'}`}
            onSaved={() => { setToast({ severity: 'success', text: t('نتائج التحليل اتحفظت في الملف', 'Lab results saved to the file') }); loadHistory(); }}
          />
        ) : null}
        <Section title={t('نتائج من معامل خارجية', 'Results from other labs')}>
          <Paper elevation={0} sx={cardSx}><ExternalLabs results={externalLabs} isArabic={isArabic} /></Paper>
        </Section>
      </Stack>
    ),

    data: () => (
      <Box sx={{ ...twoColumns, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '1fr 1fr' } }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <Section title={t('التاريخ الطبي', 'Medical history')} action={editButton('medical')}>
            <Paper elevation={0} sx={cardSx}>
              <Fact isArabic={isArabic} label={t('الحساسية', 'Allergies')} value={patient.allergies} onAdd={() => setEditTab('medical')} />
              <Fact isArabic={isArabic} label={t('الأمراض المزمنة', 'Chronic conditions')} value={patient.conditions} onAdd={() => setEditTab('medical')} />
              <Fact isArabic={isArabic} label={t('الأدوية الحالية', 'Current medications')} value={patient.medications} onAdd={() => setEditTab('medical')} />
              <Fact isArabic={isArabic} label={t('عوامل مهمة', 'Risk factors')} value={flags} onAdd={() => setEditTab('flags')} />
            </Paper>
          </Section>
          <Section title={t('القياسات', 'Measurements')} action={editButton('medical', vitals.length < 6 ? t('أضف القياسات', 'Add measurements') : undefined)}>
            <Paper elevation={0} sx={cardSx}>
              {vitals.length ? vitals.map(([name, value]) => <Fact key={name} isArabic={isArabic} label={name} value={value} />)
                : <Typography variant="body2" color="text.secondary">{t('مفيش قياسات مسجّلة', 'No measurements recorded')}</Typography>}
            </Paper>
          </Section>
          <Section title={t('الملاحظات', 'Notes')} action={editButton('flags')}>
            <Paper elevation={0} sx={cardSx}>
              <Fact isArabic={isArabic} label={t('ملاحظات طبية', 'Medical notes')} value={patient.notes} onAdd={() => setEditTab('flags')} />
              <Fact isArabic={isArabic} label={t('ملاحظات مالية', 'Financial notes')} value={patient.financialNotes} onAdd={() => setEditTab('flags')} />
            </Paper>
          </Section>
        </Stack>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <Section title={t('البيانات الشخصية', 'Personal details')} action={editButton('basics')}>
            <Paper elevation={0} sx={cardSx}>
              <Fact isArabic={isArabic} label={t('الموبايل', 'Phone')} value={phone} ltr onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('السن', 'Age')} value={patient.age ? t(`${patient.age} سنة`, `${patient.age} yrs`) : ''} onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('النوع', 'Gender')} value={genderLabel(patient, isArabic)} onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('فصيلة الدم', 'Blood type')} value={patient.bloodType} ltr onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('الحالة الاجتماعية', 'Marital status')} value={maritalLabel(patient, isArabic)} onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('العنوان', 'Address')} value={patient.address} onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('البريد الإلكتروني', 'Email')} value={patient.email} ltr onAdd={() => setEditTab('basics')} />
              <Fact isArabic={isArabic} label={t('رقم الملف', 'File number')} value={`#${patientId.slice(-6).toUpperCase()}`} ltr />
            </Paper>
          </Section>
          <Paper elevation={0} sx={cardSx}>
            <MedicalFileIntake
              patientId={patientId} patient={patient} isArabic={isArabic}
              onExtract={(extracted) => savePatient(extracted).catch((e) => {
                console.error('[Patient] intake', e);
                setToast({ severity: 'error', text: t('ماقدرناش نحفظ البيانات المستخرجة', 'Could not save the extracted data') });
              })}
            />
          </Paper>
        </Stack>
      </Box>
    ),
  };

  return (
    <AppLayout title={t('ملف المريض', 'Patient file')} subtitle={patient.name || ''}>
      <Stack spacing={2.5} dir={isArabic ? 'rtl' : 'ltr'}>
        {patient.mergedInto ? (
          <Alert severity="warning" sx={{ ...alertSx, fontWeight: 700 }} action={<Button color="inherit" size="small" component={Link} href={withLang(`/patients/${patient.mergedInto}`)}>{t('افتح الملف الأساسي', 'Open the main file')}</Button>}>
            {t('الملف ده اتدمج في ملف تاني.', 'This file was merged into another one.')}
          </Alert>
        ) : null}

        <Paper elevation={0} sx={{ ...cardSx, pb: '0 !important', position: { md: 'sticky' }, top: { md: 82 }, zIndex: 30 }}>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.5}>
            <IconButton onClick={() => router.back()} aria-label={t('رجوع', 'Back')} edge="start"><ArrowBackIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} /></IconButton>
            <Box sx={{ flex: '1 1 130px', minWidth: 0 }}>
              <Typography component="h1" fontWeight={800} sx={{ fontSize: { xs: 19, md: 22 }, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{patient.name || patient.name_ar || t('مريض من غير اسم', 'Unnamed patient')}</Typography>
              {facts.length ? <Typography variant="body2" color="text.secondary">{facts.join(t('، ', ', '))}</Typography> : null}
            </Box>
            {phone ? (
              <Stack direction="row">
                <IconButton component="a" href={`tel:${phone}`} color="primary" aria-label={t('اتصال', 'Call')}><PhoneIcon /></IconButton>
                <IconButton component="a" href={`https://wa.me/${waDigits.startsWith('20') ? waDigits : `20${waDigits}`}`} target="_blank" rel="noopener noreferrer" color="success" aria-label={t('واتساب', 'WhatsApp')}><WhatsAppIcon /></IconButton>
              </Stack>
            ) : null}
            <Stack direction="row" gap={1} sx={{ flex: { xs: '1 1 100%', sm: '0 0 auto' } }}>
              <Button variant="contained" startIcon={<DescriptionIcon />} component={Link} href={withLang(`/visit/new?patientId=${encodeURIComponent(patientId)}`)} sx={{ ...btnSx, flex: { xs: 1, sm: 'none' }, whiteSpace: 'nowrap' }}>{t('اكتب تقرير', 'Write a report')}</Button>
              <Button variant="outlined" startIcon={<EventIcon />} component={Link} href={withLang(`/appointments/new?patientId=${encodeURIComponent(patientId)}`)} sx={{ ...btnSx, flex: { xs: 1, sm: 'none' }, whiteSpace: 'nowrap' }}>{t('حجز', 'Book')}</Button>
              <IconButton onClick={(e) => setMenuAt(e.currentTarget)} aria-label={t('المزيد', 'More')} aria-haspopup="menu"><MoreVertIcon /></IconButton>
            </Stack>
          </Stack>

          <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1.25 }}>
            {[...alerts, ...(isDentist ? dentalAlerts(patient) : [])].map((a) => (
              <Chip
                key={a.t} label={a.t} size="small" color={a.c === '#dc2626' ? 'error' : 'default'} variant={a.c === '#dc2626' ? 'filled' : 'outlined'}
                sx={{ fontWeight: 700, height: 'auto', maxWidth: '100%', ...(a.c === '#dc2626' ? {} : { color: a.c, borderColor: a.c }), '& .MuiChip-label': { whiteSpace: 'normal', py: 0.4 } }}
              />
            ))}
            {!recorded(patient.allergies) ? (
              <Chip size="small" variant="outlined" clickable onClick={() => setEditTab('medical')} label={t('الحساسية مش مسجّلة. أضفها', 'Allergies not recorded. Add')} sx={{ fontWeight: 700, borderStyle: 'dashed', color: 'text.secondary' }} />
            ) : null}
          </Stack>

          <Tabs
            value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" aria-label={t('أقسام ملف المريض', 'Patient file sections')}
            sx={{ mt: 1, minHeight: 44, '& .MuiTab-root': { minHeight: 44, minWidth: 0, px: 0.5, fontWeight: 800, fontSize: 14.5, textTransform: 'none' } }}
          >
            {TABS.map(([key, ar, en]) => (
              <Tab
                key={key} value={key} id={`patient-tab-${key}`} aria-controls={`patient-panel-${key}`}
                label={key === 'files' && unseen ? <Badge color="error" badgeContent={unseen} sx={{ '& .MuiBadge-badge': { position: 'static', transform: 'none', marginInlineStart: '6px' } }}>{t(ar, en)}</Badge> : t(ar, en)}
              />
            ))}
          </Tabs>
        </Paper>

        {TABS.filter(([key]) => opened.current.has(key)).map(([key]) => (
          <Box key={key} role="tabpanel" id={`patient-panel-${key}`} aria-labelledby={`patient-tab-${key}`} hidden={tab !== key}>{panes[key]()}</Box>
        ))}
      </Stack>

      <Menu anchorEl={menuAt} open={Boolean(menuAt)} onClose={() => setMenuAt(null)} dir={isArabic ? 'rtl' : 'ltr'}>
        <MenuItem onClick={() => { setMenuAt(null); setEditTab('basics'); }}><ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>{t('عدّل البيانات', 'Edit details')}</MenuItem>
        <MenuItem onClick={() => { setMenuAt(null); setLabOpen(true); }}><ListItemIcon><ScienceIcon fontSize="small" /></ListItemIcon>{t('أضف تحليل', 'Add a lab')}</MenuItem>
        <MenuItem onClick={print} disabled={ai.busy}><ListItemIcon><PrintIcon fontSize="small" /></ListItemIcon>{t('اطبع الملخص', 'Print the summary')}</MenuItem>
      </Menu>

      {editTab ? <EditPatientDrawer patient={patient} initialTab={editTab} isArabic={isArabic} onSave={savePatient} onClose={() => setEditTab(null)} /> : null}
      {labOpen ? <AddLabReportDialog open onClose={() => setLabOpen(false)} isArabic={isArabic} onSaved={() => { setLabOpen(false); loadHistory(); }} /> : null}
      {viewReport ? <ReportViewDialog open onClose={() => setViewReport(null)} report={viewReport} isAr={isArabic} /> : null}
      {viewLab ? <LabReportDialog report={viewLab} isArabic={isArabic} onClose={() => setViewLab(null)} /> : null}
      {calcOpen && isDentist ? <DentalCalculatorsDialog open onClose={() => setCalcOpen(false)} isArabic={isArabic} weight={patient.weight} /> : null}
      {calcOpen && !isDentist ? (
        <ClinicalCalculatorsDialog
          open onClose={() => setCalcOpen(false)} patient={patient} specialty={profile?.specialty_ar || profile?.specialty_en || ''}
          latestCreatinine={findLatestCreatinine(labs)} isArabic={isArabic}
        />
      ) : null}
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </AppLayout>
  );
}
