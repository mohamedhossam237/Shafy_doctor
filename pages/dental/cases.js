import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  InputAdornment, LinearProgress, Paper, Stack, TextField, Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import DentalToothIcon from '@/components/DentalToothIcon';
import { db } from '@/lib/firebase';
import { DENTAL_MODULES, dentalRecordTime, labelOf, OPEN_STATUSES, STATUS_COLORS, todayKey } from '@/lib/dental';
import { useDentalRecords } from '@/lib/dentalRecords';
import { useAuth } from '@/providers/AuthProvider';

const SECTIONS = [
  ['labs', 'حالات المعمل المفتوحة', 'Open lab cases', 'due'],
  ['recalls', 'المراجعات الدورية', 'Recalls', 'due'],
  ['plans', 'خطط علاج لم تكتمل', 'Open treatment plans'],
  ['referrals', 'تحويلات مفتوحة', 'Open referrals', 'date'],
];

const PAGE_SIZE = 24;

function patientLabel(patient) {
  return patient?.name || patient?.name_ar || patient?.nameAr || patient?.fullName ||
    [patient?.firstName, patient?.lastName].filter(Boolean).join(' ') || patient?.phone || patient?.id;
}

export default function DentalCasesPage() {
  const router = useRouter();
  const { doctorUid, isDentist, loading: authLoading } = useAuth();
  const { rows, error, loading } = useDentalRecords({ doctorUid: isDentist ? doctorUid : null });
  const [reminder, setReminder] = useState(null);
  const [patients, setPatients] = useState([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [patientsError, setPatientsError] = useState(false);
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const lang = router.query.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang === 'ar' ? ar : en;
  const today = todayKey();
  const tab = SECTIONS.some(([key]) => key === router.query.tab) ? router.query.tab : '';

  // Every patient registered with (or linked to) this dentist.
  useEffect(() => {
    if (!isDentist || !doctorUid) {
      setPatients([]);
      return undefined;
    }
    let active = true;
    setPatientsLoading(true);
    setPatientsError(false);
    (async () => {
      try {
        const patientsCol = collection(db, 'patients');
        const [byDoctor, byOwner] = await Promise.all([
          getDocs(query(patientsCol, where('associatedDoctors', 'array-contains', doctorUid))),
          getDocs(query(patientsCol, where('registeredBy', '==', doctorUid))),
        ]);
        if (!active) return;
        const merged = new Map();
        for (const snapshot of [byDoctor, byOwner]) {
          snapshot.docs.forEach((item) => {
            if (!merged.has(item.id)) merged.set(item.id, { id: item.id, ...item.data() });
          });
        }
        const list = [...merged.values()].filter((patient) => !patient.mergedInto && !patient.isMedicalRep);
        list.sort((a, b) => String(patientLabel(a)).localeCompare(String(patientLabel(b)), 'ar'));
        setPatients(list);
      } catch {
        if (active) setPatientsError(true);
      } finally {
        if (active) setPatientsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [doctorUid, isDentist]);

  // Dental activity per patient, from the records already loaded for the cases below.
  const dentalByPatient = useMemo(() => {
    const map = new Map();
    for (const row of rows) {
      if (!row.patientID) continue;
      const entry = map.get(row.patientID) || { chart: 0, openPlans: 0, labs: 0, recalls: 0, last: 0 };
      if (row.kind === 'chart') entry.chart += 1;
      if (row.kind === 'plans' && OPEN_STATUSES.plans.includes(row.status)) entry.openPlans += 1;
      if (row.kind === 'labs' && OPEN_STATUSES.labs.includes(row.status)) entry.labs += 1;
      if (row.kind === 'recalls' && OPEN_STATUSES.recalls.includes(row.status) && row.due && row.due <= today) entry.recalls += 1;
      entry.last = Math.max(entry.last, dentalRecordTime(row));
      map.set(row.patientID, entry);
    }
    return map;
  }, [rows, today]);

  const filteredPatients = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return patients;
    return patients.filter((patient) => [patientLabel(patient), patient.phone, patient.mobile, patient.id]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(term)));
  }, [patients, search]);

  const shownPatients = filteredPatients.slice(0, visibleCount);
  const withDentalFile = patients.filter((patient) => dentalByPatient.has(patient.id)).length;

  async function prepareReminder(row) {
    setReminder({ loading: true });
    try {
      const snap = await getDoc(doc(db, 'patients', row.patientID));
      const patient = snap.data();
      const digits = String(patient?.phone || patient?.mobile || '').replace(/\D/g, '').replace(/^00/, '');
      const number = /^01\d{9}$/.test(digits) ? `2${digits}` : digits;
      if (!/^[1-9]\d{7,14}$/.test(number)) {
        setReminder({ error: t('مفيش رقم واتساب صالح مسجل للمريض.', 'This patient has no valid WhatsApp number.') });
        return;
      }
      const message = t(`أهلاً ${row.patientName || ''}، معاد مراجعتك في عيادة الأسنان ${row.due || ''}. ابعتلنا عشان نحدد الميعاد المناسب.`,
        `Hello ${row.patientName || ''}, your dental recall is due ${row.due || ''}. Please message us to arrange your appointment.`);
      setReminder({ message, href: `https://wa.me/${number}?text=${encodeURIComponent(message)}` });
    } catch {
      setReminder({ error: t('تعذر تحميل رقم المريض.', 'Could not load the patient’s number.') });
    }
  }

  function patientCard(patient) {
    const stats = dentalByPatient.get(patient.id);
    const phone = patient.phone || patient.mobile;
    const detail = [phone, patient.age ? `${patient.age} ${t('سنة', 'yrs')}` : ''].filter(Boolean).join(' · ');
    return (
      <Paper key={patient.id} variant="outlined" sx={{ p: 1.5, borderRadius: 3 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 36, height: 36, borderRadius: '12px', bgcolor: 'primary.light', color: 'primary.dark', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
              <DentalToothIcon fontSize="small" />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography fontWeight={800} noWrap title={patientLabel(patient)}>{patientLabel(patient)}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap>{detail || '—'}</Typography>
            </Box>
            {stats?.last ? (
              <Typography variant="caption" color="text.secondary">
                {new Date(stats.last).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')}
              </Typography>
            ) : null}
          </Stack>
          <Stack direction="row" gap={0.5} useFlexGap flexWrap="wrap">
            {stats?.chart ? <Chip size="small" variant="outlined" color="primary" label={t(`${stats.chart} نتيجة`, `${stats.chart} findings`)} /> : null}
            {stats?.openPlans ? <Chip size="small" variant="outlined" color="warning" label={t(`${stats.openPlans} بند مفتوح`, `${stats.openPlans} open plan items`)} /> : null}
            {stats?.labs ? <Chip size="small" variant="outlined" color="info" label={t(`${stats.labs} معمل`, `${stats.labs} lab cases`)} /> : null}
            {stats?.recalls ? <Chip size="small" variant="outlined" color="error" label={t(`${stats.recalls} مراجعة مستحقة`, `${stats.recalls} recalls due`)} /> : null}
            {!stats ? <Chip size="small" variant="outlined" label={t('مفيش سجل أسنان لسه', 'No dental file yet')} /> : null}
          </Stack>
          <Stack direction="row" gap={1}>
            <Button size="small" variant="contained" component={Link} href={{ pathname: '/dental/chart', query: { patientId: patient.id, lang } }}>
              {t('ملف الأسنان', 'Dental file')}
            </Button>
            <Button size="small" variant="outlined" component={Link} href={{ pathname: '/prescription/new', query: { patientId: patient.id, lang } }}>
              {t('تقرير وروشتة', 'Report')}
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }

  return (
    <AppLayout title={t('حالات الأسنان', 'Dental cases')}>
      {authLoading || loading ? <CircularProgress /> : !isDentist ? (
        <Alert severity="info">{t('هذه الصفحة متاحة في وضع طبيب الأسنان.', 'This page is available in dentist mode.')}</Alert>
      ) : (
        <Stack spacing={2.5} dir={t('rtl', 'ltr')}>
          <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
            <Button component={Link} href={{ pathname: '/patients', query: { lang } }} variant="contained">{t('ابحث عن مريض', 'Find a patient')}</Button>
            <Button component={Link} href={{ pathname: '/dental/procedures', query: { lang } }}>{t('كتالوج الإجراءات', 'Procedure catalog')}</Button>
          </Stack>

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 4 }}>
            <Stack spacing={1.5}>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1}>
                <Box>
                  <Typography variant="h6" fontWeight={800}>
                    {t(`كل المرضى (${patients.length})`, `All patients (${patients.length})`)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t(`${withDentalFile} منهم عندهم ملف أسنان — دوس على المريض تفتح ملفه أو تكتب تقرير.`,
                      `${withDentalFile} of them have a dental file — open a file or write a report.`)}
                  </Typography>
                </Box>
                <TextField
                  size="small"
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setVisibleCount(PAGE_SIZE); }}
                  placeholder={t('ابحث بالاسم أو الموبايل', 'Search name or phone')}
                  InputProps={{ startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> }}
                  sx={{ minWidth: { sm: 300 } }}
                />
              </Stack>

              {patientsLoading && <LinearProgress />}
              {patientsError && <Alert severity="warning">{t('تعذر تحميل قائمة المرضى.', 'Could not load the patient list.')}</Alert>}
              {!patientsLoading && !patientsError && filteredPatients.length === 0 && (
                <Typography color="text.secondary">
                  {search
                    ? t('مفيش نتائج مطابقة للبحث.', 'No patients match your search.')
                    : t('لسه مفيش مرضى مسجلين على حسابك.', 'No patients are registered on your account yet.')}
                </Typography>
              )}
              {shownPatients.length > 0 && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 }}>
                  {shownPatients.map(patientCard)}
                </Box>
              )}
              {filteredPatients.length > shownPatients.length && (
                <Button onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} sx={{ alignSelf: 'center' }}>
                  {t(`عرض المزيد (${filteredPatients.length - shownPatients.length})`,
                    `Show more (${filteredPatients.length - shownPatients.length})`)}
                </Button>
              )}
            </Stack>
          </Paper>

          <Stack spacing={1.5}>
            <Typography variant="h6" fontWeight={800}>{t('الحالات المفتوحة', 'Open cases')}</Typography>
            <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
              {[['', 'الكل', 'All cases'], ...SECTIONS].map(([key, ar, en]) => (
                <Chip key={key} component={Link} href={{ pathname: '/dental/cases', query: key ? { lang, tab: key } : { lang } }} clickable variant={tab === key ? 'filled' : 'outlined'} color={tab === key ? 'primary' : 'default'} label={t(ar, en)} />
              ))}
            </Stack>
            {error ? <Alert severity="error">{t('تعذر تحميل حالات الأسنان.', 'Could not load dental cases.')}</Alert> : SECTIONS.filter(([key]) => !tab || key === tab).map(([key, ar, en, dateKey]) => {
              const cases = rows.filter((row) => row.patientID && row.kind === key && OPEN_STATUSES[key].includes(row.status))
                .sort((a, b) => String(a[dateKey] || '9999').localeCompare(String(b[dateKey] || '9999')));
              return (
                <Paper variant="outlined" key={key} sx={{ p: 2, borderRadius: 4 }}>
                  <Stack spacing={1}>
                    <Typography variant="h6" fontWeight={800}>{t(ar, en)} ({cases.length})</Typography>
                    {cases.length === 0 && <Typography color="text.secondary">{t('لا توجد حالات مفتوحة.', 'No open cases.')}</Typography>}
                    {cases.map((row) => (
                      <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }} sx={{ p: 1.25, bgcolor: 'action.hover', borderRadius: 2 }}>
                        <Stack flex={1}>
                          <Button component={Link} href={{ pathname: '/dental/chart', query: { patientId: row.patientID, tab: key, lang } }} sx={{ alignSelf: 'start', textAlign: 'start', p: 0, minWidth: 0 }}>
                            {row.patientName || t('ملف المريض', 'Patient file')}
                          </Button>
                          <Typography variant="body2">{DENTAL_MODULES[key].title_of(row)}</Typography>
                        </Stack>
                        <Chip size="small" label={t(labelOf(key, 'status', row.status), row.status)} variant="outlined" sx={{ color: STATUS_COLORS[row.status] }} />
                        {row[dateKey] && <Typography variant="body2" color={row[dateKey] < today ? 'error' : 'text.secondary'}>{row[dateKey]}</Typography>}
                        {key === 'recalls' && <Button size="small" onClick={() => prepareReminder(row)}>{t('تذكير واتساب', 'WhatsApp reminder')}</Button>}
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Stack>
      )}
      <Dialog open={Boolean(reminder)} onClose={() => reminder?.loading || setReminder(null)}>
        <DialogTitle>{t('تذكير واتساب', 'WhatsApp reminder')}</DialogTitle>
        <DialogContent>
          {reminder?.loading && <CircularProgress size={24} />}
          {reminder?.error && <Alert severity="error">{reminder.error}</Alert>}
          {reminder?.message && <Typography>{reminder.message}</Typography>}
        </DialogContent>
        <DialogActions>
          <Button disabled={reminder?.loading} onClick={() => setReminder(null)}>{t('إغلاق', 'Close')}</Button>
          {reminder?.href && <Button component="a" href={reminder.href} target="_blank" rel="noopener noreferrer">{t('افتح واتساب', 'Open WhatsApp')}</Button>}
        </DialogActions>
      </Dialog>
    </AppLayout>
  );
}
