// "Add report": the appointment page is the only place reports are written, so this only finds the right visit.
// ?appointmentId= or ?patientId= go straight there; otherwise the doctor picks the patient.
'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { Alert, Box, Button, CircularProgress, Container, List, ListItemButton, ListItemText, Paper, Stack, TextField, Typography } from '@mui/material';
import { collection, getDocs, query, where } from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import Protected from '@/components/Protected';
import { db } from '@/lib/firebase';
import { useAuth } from '@/providers/AuthProvider';
import { QUEUE_INFO, format12h, nameWithRelation, partitionQueue, subscribeDayAppointments, toYMD } from '@/lib/clinic/queue';
import { matchesPerson } from '@/lib/clinic/search';
import { visitToday } from '@/lib/visit/target';

const AddPatientDialog = dynamic(() => import('@/components/patients/AddPatientDialog'), { ssr: false });
const AddLabReportDialog = dynamic(() => import('@/components/reports/AddLabReportDialog'), { ssr: false });
const SHOWN = 30;

export default function NewVisitReportPage() {
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  const { lang, patientId, appointmentId } = router.query;
  const isArabic = lang ? String(lang).toLowerCase().startsWith('ar') : true;
  const t = (ar, en) => (isArabic ? ar : en);
  const langQuery = `lang=${isArabic ? 'ar' : 'en'}`;

  const [today, setToday] = React.useState([]);
  const [patients, setPatients] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [opening, setOpening] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [lab, setLab] = React.useState(false);

  const openPatient = React.useCallback(async (id, go = router.push) => {
    setOpening(true);
    let visit = null;
    try {
      const date = toYMD();
      const snaps = await Promise.all(['doctorId', 'doctorUID'].map((field) => (
        getDocs(query(collection(db, 'appointments'), where(field, '==', uid), where('date', '==', date))))));
      visit = visitToday(snaps.flatMap((s) => s.docs).map((d) => ({ ...d.data(), id: d.id })), { doctorUid: uid, patientId: id, date });
    } catch (e) {
      console.warn('[NewReport] today', e?.message);
    }
    go(visit ? `/appointments/${visit.id}?report=1&${langQuery}` : `/appointments/report?patientId=${encodeURIComponent(id)}&${langQuery}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, langQuery]);

  const direct = Boolean(appointmentId || patientId);
  React.useEffect(() => {
    if (!router.isReady || !uid) return;
    if (appointmentId) router.replace(`/appointments/${encodeURIComponent(appointmentId)}?report=1&${langQuery}`);
    else if (patientId) openPatient(String(patientId), router.replace);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, uid, appointmentId, patientId]);

  React.useEffect(() => {
    if (!uid || !router.isReady || direct) return undefined;
    let active = true;
    const col = collection(db, 'patients');
    Promise.all([
      getDocs(query(col, where('associatedDoctors', 'array-contains', uid))),
      getDocs(query(col, where('registeredBy', '==', uid))),
    ]).then((snaps) => {
      if (!active) return;
      const byId = new Map(snaps.flatMap((s) => s.docs).map((d) => [d.id, { ...d.data(), id: d.id }]));
      setPatients([...byId.values()].filter((p) => !p.mergedInto)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar')));
    }).catch(() => { if (active) { setFailed(true); setPatients([]); } });
    const stop = subscribeDayAppointments({ doctorUid: uid, date: toYMD() }, setToday);
    return () => { active = false; stop(); };
  }, [uid, router.isReady, direct]);

  const { inRoom, waiting, notArrived, done } = partitionQueue(today);
  const visits = [...inRoom, ...waiting, ...notArrived, ...done].filter((a) => matchesPerson(search, a.patientName, a.patientPhone));
  const found = (patients || []).filter((p) => matchesPerson(search, p.name || p.name_ar || p.name_en, p.phone || p.mobile));

  if (!router.isReady || direct || opening) {
    return <Protected><AppLayout><Stack alignItems="center" sx={{ py: 10 }}><CircularProgress /></Stack></AppLayout></Protected>;
  }

  return (
    <Protected>
      <AppLayout title={t('تقرير جديد', 'New report')} subtitle={t('اختر المريض، والتقرير يتكتب في صفحة الموعد', 'Pick the patient. The report is written on the appointment page')}>
        <Container maxWidth="sm" disableGutters dir={isArabic ? 'rtl' : 'ltr'} sx={{ pb: 6 }}>
          <TextField
            autoFocus fullWidth value={search} onChange={(e) => setSearch(e.target.value)}
            label={t('دوّر باسم المريض أو رقمه', 'Search by patient name or phone')} sx={{ bgcolor: '#fff', borderRadius: 2 }}
          />
          <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1.5, mb: 2.5 }}>
            <Button variant="outlined" onClick={() => setAdding(true)}>{t('مريض جديد', 'New patient')}</Button>
            <Button onClick={() => setLab(true)}>{t('إدخال نتيجة تحليل', 'Enter a lab result')}</Button>
          </Stack>

          {visits.length > 0 && (
            <Section title={t('مرضى النهارده', "Today's patients")}>
              {visits.map((a) => {
                const info = QUEUE_INFO[a.queueStatus];
                return (
                  <ListItemButton key={a.id} divider sx={{ textAlign: 'start' }} onClick={() => router.push(`/appointments/${a.id}?report=1&${langQuery}`)}>
                    <ListItemText
                      primary={nameWithRelation(a, isArabic)} primaryTypographyProps={{ fontWeight: 700 }}
                      secondary={[format12h(a.time, isArabic), info && t(info.ar, info.en)].filter(Boolean).join('، ')}
                    />
                  </ListItemButton>
                );
              })}
            </Section>
          )}

          <Section title={t('كل المرضى', 'All patients')}>
            {!patients ? <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={26} /></Box> : null}
            {failed ? <Alert severity="error">{t('ماقدرناش نحمّل المرضى. اتأكد من النت وحدّث الصفحة.', 'Could not load patients. Check your connection and refresh.')}</Alert> : null}
            {patients && !failed && !found.length ? (
              <Typography color="text.secondary" sx={{ p: 2 }}>{t('مفيش مريض بالاسم أو الرقم ده.', 'No patient matches this name or phone.')}</Typography>
            ) : null}
            {found.slice(0, SHOWN).map((p) => (
              <ListItemButton key={p.id} divider sx={{ textAlign: 'start' }} onClick={() => openPatient(p.id)}>
                <ListItemText
                  primary={p.name || p.name_ar || p.name_en || t('مريض بدون اسم', 'Unnamed')} primaryTypographyProps={{ fontWeight: 700 }}
                  secondary={[p.age && t(`${p.age} سنة`, `${p.age} yrs`), p.phone || p.mobile].filter(Boolean).join('، ')}
                />
              </ListItemButton>
            ))}
            {found.length > SHOWN ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                {t(`باقي ${found.length - SHOWN} مريض. اكتب الاسم عشان توصل أسرع.`, `${found.length - SHOWN} more. Type a name to narrow the list.`)}
              </Typography>
            ) : null}
          </Section>
        </Container>

        {adding ? <AddPatientDialog open onClose={() => setAdding(false)} isArabic={isArabic} onSaved={(id) => { setAdding(false); if (typeof id === 'string') openPatient(id); }} /> : null}
        {lab ? <AddLabReportDialog open onClose={() => setLab(false)} isArabic={isArabic} onSaved={() => router.push(`/patient-reports?${langQuery}`)} /> : null}
      </AppLayout>
    </Protected>
  );
}

function Section({ title, children }) {
  return (
    <Box component="section" sx={{ mb: 3 }}>
      <Typography component="h2" fontWeight={800} sx={{ mb: 1 }}>{title}</Typography>
      <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}><List disablePadding>{children}</List></Paper>
    </Box>
  );
}
