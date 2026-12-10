import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from '@mui/material';
import { doc, getDoc } from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { db } from '@/lib/firebase';
import { DENTAL_MODULES, labelOf, OPEN_STATUSES, STATUS_COLORS, todayKey } from '@/lib/dental';
import { useDentalRecords } from '@/lib/dentalRecords';
import { useAuth } from '@/providers/AuthProvider';

const SECTIONS = [
  ['labs', 'حالات المعمل المفتوحة', 'Open lab cases', 'due'],
  ['recalls', 'المراجعات الدورية', 'Recalls', 'due'],
  ['plans', 'خطط علاج لم تكتمل', 'Open treatment plans'],
  ['referrals', 'تحويلات مفتوحة', 'Open referrals', 'date'],
];

export default function DentalCasesPage() {
  const router = useRouter();
  const { doctorUid, isDentist, loading: authLoading } = useAuth();
  const { rows, error, loading } = useDentalRecords({ doctorUid: isDentist ? doctorUid : null });
  const [reminder, setReminder] = useState(null);
  const lang = router.query.lang === 'en' ? 'en' : 'ar';
  const t = (ar, en) => lang === 'ar' ? ar : en;
  const today = todayKey();
  const tab = SECTIONS.some(([key]) => key === router.query.tab) ? router.query.tab : '';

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
