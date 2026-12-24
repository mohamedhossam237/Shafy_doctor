import * as React from 'react';
import Link from 'next/link';
import { Box, Button, Stack, Typography } from '@mui/material';
import SectionCard, { EmptyState } from '@/components/ui/SectionCard';
import { financeAgingRows, financeDay, financeMoney } from '@/mobile_app/src/lib/financeReport';

const pageSize = 20;

/** Everyone who still owes money, oldest visit first, whatever period is selected. */
export default function OpenBalances({ open, clinicLabels, windowStart, arabic }) {
  const [limit, setLimit] = React.useState(pageSize);
  const t = (ar, en) => (arabic ? ar : en);
  const money = (amount) => financeMoney(amount, arabic);
  const number = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG');
  const since = windowStart ? t(`من ${financeDay(windowStart, arabic, true)} حتى اليوم`, `${financeDay(windowStart, arabic, true)} to date`)
    : t('كل الزيارات حتى اليوم', 'All visits to date');

  if (!open.rows.length) {
    return <SectionCard sx={{ borderRadius: '20px' }}><EmptyState title={t('مفيش مبالغ متبقية', 'No open balances')}
      description={t('كل الزيارات المسجّل لها حالة دفع مدفوعة بالكامل.', 'Every visit with a recorded payment status is paid in full.')} /></SectionCard>;
  }
  return (
    <SectionCard sx={{ borderRadius: '20px' }}
      title={t('المتبقي عند المرضى', 'Owed by patients') + ': ' + money(open.total)}
      subtitle={since + t(' · الأقدم أولًا · مش مرتبط بالفترة المختارة', ' · oldest first · not limited to the selected period')}
    >
      <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' } }}>
        {financeAgingRows(open, arabic).map(([label, amount]) => (
          <Box key={label}>
            <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
            <Typography component="dd" fontWeight={800} sx={{ m: 0 }}>{money(amount)}</Typography>
          </Box>
        ))}
      </Box>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {open.rows.slice(0, limit).map((row) => (
          <Box component="li" key={row.key} sx={{ borderTop: '1px solid', borderColor: 'divider', py: 1.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={2}>
              <Typography fontWeight={800} sx={{ overflowWrap: 'anywhere' }}>{row.name || t('مريض بدون اسم', 'Unnamed patient')}</Typography>
              <Typography fontWeight={900} sx={{ whiteSpace: 'nowrap' }}>{money(row.total)}</Typography>
            </Stack>
            <Typography variant="caption" color={row.age > 30 ? 'warning.dark' : 'text.secondary'} fontWeight={row.age > 30 ? 700 : 400}>
              {row.age === 0 ? t('زيارة اليوم', "Today's visit") : t(`أقدم زيارة من ${number.format(row.age)} يوم`, `Oldest visit ${number.format(row.age)} days ago`)}
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} mt={0.75}>
              {row.visits.map((visit) => (
                <Button key={visit.id} component={Link} size="small" variant="outlined"
                  href={{ pathname: '/appointments/' + encodeURIComponent(visit.id), query: { lang: arabic ? 'ar' : 'en' } }}>
                  {[financeDay(visit.date, arabic, true), visit.service, clinicLabels.size > 1 && clinicLabels.get(visit.clinic),
                    row.visits.length > 1 && money(visit.value)].filter(Boolean).join(' · ')}
                </Button>
              ))}
            </Stack>
          </Box>
        ))}
      </Box>
      {open.rows.length > limit && <Button onClick={() => setLimit(limit + pageSize)}>{t('عرض المزيد', 'Show more')}</Button>}
    </SectionCard>
  );
}
