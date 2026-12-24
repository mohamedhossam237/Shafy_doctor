import * as React from 'react';
import dynamic from 'next/dynamic';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import SectionCard, { EmptyState } from '@/components/ui/SectionCard';
import FinanceTable from '@/components/finance/FinanceTable';
import { financeDay, financeMoney } from '@/mobile_app/src/lib/financeReport';
import { averageVisit, change, collectionRate } from '@/lib/finance/insights';

// Charts are the heaviest dependency on this page; load them on demand.
const FinanceTrendChart = dynamic(() => import('@/components/finance/FinanceTrendChart'), {
  ssr: false,
  loading: () => <Box sx={{ height: { xs: 235, sm: 280 } }} />,
});

// Checked together for color-blind separation and contrast on white.
const collectionColor = '#2563eb';
const expenseColor = '#e0703c';
const shortList = 6;
const card = { borderRadius: '20px' };

function Change({ current, previous, moreIsGood = true, arabic }) {
  const t = (ar, en) => (arabic ? ar : en);
  const { difference, percent } = change(current, previous);
  if (!difference) return <Typography variant="caption" color="text.secondary">{t('زي الفترة السابقة', 'Same as the previous period')}</Typography>;
  const up = difference > 0;
  const Icon = up ? ArrowUpwardRounded : ArrowDownwardRounded;
  const size = !percent ? financeMoney(Math.abs(difference), arabic)
    : new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG').format(Math.abs(percent)) + (arabic ? '٪' : '%');
  return (
    <Stack component="span" direction="row" alignItems="center" gap={0.5} flexWrap="wrap">
      <Stack component="span" direction="row" alignItems="center" sx={{ color: up === moreIsGood ? 'success.dark' : 'error.dark', fontWeight: 800, fontSize: '0.82rem' }}>
        <Icon sx={{ fontSize: 16 }} titleAccess={up ? t('زيادة', 'Up') : t('انخفاض', 'Down')} />{size}
      </Stack>
      <Typography component="span" variant="caption" color="text.secondary">{t('كان', 'was')} {financeMoney(previous, arabic)}</Typography>
    </Stack>
  );
}

function Bars({ rows, color, arabic }) {
  const [all, setAll] = React.useState(false);
  const maximum = rows.reduce((max, row) => Math.max(max, row.value), 1);
  return (
    <Stack spacing={1.75}>
      {(all ? rows : rows.slice(0, shortList)).map((row) => (
        <Box key={row.label}>
          <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1.5}>
            <Typography variant="body2" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{row.label}</Typography>
            <Typography variant="body2" fontWeight={800} sx={{ whiteSpace: 'nowrap' }}>{financeMoney(row.value, arabic)}</Typography>
          </Stack>
          <Box sx={{ bgcolor: 'action.hover', borderRadius: 1, my: 0.5, height: 8, overflow: 'hidden' }}>
            <Box sx={{ width: (row.value / maximum * 100) + '%', bgcolor: color, height: '100%', borderRadius: 1 }} />
          </Box>
          {row.detail && <Typography variant="caption" color="text.secondary">{row.detail}</Typography>}
        </Box>
      ))}
      {rows.length > shortList && (
        <Button size="small" onClick={() => setAll(!all)} sx={{ alignSelf: 'flex-start' }}>
          {all ? (arabic ? 'عرض أقل' : 'Show less') : (arabic ? 'عرض الكل' : 'Show all')}
        </Button>
      )}
    </Stack>
  );
}

export default function FinanceSummary({
  report, prior, open, sentence, clinicRows, expensesAvailable, dentalPayments, copy, arabic, onOpenBalances, onReview, onAddExpense,
}) {
  const [asTable, setAsTable] = React.useState(false);
  const t = (ar, en) => (arabic ? ar : en);
  const money = (amount) => financeMoney(amount, arabic);
  const number = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG');
  const percent = (value) => number.format(value) + (arabic ? '٪' : '%');
  const rate = collectionRate(report);
  const collected = t('التحصيل', 'Collections');
  const spent = t('المصروفات', 'Expenses');
  const lost = report.cancelledFees + report.noShowFees;

  const tiles = [
    [t('نسبة التحصيل', 'Collection rate'), rate === null ? '—' : percent(rate), t('من زيارات الفترة المعروف دفعها', 'Of visits in the period with a known payment')],
    [t('متوسط قيمة الزيارة', 'Average visit value'), money(averageVisit(report)), t(`${number.format(report.attended)} زيارة حضرها المريض`, `${number.format(report.attended)} attended visits`)],
    [t('المتبقي عند المرضى', 'Owed by patients'), money(open.total), t('كل الزيارات حتى اليوم', 'All visits to date')],
    [t('قيمة الغياب والإلغاء', 'No-shows and cancellations'), money(lost),
      t(`${number.format(report.noShow)} غياب · ${number.format(report.cancelled)} إلغاء`, `${number.format(report.noShow)} no-shows · ${number.format(report.cancelled)} cancelled`)],
  ];
  const tasks = [
    open.visits > 0 && { key: 'open', label: t('زيارات عليها مبلغ متبقي', 'Visits with a balance'), count: open.visits, amount: open.total, action: onOpenBalances },
    report.untrackedCount > 0 && { key: 'untracked', label: t('زيارات من غير حالة دفع', 'Visits with no payment status'), count: report.untrackedCount, amount: report.untrackedAmount, action: () => onReview('untracked') },
    report.paymentReviewCount > 0 && { key: 'review', label: t('دفعات ناقصها المبلغ أو التاريخ، ومش محسوبة في التحصيل', 'Payments missing an amount or date, not counted in collections'), count: report.paymentReviewCount, action: () => onReview('paymentReview') },
    report.unpricedCount > 0 && { key: 'unpriced', label: t('مواعيد من غير سعر', 'Appointments with no price'), count: report.unpricedCount },
  ].filter(Boolean);
  const trend = report.trend.map((row) => ({ ...row, label: financeDay(row.date, arabic) }));

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 3.5 }, borderRadius: '20px' }}>
        <Box sx={{ display: 'grid', gap: { xs: 2.5, md: 4 }, gridTemplateColumns: { xs: '1fr', md: '1.2fr 1fr' }, alignItems: 'center' }}>
          <Box>
            <Typography fontWeight={700} color="text.secondary">{t('الصافي بعد المصروفات', 'Net after expenses')}</Typography>
            <Typography sx={{ fontSize: { xs: '2.1rem', sm: '2.9rem' }, fontWeight: 900, lineHeight: 1.3, color: expensesAvailable && report.net < 0 ? 'error.dark' : 'text.primary' }}>
              {expensesAvailable ? <bdi>{money(report.net)}</bdi> : t('غير متاح', 'Unavailable')}
            </Typography>
            {expensesAvailable && <Change current={report.net} previous={prior.net} arabic={arabic} />}
            <Typography sx={{ mt: 1.5, maxWidth: 520 }}>{sentence}</Typography>
          </Box>
          <Stack divider={<Box sx={{ borderTop: '1px solid', borderColor: 'divider' }} />} spacing={1.75}>
            {[[collected, 'collected', true, collectionColor, true], [spent, 'spent', expensesAvailable, expenseColor, false]].map(([label, key, show, color, good]) => (
              <Stack key={key} direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                <Stack direction="row" alignItems="center" gap={1}>
                  <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
                  <Typography fontWeight={700}>{label}</Typography>
                </Stack>
                <Box sx={{ textAlign: 'end' }}>
                  <Typography fontWeight={900} sx={{ fontSize: '1.3rem' }}>{money(show ? report[key] : null)}</Typography>
                  {show && <Change current={report[key]} previous={prior[key]} moreIsGood={good} arabic={arabic} />}
                </Box>
              </Stack>
            ))}
          </Stack>
        </Box>
        {dentalPayments > 0 && (
          <Alert severity="info" sx={{ mt: 2.5, borderRadius: '12px', '& .MuiAlert-icon': { marginInlineStart: 0, marginInlineEnd: '10px' } }}>
            {t(`فيه ${money(dentalPayments)} دفعات خطط علاج أسنان مش مضافة للصافي، لأنها ممكن تكون متسجلة في المواعيد كمان.`,
              `${money(dentalPayments)} in dental plan payments is not in net, because it may also be recorded on appointments.`)}
          </Alert>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: '20px', overflow: 'hidden' }}>
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: '1px', bgcolor: 'divider', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
          {tiles.map(([label, value, detail]) => (
            <Box key={label} sx={{ bgcolor: 'background.paper', p: { xs: 2, sm: 2.5 } }}>
              <Typography component="dt" variant="body2" fontWeight={700} color="text.secondary">{label}</Typography>
              <Typography component="dd" fontWeight={900} sx={{ m: 0, fontSize: { xs: '1.15rem', sm: '1.45rem' }, overflowWrap: 'anywhere' }}>{value}</Typography>
              <Typography component="dd" variant="caption" color="text.secondary" sx={{ m: 0, display: 'block' }}>{detail}</Typography>
            </Box>
          ))}
        </Box>
      </Paper>

      <SectionCard sx={card} title={t('محتاج منك', 'Needs your attention')}>
        {tasks.length ? (
          <Stack divider={<Box sx={{ borderTop: '1px solid', borderColor: 'divider' }} />} spacing={1.25}>
            {tasks.map((task) => (
              <Stack key={task.key} direction="row" alignItems="center" gap={1.5} sx={{ minHeight: 40 }}>
                <Typography fontWeight={900} sx={{ minWidth: 34, fontSize: '1.2rem' }}>{number.format(task.count)}</Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={700}>{task.label}</Typography>
                  {task.amount > 0 && <Typography variant="caption" color="text.secondary">{money(task.amount)}</Typography>}
                </Box>
                {task.action && <Button size="small" variant="outlined" onClick={task.action} aria-label={t('عرض', 'View') + ' ' + task.label}>{t('عرض', 'View')}</Button>}
              </Stack>
            ))}
          </Stack>
        ) : (
          <Stack direction="row" alignItems="center" gap={1}>
            <CheckCircleRounded color="success" />
            <Typography variant="body2">{t('مفيش مبالغ متبقية ولا بيانات ناقصة.', 'No open balances and no missing payment details.')}</Typography>
          </Stack>
        )}
      </SectionCard>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: expensesAvailable ? 'minmax(0, 1.7fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' } }}>
        <SectionCard sx={card}
          title={expensesAvailable ? t('حركة التحصيل والمصروفات', 'Collections and expenses over time') : t('حركة التحصيل', 'Collections over time')}
          subtitle={t('التحصيل حسب تاريخ الدفع', 'Collections by payment date')}
          actions={<Button size="small" onClick={() => setAsTable(!asTable)}>{asTable ? t('عرض الرسم', 'Show chart') : t('عرض كجدول', 'Show table')}</Button>}
        >
          {asTable ? (
            <FinanceTable label={copy.trend} minWidth={320} columns={[t('التاريخ', 'Date'), collected, ...(expensesAvailable ? [spent] : [])]}
              rows={trend.map((row) => ({ key: row.date, cells: [
                row.endDate === row.date ? row.label : row.label + ' – ' + financeDay(row.endDate, arabic),
                money(row.collected), ...(expensesAvailable ? [money(row.spent)] : [])] }))} />
          ) : (
            <FinanceTrendChart data={trend} arabic={arabic} collectedLabel={collected} spentLabel={spent}
              expensesAvailable={expensesAvailable} collectionColor={collectionColor} expenseColor={expenseColor} />
          )}
        </SectionCard>
        {expensesAvailable && (
          <SectionCard sx={card} title={t('المصروفات راحت فين', 'Where expenses went')}
            actions={<Button size="small" onClick={onAddExpense}>{t('إضافة مصروف', 'Add expense')}</Button>}>
            {report.expenseCategories.length ? (
              <Bars color={expenseColor} arabic={arabic} rows={report.expenseCategories.map(([label, value]) => ({
                label, value, detail: report.spent > 0 ? t(`${percent(Math.round(value / report.spent * 100))} من المصروفات`, `${percent(Math.round(value / report.spent * 100))} of expenses`) : '',
              }))} />
            ) : <EmptyState title={t('مفيش مصروفات في الفترة دي', 'No expenses in this period')}
              description={t('سجّلها من هنا، أو المساعد يسجّلها من تطبيقه.', 'Record them here, or the assistant can in their app.')} />}
          </SectionCard>
        )}
      </Box>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: clinicRows.length > 1 ? 'minmax(0, 1fr) minmax(0, 1.4fr)' : 'minmax(0, 1fr)' } }}>
        <SectionCard sx={card} title={t('أعلى الخدمات تحصيلًا', 'Top services by collections')}>
          {report.services.length ? (
            <Bars color={collectionColor} arabic={arabic} rows={report.services.map((row) => ({
              label: row.label, value: row.collected,
              detail: t(`${number.format(row.visits)} موعد بقيمة ${money(row.booked)}`, `${number.format(row.visits)} appointments worth ${money(row.booked)}`),
            }))} />
          ) : <EmptyState title={t('مفيش مواعيد في الفترة دي', 'No appointments in this period')} />}
        </SectionCard>
        {clinicRows.length > 1 && (
          <SectionCard sx={card} title={copy.branches}>
            <FinanceTable label={copy.branches} columns={[copy.clinic, collected, spent, t('الصافي', 'Net'), t('المتبقي حتى اليوم', 'Owed to date')]}
              rows={clinicRows.map((row) => ({ key: row.id, cells: [row.label, money(row.collected), money(expensesAvailable ? row.spent : null),
                <bdi key="net">{money(expensesAvailable ? row.collected - row.spent : null)}</bdi>, money(row.open)] }))} />
          </SectionCard>
        )}
      </Box>

      {report.dental.length > 0 && (
        <SectionCard sx={card} title={copy.dental} subtitle={copy.dentalNote}>
          <FinanceTable label={copy.dental} minWidth={280} columns={[t('البند', 'Item'), t('المبلغ', 'Amount')]}
            rows={report.dental.map(([label, amount]) => ({ key: label, cells: [label, money(amount)] }))} />
        </SectionCard>
      )}
    </Stack>
  );
}
