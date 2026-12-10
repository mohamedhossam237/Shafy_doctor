import Link from 'next/link';
import { Alert, Button, Chip, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import DentalToothIcon from '@/components/DentalToothIcon';
import Odontogram2D from '@/components/dental/Odontogram2D';
import { DENTAL_MODULES, FINDINGS, planFinance, toothStates } from '@/lib/dental';
import { useDentalRecords } from '@/lib/dentalRecords';

export default function DentalPatientSummary({ patientId, doctorUid, isArabic, router }) {
  const t = (en, ar) => isArabic ? ar : en;
  const lang = isArabic ? 'ar' : 'en';
  const { rows, loading, error } = useDentalRecords({ patientId, doctorUid });
  const finance = planFinance(rows);
  const states = toothStates(rows);
  const imaging = rows.filter((row) => row.kind === 'imaging').slice(0, 4);
  const progress = finance.count ? Math.round(finance.completed / finance.count * 100) : 0;
  const findings = Object.values(states).filter((row) => row.finding && row.finding !== 'sound');
  const legend = [...new Set(findings.map((row) => row.finding))];
  const chart = (extra = {}) => ({ pathname: '/dental/chart', query: { patientId, lang, ...extra } });
  const amount = (value) => `${value.toLocaleString(lang)} ${t('EGP', 'ج.م')}`;

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 4, borderColor: 'primary.light' }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
          <DentalToothIcon color="primary" />
          <Typography variant="h6" fontWeight={900} flex={1}>{t('Dental file', 'ملف الأسنان')}</Typography>
          <Button component={Link} href={chart()}>{t('Open dental file', 'افتح ملف الأسنان')}</Button>
          <Button component={Link} href={{ pathname: '/dental/presentation', query: { patientId, lang } }} variant="contained">{t('Present to patient', 'اشرح للمريض')}</Button>
        </Stack>
        {loading && <LinearProgress />}
        {error && <Alert severity="warning">{t('Could not load the dental file.', 'تعذر تحميل ملف الأسنان.')}</Alert>}
        {!loading && !error && (
          <>
            <Odontogram2D states={states} quick onSelect={(tooth) => {
              if (tooth) router.push(chart({ tooth }));
            }} />
            <Typography variant="body2" color="text.secondary">
              {findings.length ? t(`${findings.length} teeth with recorded findings`, `${findings.length} سن عليهم ملاحظات`) : t('No findings recorded yet', 'مفيش نتائج مسجلة لسه')}
            </Typography>
            {legend.length > 0 && (
              <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
                {legend.map((finding) => (
                  <Chip key={finding} size="small" label={FINDINGS[finding]?.label || finding}
                    sx={{ fontWeight: 700, color: FINDINGS[finding]?.color, borderColor: FINDINGS[finding]?.color }} variant="outlined" />
                ))}
              </Stack>
            )}
            <Button component={Link} href={chart({ tab: 'plans' })} variant="outlined" sx={{ display: 'block', textAlign: 'start' }}>
              <Typography fontWeight={800}>{t(`Treatment plan · ${finance.completed} of ${finance.count} completed`, `خطة العلاج · ${finance.completed} من ${finance.count} بنود مكتملة`)}</Typography>
              <LinearProgress variant="determinate" value={progress} aria-label={t('Treatment plan progress', 'تقدم خطة العلاج')} sx={{ my: 1 }} />
              <Typography variant="body2" color="text.secondary">{t(`Total ${amount(finance.total)} · Paid ${amount(finance.paid)} · Remaining ${amount(finance.remaining)}`, `الإجمالي ${amount(finance.total)} · المدفوع ${amount(finance.paid)} · الباقي ${amount(finance.remaining)}`)}</Typography>
            </Button>
            {imaging.map((row) => (
              <Button key={row.id} component={Link} href={chart({ tab: 'imaging', ...(row.tooth ? { tooth: row.tooth } : {}) })} sx={{ alignSelf: 'start' }}>
                {DENTAL_MODULES.imaging.title_of(row)} {row.date}
              </Button>
            ))}
          </>
        )}
      </Stack>
    </Paper>
  );
}
