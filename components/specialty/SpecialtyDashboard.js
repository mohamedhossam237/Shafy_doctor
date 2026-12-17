'use client';
import Link from 'next/link';
import { Alert, Button, Chip, Stack, Typography } from '@mui/material';
import SectionCard, { EmptyState } from '@/components/ui/SectionCard';
import { isInactiveStatus } from '@/lib/clinic/queue';

/**
 * Home-page card for a specialty workspace: how many of today's patients were examined,
 * and which of them have findings that need attention (flags from the specialty config).
 */
export default function SpecialtyDashboard({ spec, appointments = [], isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const lang = isArabic ? 'ar' : 'en';
  const active = appointments.filter((a) => !isInactiveStatus(a.status));
  const examined = active.filter((a) => a.specialtyData?.key === spec.key && a.specialtyData.values);
  const flagged = examined
    .map((a) => ({ appt: a, flags: spec.flags(a.specialtyData.values, isArabic, {}).filter((f) => f.level !== 'success') }))
    .filter((x) => x.flags.length);
  const urgent = flagged.filter((x) => x.flags.some((f) => f.level === 'error' || f.level === 'warning'));

  return (
    <SectionCard
      title={t(`ملخص ${spec.panelAr} اليوم`, `Today's ${spec.panelEn} summary`)}
      subtitle={t('مرضى النهارده وحالاتهم التي تحتاج انتباه', "Today's patients and the findings that need attention")}
      actions={<Button size="small" component={Link} href={{ pathname: '/patients', query: { lang } }}>{t('سجلات المرضى', 'Patients')}</Button>}
    >
      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1}>
        <Chip label={t(`${active.length} مريض`, `${active.length} patients`)} variant="outlined" sx={{ fontWeight: 800 }} />
        <Chip label={t(`${examined.length} تم تسجيل فحصهم`, `${examined.length} exam recorded`)} color="primary" variant="outlined" sx={{ fontWeight: 800 }} />
        <Chip label={t(`${urgent.length} تنبيهات`, `${urgent.length} alerts`)} color={urgent.length ? 'warning' : 'default'} variant={urgent.length ? 'filled' : 'outlined'} sx={{ fontWeight: 800 }} />
      </Stack>
      {flagged.length === 0 ? (
        <EmptyState
          title={t('مفيش تنبيهات سريرية النهارده.', 'No clinical alerts today.')}
          description={t('لما تسجّل فحص التخصص في الكشف هتظهر هنا القيم الخارجة عن الطبيعي.', 'Record the specialty exam during a visit and abnormal values show up here.')}
        />
      ) : (
        <Stack spacing={1}>
          {flagged.map(({ appt, flags }) => (
            <Alert key={appt.id} severity={flags.some((f) => f.level === 'error') ? 'error' : 'warning'} sx={{ borderRadius: 2.5 }}>
              <Typography fontWeight={800} variant="body2">{appt.patientName || t('مريض', 'Patient')}</Typography>
              <Typography variant="caption">{flags.map((f) => f.text).join(' • ')}</Typography>
            </Alert>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}
