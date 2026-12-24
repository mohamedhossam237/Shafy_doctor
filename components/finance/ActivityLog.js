import * as React from 'react';
import Link from 'next/link';
import { Button, FormControl, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import SectionCard, { EmptyState } from '@/components/ui/SectionCard';
import FinanceTable from '@/components/finance/FinanceTable';
import { FINANCE_ENTRY_TYPES, financeDay, financeMoney } from '@/mobile_app/src/lib/financeReport';
import { filterEntries } from '@/lib/finance/insights';
import { paymentReviewDetail } from '@/lib/finance/export';

const pageSize = 20;

function visitLink(entry, arabic) {
  const lang = arabic ? 'ar' : 'en';
  if (entry.kind === 'expense') return null;
  const appointmentId = entry.type ? entry.appointmentId : entry.id;
  if (appointmentId) return { pathname: '/appointments/' + encodeURIComponent(appointmentId), query: { lang } };
  if (entry.patientId) return { pathname: '/dental/chart', query: { patientId: entry.patientId, lang } };
  return null;
}

export default function ActivityLog({ report, kind, onKind, hasDental, expensesAvailable, clinicLabels, copy, arabic }) {
  const [search, setSearch] = React.useState('');
  const [limit, setLimit] = React.useState(pageSize);
  const t = (ar, en) => (arabic ? ar : en);
  const number = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG');
  const kinds = Object.entries(FINANCE_ENTRY_TYPES)
    .filter(([key]) => (expensesAvailable || key !== 'expense') && (hasDental || key !== 'dental'));
  const active = kinds.some(([key]) => key === kind) ? kind : 'all';
  const entries = filterEntries(report.entries, { kind: active, search });
  // Adding collections to expenses, or plan estimates to payments, means nothing.
  const total = active === 'all' || active === 'dental' ? null : entries.reduce((sum, entry) => sum + (entry.value ?? 0), 0);

  return (
    <SectionCard sx={{ borderRadius: '20px' }} title={t('سجل الحركات', 'Activity log')}
      subtitle={t(`${number.format(entries.length)} حركة`, `${number.format(entries.length)} entries`) + (total === null ? '' : ' · ' + t('الإجمالي', 'Total') + ' ' + financeMoney(total, arabic))}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <TextField size="small" type="search" placeholder={t('ابحث باسم المريض أو الخدمة', 'Search patient or service')}
          slotProps={{ htmlInput: { 'aria-label': t('ابحث باسم المريض أو الخدمة', 'Search patient or service') } }} value={search}
          onChange={(event) => { setSearch(event.target.value); setLimit(pageSize); }} sx={{ flex: 1 }} />
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <Select inputProps={{ 'aria-label': t('نوع الحركة', 'Type') }} value={active}
            onChange={(event) => { onKind(event.target.value); setLimit(pageSize); }}>
            <MenuItem value="all">{copy.all}</MenuItem>
            {kinds.map(([key, labels]) => <MenuItem key={key} value={key}>{labels[arabic ? 0 : 1]}</MenuItem>)}
          </Select>
        </FormControl>
      </Stack>
      {entries.length ? (
        <FinanceTable label={copy.ledger} minWidth={560}
          columns={[t('التفاصيل', 'Details'), t('العملية', 'Activity'), t('المبلغ', 'Amount'), t('التاريخ', 'Date'), copy.clinic]}
          rows={entries.slice(0, limit).map((entry) => {
            const href = visitLink(entry, arabic);
            const description = [entry.name, entry.service, entry.note].filter(Boolean).join(' · ');
            const review = paymentReviewDetail(entry, copy);
            return { key: entry.kind + ':' + entry.id, cells: [
              href ? <Button component={Link} href={href} size="small" sx={{ textAlign: 'start', p: 0, minWidth: 0 }}>{description}</Button> : description,
              <React.Fragment key="kind">{FINANCE_ENTRY_TYPES[entry.kind][arabic ? 0 : 1]}
                {review && <Typography variant="caption" display="block" color="text.secondary">{review}</Typography>}</React.Fragment>,
              <strong key="amount">{financeMoney(entry.value, arabic)}</strong>,
              !entry.date || (entry.kind === 'paymentReview' && !entry.paidAt) ? '—' : financeDay(entry.date, arabic),
              clinicLabels.get(entry.clinic),
            ] };
          })} />
      ) : <EmptyState title={search ? t('مفيش نتائج للبحث ده', 'Nothing matches this search') : copy.noEntries} />}
      {entries.length > limit && <Button onClick={() => setLimit(limit + pageSize)}>{copy.more}</Button>}
    </SectionCard>
  );
}
