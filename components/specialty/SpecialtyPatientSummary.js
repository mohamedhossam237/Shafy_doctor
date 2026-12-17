'use client';
import * as React from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { Alert, Box, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import SectionCard from '@/components/ui/SectionCard';
import { db } from '@/lib/firebase';
import { specialtyVisits, trendOf } from '@/lib/specialties';

/** Patient-file card: the latest exam flags and the trend of the specialty's key measurements. */
export default function SpecialtyPatientSummary({ spec, patientId, doctorUid, isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [visits, setVisits] = React.useState(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    if (!patientId || !doctorUid) return;
    let cancelled = false;
    getDocs(query(collection(db, 'appointments'), where('patientId', '==', patientId), limit(40)))
      .then((snap) => {
        if (cancelled) return;
        setVisits(specialtyVisits(snap.docs.map((d) => ({ id: d.id, ...d.data() })), spec.key, doctorUid));
      })
      .catch(() => !cancelled && setError(true));
    return () => { cancelled = true; };
  }, [patientId, doctorUid, spec.key]);

  const fields = spec.sections.flatMap((s) => s.fields);
  const label = (key) => { const f = fields.find((x) => x.key === key); return f ? (isArabic ? f.ar : f.en) : key; };
  const unit = (key) => fields.find((x) => x.key === key)?.unit || '';
  const latest = visits?.[0];
  const flags = latest ? spec.flags(latest.specialtyData.values, isArabic, {}) : [];

  return (
    <SectionCard title={t(`ملف ${spec.panelAr}`, `${spec.panelEn} file`)} sx={{ borderColor: spec.color }}
      alert={error ? <Alert severity="warning">{t('تعذر تحميل بيانات الفحص.', 'Could not load exam data.')}</Alert> : null}>
      {visits === null && !error && <LinearProgress />}
      {visits && visits.length === 0 && (
        <Typography variant="body2" color="text.secondary">{t('لا يوجد فحص مسجل بعد — سجّل الفحص من شاشة الكشف.', 'No exam recorded yet — record it from the visit screen.')}</Typography>
      )}
      {latest && (
        <>
          <Typography variant="caption" color="text.secondary">{t('آخر فحص', 'Latest exam')}: {latest.date}</Typography>
          {flags.length > 0 && (
            <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap">
              {flags.map((f) => <Chip key={f.text} size="small" label={f.text} color={f.level === 'error' ? 'error' : f.level === 'warning' ? 'warning' : 'default'} sx={{ fontWeight: 700 }} />)}
            </Stack>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.25 }}>
            {spec.trackKeys.map((key) => {
              const series = visits.map((v) => ({ date: v.date, value: v.specialtyData.values[key] })).filter((x) => x.value !== undefined && x.value !== '');
              if (!series.length) return null;
              const trend = trendOf(series[0]?.value, series[1]?.value);
              return (
                <Box key={key} sx={{ p: 1.25, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>{label(key)}</Typography>
                  <Typography fontWeight={900} dir="ltr" sx={{ textAlign: isArabic ? 'right' : 'left' }}>
                    {series[0].value} {unit(key)} {trend === 'up' ? '↑' : trend === 'down' ? '↓' : ''}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" dir="ltr" sx={{ display: 'block' }}>
                    {series.slice(1, 5).map((x) => x.value).join(' ← ') || '—'}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </>
      )}
    </SectionCard>
  );
}
