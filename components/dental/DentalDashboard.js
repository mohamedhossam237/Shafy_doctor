import Link from 'next/link';
import { Alert, Button, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import DentalToothIcon from '@/components/DentalToothIcon';
import SectionCard, { EmptyState } from '@/components/ui/SectionCard';
import { OPEN_STATUSES, todayKey } from '@/lib/dental';
import { useDentalRecords } from '@/lib/dentalRecords';
import { isInactiveStatus } from '@/lib/clinic/queue';

export default function DentalDashboard({ doctorUid, appointments, isArabic }) {
  const t = (ar, en) => isArabic ? ar : en;
  const { rows, loading, error } = useDentalRecords({ doctorUid });
  const lang = isArabic ? 'ar' : 'en';
  const today = todayKey();
  const procedures = new Map();
  for (const appointment of appointments) {
    if (isInactiveStatus(appointment.status)) continue;
    const label = appointment.procedure || t('كشف', 'Exam');
    procedures.set(label, (procedures.get(label) || 0) + 1);
  }
  const labs = rows.filter((row) => row.kind === 'labs' && OPEN_STATUSES.labs.includes(row.status));
  const labsToday = labs.filter((row) => row.due === today).length;
  const labsLate = labs.filter((row) => row.due && row.due < today && row.status !== 'received').length;
  const plans = rows.filter((row) => row.kind === 'plans' && row.status === 'proposed');
  const proposed = plans.reduce((total, row) => total + (Number(row.estimate) || 0), 0);
  const recalls = rows.filter((row) => row.kind === 'recalls' && OPEN_STATUSES.recalls.includes(row.status) && row.due && row.due <= today);

  return (
    <SectionCard
      icon={<DentalToothIcon color="primary" />}
      title={t('إجراءات النهارده', "Today's procedures")}
      subtitle={t('ملخص سريع لحالات الأسنان المفتوحة', 'A quick look at the open dental cases')}
      alert={error ? <Alert severity="warning">{t('تعذر تحميل متابعات الأسنان.', 'Could not load dental follow-ups.')}</Alert> : null}
    >
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
        {[...procedures].sort((a, b) => b[1] - a[1]).map(([name, count]) => <Chip key={name} label={`${name} · ${count}`} color="primary" variant="outlined" />)}
      </Stack>
      {procedures.size === 0 && (
        <EmptyState
          title={t('مفيش إجراءات محجوزة النهارده.', 'No procedures booked today.')}
          description={t('أي حجز جديد بيظهر هنا تلقائيًا مع نوع الإجراء.', 'New bookings appear here automatically with their procedure.')}
        />
      )}
      {loading && <LinearProgress />}
      {!loading && !error && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          {[
            ['labs', t(`${labs.length} حالات معمل مفتوحة`, `${labs.length} open lab cases`), t(`${labsToday} اليوم · ${labsLate} متأخرة`, `${labsToday} due today · ${labsLate} late`)],
            ['plans', t(`${plans.length} بنود في انتظار الموافقة`, `${plans.length} plan items awaiting approval`), `${proposed.toLocaleString(lang)} ${t('ج.م', 'EGP')}`],
            ['recalls', t(`${recalls.length} مراجعات مستحقة`, `${recalls.length} recalls due`), t('عرض المراجعات وإرسال تذكير', 'View recalls and send reminders')],
          ].map(([tab, label, detail]) => (
            <Button key={tab} component={Link} href={{ pathname: '/dental/cases', query: { tab, lang } }} variant="outlined" sx={{ flex: 1, display: 'block', textAlign: 'start', p: 1.25, borderRadius: 3 }}>
              <Typography fontWeight={800}>{label}</Typography>
              <Typography variant="caption" color="text.secondary">{detail}</Typography>
            </Button>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}
