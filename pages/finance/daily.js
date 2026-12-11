import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, CircularProgress, Container, FormControl, InputLabel, MenuItem,
  Paper, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import * as firestore from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';
import { db } from '@/lib/firebase';
import {
  buildFinanceReport, clinicOptions, financeAgingRows, financeCopy, financeCustomRange,
  financeDay, financeMoney, financeOperations,
  FINANCE_ENTRY_TYPES, FINANCE_PERIODS, FINANCE_SECTIONS, loadFinanceData,
} from '@/mobile_app/src/lib/financeReport';

// Charts are the heaviest dependency on this page; load them on demand.
const FinanceTrendChart = dynamic(() => import('@/components/finance/FinanceTrendChart'), {
  ssr: false,
  loading: () => <Box sx={{ height: { xs: 235, sm: 300 }, mt: 2 }} />,
});

const collectionColor = '#0f9c87';
const expenseColor = '#e18361';
const panel = { p: { xs: 2, sm: 3 }, borderRadius: 4 };
const pageSize = 20;

function downloadReport(report, clinics, clinic, expensesAvailable, copy, arabic) {
  const index = arabic ? 0 : 1;
  const value = (amount) => amount == null ? '' : amount / 100;
  const clinicLabels = new Map(clinics.map(({ id, label }) => [id, label]));
  const rows = [
    [copy.period, report.startDate, report.endDate],
    [copy.clinic, clinicLabels.get(clinic) ?? copy.allClinics],
    [arabic ? 'العملة' : 'Currency', 'EGP'],
    [copy.collected, value(report.collected)],
    [copy.spent, expensesAvailable ? value(report.spent) : ''],
    [copy.net, expensesAvailable ? value(report.net) : ''],
    [copy.outstanding, value(report.outstanding)],
    [copy.visits, report.visits],
    [copy.attended, report.attended],
    [copy.booked, value(report.booked)],
    [copy.extraFees, value(report.extraFees)],
    [copy.cancelledFees, value(report.cancelledFees), report.cancelled],
    [copy.noShowFees, value(report.noShowFees), report.noShow],
    [copy.untracked, value(report.untrackedAmount), report.untrackedCount],
    [copy.paymentReview, report.paymentReviewCount],
    [copy.unpriced, report.unpricedCount],
    [],
    [copy.aging],
    ...financeAgingRows(report, arabic).map(([label, amount]) => [label, value(amount)]),
    [],
    [copy.services, copy.visits, copy.booked, copy.collected],
    ...report.services.map((row) => [row.label, row.visits, value(row.booked), value(row.collected)]),
    ...(expensesAvailable ? [[], [copy.categories],
      ...report.expenseCategories.map(([label, amount]) => [label, value(amount)])] : []),
    [],
    [copy.branches, copy.collected, copy.spent, copy.net, copy.outstanding],
    ...report.clinics.map((row) => [clinicLabels.get(row.id) ?? row.id, value(row.collected),
      expensesAvailable ? value(row.spent) : '', expensesAvailable ? value(row.collected - row.spent) : '', value(row.outstanding)]),
    ...(report.dental.length ? [[], [copy.dental], [copy.dentalNote],
      ...report.dental.map(([label, amount]) => [label, value(amount)])] : []),
    [],
    [arabic ? 'التاريخ' : 'Date', arabic ? 'العملية' : 'Activity', copy.clinic,
      arabic ? 'الخدمة أو الفئة' : 'Service or category', arabic ? 'المبلغ' : 'Amount',
      arabic ? 'المرجع' : 'Reference', arabic ? 'ملاحظة' : 'Note'],
    ...report.entries.map((row) => [
      row.kind === 'paymentReview' ? row.paidAt : row.date, FINANCE_ENTRY_TYPES[row.kind][index],
      clinicLabels.get(row.clinic) ?? row.clinic,
      row.service, value(row.value), row.id, paymentReviewDetail(row, copy),
    ]),
  ];
  const csvCell = (value) => {
    if (typeof value === 'number') return String(value);
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'shafy-finance-' + report.startDate + '-' + report.endDate + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Breakdown({ title, rows, arabic, color, note }) {
  if (!rows.length) return null;
  const maximum = rows.reduce((max, [, amount]) => Math.max(max, amount), 1);
  return (
    <Paper variant="outlined" sx={panel}>
      <Typography component="h2" variant="h6" fontWeight={800} mb={2}>{title}</Typography>
      {note && <Typography variant="body2" color="text.secondary" mb={1.5}>{note}</Typography>}
      <Stack spacing={1.5}>
        {rows.map(([label, amount]) => (
          <Box key={label}>
            <Stack direction="row" justifyContent="space-between" alignItems="baseline" gap={1}>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{label}</Typography>
              <Typography variant="body2" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>{financeMoney(amount, arabic)}</Typography>
            </Stack>
            <Box sx={{ bgcolor: 'action.hover', borderRadius: 2, mt: 0.6, height: 5 }}>
              <Box sx={{ width: (amount / maximum * 100) + '%', bgcolor: color, height: '100%', borderRadius: 2 }} />
            </Box>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

function ReportTable({ title, columns, rows }) {
  if (!rows.length) return null;
  return (
    <Paper variant="outlined" sx={panel}>
      <Typography component="h2" variant="h6" fontWeight={800} mb={2}>{title}</Typography>
      <TableContainer>
        <Table size="small" aria-label={title} sx={{ minWidth: 510 }}>
          <TableHead><TableRow>
            {columns.map((label) => <TableCell key={label} sx={{ textAlign: 'start', fontWeight: 800 }}>{label}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>
            {rows.map(([name, ...values], index) => (
              <TableRow key={name + ':' + index}>
                <TableCell component="th" scope="row" sx={{ textAlign: 'start', fontWeight: 700 }}>{name}</TableCell>
                {values.map((value, index) => <TableCell key={columns[index + 1]} sx={{ textAlign: 'start', whiteSpace: 'nowrap' }}>{value}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

function visitLink(entry, arabic) {
  const lang = arabic ? 'ar' : 'en';
  if (entry.kind === 'expense') return null;
  const appointmentId = entry.type ? entry.appointmentId : entry.id;
  if (appointmentId) return { pathname: '/appointments/' + encodeURIComponent(appointmentId), query: { lang } };
  if (entry.patientId) return { pathname: '/dental/chart', query: { patientId: entry.patientId, lang } };
  return null;
}

function paymentReviewDetail(entry, copy) {
  if (entry.kind !== 'paymentReview') return '';
  return [entry.paidAt ? '' : copy.missingPaymentDate, entry.received === null ? copy.missingPaymentAmount : '']
    .filter(Boolean).join(' · ');
}

export default function DailyFinancePage() {
  const { query } = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  const arabic = query.lang ? String(query.lang).toLowerCase().startsWith('ar')
    : query.ar ? ['1', 'true'].includes(String(query.ar).toLowerCase()) : true;
  const copy = financeCopy(arabic);
  const language = arabic ? 0 : 1;
  const defaultDays = query.period === 'today' ? 1 : 30;
  const [period, setPeriod] = React.useState(null);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [from, setFrom] = React.useState('');
  const [through, setThrough] = React.useState('');
  const [invalidDates, setInvalidDates] = React.useState(false);
  const [section, setSection] = React.useState('overview');
  const [clinic, setClinic] = React.useState(null);
  const [kind, setKind] = React.useState('all');
  const [limit, setLimit] = React.useState(pageSize);
  const [reload, setReload] = React.useState(0);
  // Rolling data window: two years covers the 365-day view + its previous
  // period. A custom range older than the window switches to full history.
  const [windowDays, setWindowDays] = React.useState(730);
  const [state, setState] = React.useState(null);

  React.useEffect(() => {
    if (!uid) return;
    let active = true;
    loadFinanceData(db, uid, firestore, {
      serverFirst: reload > 0,
      lookbackDays: windowDays,
    }).then(
      (result) => { if (active) setState({ uid, reload, windowDays, ...result }); },
      () => { if (active) setState({ uid, reload, windowDays, error: true }); },
    );
    return () => { active = false; };
  }, [uid, reload, windowDays]);

  const current = state?.uid === uid && state?.reload === reload && state?.windowDays === windowDays ? state : null;
  const expensesAvailable = current?.expensesAvailable;
  const clinics = React.useMemo(() => current?.data ? clinicOptions(current.data, arabic) : [], [current, arabic]);
  const clinicLabels = React.useMemo(() => new Map(clinics.map(({ id, label }) => [id, label])), [clinics]);
  const selectedClinic = clinics.some((option) => option.id === clinic) ? clinic : null;
  const report = React.useMemo(() => current?.data
    ? buildFinanceReport(current.data, { days: defaultDays, ...period, clinic: selectedClinic, arabic })
    : null, [current, defaultDays, period, selectedClinic, arabic]);
  const hasDental = Boolean(report?.dental.length);
  const visibleSection = section === 'dental' && !hasDental ? 'overview' : section;
  const supportsFilter = (key) => (expensesAvailable || key !== 'expense') && (hasDental || key !== 'dental');
  const activeKind = supportsFilter(kind) ? kind : 'all';
  const entries = report?.entries.filter((entry) => activeKind === 'all' || entry.kind === activeKind) ?? [];
  const chartData = report?.trend.map((row) => ({ ...row, label: financeDay(row.date, arabic) }));
  const compact = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG', { notation: 'compact' });
  const money = (amount) => financeMoney(amount, arabic);
  const refresh = () => setReload((version) => version + 1);
  const changePeriod = (_, value) => {
    if (value === 'custom') {
      setFrom(report.startDate);
      setThrough(report.endDate);
      setInvalidDates(false);
      setCustomOpen(true);
    } else if (value) {
      setCustomOpen(false);
      setPeriod({ days: value });
      setLimit(pageSize);
      // Presets never need more than two years (period + previous period).
      setWindowDays(730);
    }
  };
  const applyDates = (event) => {
    event.preventDefault();
    const range = financeCustomRange(from, through);
    setInvalidDates(!range);
    if (!range) return;
    // The report also compares with the preceding period, so the needed
    // history is roughly twice the selected span.
    const earliest = new Date(`${range.through}T00:00:00Z`).getTime() - range.days * 2 * 86400000;
    const neededDays = Math.ceil((Date.now() - earliest) / 86400000) + 2;
    setWindowDays(neededDays > 730 ? 0 : 730);
    setPeriod(range);
    setLimit(pageSize);
  };

  return (
    <AppLayout>
      <Box dir={arabic ? 'rtl' : 'ltr'} sx={{ bgcolor: 'background.default', minHeight: '100vh', py: { xs: 2, md: 4 } }}>
        <Container maxWidth="lg">
          <Stack spacing={2.5}>
            <Box sx={{ bgcolor: '#12273f', color: '#fff', p: { xs: 2.5, sm: 4 }, borderRadius: 4 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between" gap={2}>
                <Box>
                  <Typography component="h1" variant="h4" fontWeight={900}>{copy.title}</Typography>
                  <Typography sx={{ color: '#cbd9e8', mt: 0.75 }}>{copy.subtitle}</Typography>
                  {current?.windowStart && (
                    <Typography variant="caption" sx={{ color: '#9fb8d0', display: 'block', mt: 0.5 }}>
                      {arabic
                        ? `يتم تحميل سجلات آخر سنتين (منذ ${current.windowStart}) — اختر فترة مخصّصة أقدم لتحميل ما قبل ذلك.`
                        : `Showing the last two years (since ${current.windowStart}). Pick an older custom range to load earlier records.`}
                    </Typography>
                  )}
                </Box>
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button variant="outlined" onClick={refresh} disabled={!current} sx={{
                    color: 'white', borderColor: '#8babc7', gap: 0.75, '&.Mui-disabled': { color: '#9eb3c8', borderColor: '#607c96' },
                  }}>
                    <RefreshRounded fontSize="small" />{copy.refresh}
                  </Button>
                  {report?.hasRecords && (
                    <Button variant="contained" onClick={() => downloadReport(report, clinics, selectedClinic, expensesAvailable, copy, arabic)}
                      sx={{ bgcolor: '#dcf8f2', color: '#123c37', gap: 0.75, '&:hover': { bgcolor: '#b9ede1' } }}>
                      <DownloadRounded fontSize="small" />{arabic ? 'تنزيل CSV' : 'Download CSV'}
                    </Button>
                  )}
                </Stack>
              </Stack>
            </Box>

            {!current && <Stack alignItems="center" py={8}><CircularProgress aria-label={copy.title} /></Stack>}
            {current?.error && <Alert severity="error" action={<Button color="inherit" onClick={refresh}>{copy.retry}</Button>}>{copy.loadError}</Alert>}

            {report && <>
              <Paper variant="outlined" sx={panel}>
                <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }} gap={2}>
                  <Box>
                    <ToggleButtonGroup size="small" exclusive value={customOpen ? 'custom' : period?.days ?? defaultDays} aria-label={copy.period}
                      onChange={changePeriod}
                      sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, '& .MuiToggleButtonGroup-grouped': { border: '1px solid', borderColor: 'divider', borderRadius: 2, margin: 0 } }}>
                      {FINANCE_PERIODS.map(([value, ar, en]) => <ToggleButton key={value} value={value}>{arabic ? ar : en}</ToggleButton>)}
                      <ToggleButton value="custom">{copy.custom}</ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="body2" color="text.secondary" mt={1}>
                      {report.startDate === report.endDate ? financeDay(report.endDate, arabic, true)
                        : financeDay(report.startDate, arabic, true) + ' – ' + financeDay(report.endDate, arabic, true)}
                    </Typography>
                  </Box>
                  {clinics.length > 0 && (
                    <FormControl size="small" sx={{ minWidth: 210 }}>
                      <InputLabel id="finance-clinic">{copy.clinic}</InputLabel>
                      <Select labelId="finance-clinic" label={copy.clinic}
                        value={selectedClinic === null ? 'all' : 'clinic:' + selectedClinic}
                        onChange={(event) => { setClinic(event.target.value === 'all' ? null : event.target.value.slice(7)); setLimit(pageSize); }}>
                        <MenuItem value="all">{copy.allClinics}</MenuItem>
                        {clinics.map(({ id, label }) => <MenuItem key={id} value={'clinic:' + id}>{label}</MenuItem>)}
                      </Select>
                    </FormControl>
                  )}
                </Stack>
                {customOpen && (
                  <Box component="form" onSubmit={applyDates} sx={{ mt: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
                      <TextField type="date" size="small" label={copy.from} value={from} onChange={(event) => setFrom(event.target.value)}
                        error={invalidDates} slotProps={{ inputLabel: { shrink: true } }} />
                      <TextField type="date" size="small" label={copy.through} value={through} onChange={(event) => setThrough(event.target.value)}
                        error={invalidDates} slotProps={{ inputLabel: { shrink: true } }} />
                      <Button type="submit" variant="outlined">{copy.apply}</Button>
                    </Stack>
                    {invalidDates && <Typography role="alert" variant="body2" color="error" mt={1}>{copy.invalidDates}</Typography>}
                  </Box>
                )}
              </Paper>

              {!expensesAvailable && <Alert severity="warning">{copy.unavailable}</Alert>}
              {current.dentalUnavailable && <Alert severity="warning">{copy.dentalUnavailable}</Alert>}
              {report.paymentReviewCount > 0 && <Alert severity="info">{copy.paymentReviewNote}</Alert>}
              {!report.hasRecords && <Alert severity="info">{copy.empty}</Alert>}
              <ToggleButtonGroup value={visibleSection} exclusive size="small" aria-label={copy.title}
                onChange={(_, value) => { if (value) setSection(value); }}
                sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, '& .MuiToggleButtonGroup-grouped': { border: '1px solid', borderColor: 'divider', borderRadius: 2, margin: 0 } }}>
                {FINANCE_SECTIONS.filter((key) => hasDental || key !== 'dental').map((key) => (
                  <ToggleButton key={key} value={key}>{copy[key]}</ToggleButton>
                ))}
              </ToggleButtonGroup>
              {visibleSection === 'overview' && <>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' } }}>
                {[
                  [copy.collected, report.collected, copy.previous + ' · ' + financeMoney(report.priorCollected, arabic)],
                  [copy.spent, expensesAvailable ? report.spent : null],
                  [copy.net, expensesAvailable ? report.net : null],
                  [copy.outstanding, report.outstanding],
                ].map(([label, amount, detail], index) => (
                  <Paper variant="outlined" key={label} sx={{ ...panel, minWidth: 0, ...(index === 0 && { bgcolor: '#126458', color: '#fff' }) }}>
                    <Typography variant="body2" fontWeight={700}>{label}</Typography>
                    <Typography fontWeight={900} sx={{ fontSize: { xs: '1.1rem', sm: '1.55rem' }, overflowWrap: 'anywhere', my: 0.5 }}>{financeMoney(amount, arabic)}</Typography>
                    {detail && <Typography variant="caption" sx={{ color: '#e0f8f4' }}>{detail}</Typography>}
                  </Paper>
                ))}
              </Box>

              <Paper variant="outlined" sx={panel}>
                <Typography component="h2" variant="h6" fontWeight={800}>{copy.trend}</Typography>
                <Typography variant="body2" color="text.secondary" mt={0.5}>{copy.coverage}</Typography>
                {report.hasRecords && (
                  <FinanceTrendChart
                    data={chartData}
                    arabic={arabic}
                    copy={copy}
                    expensesAvailable={expensesAvailable}
                    collectionColor={collectionColor}
                    expenseColor={expenseColor}
                  />
                )}
              </Paper>
              {selectedClinic === null && <ReportTable title={copy.branches}
                columns={[copy.clinic, copy.collected, copy.spent, copy.net, copy.outstanding]}
                rows={report.clinics.map((row) => [clinicLabels.get(row.id), money(row.collected),
                  money(expensesAvailable ? row.spent : null), money(expensesAvailable ? row.collected - row.spent : null), money(row.outstanding)])} />}
              </>}

              {visibleSection === 'appointments' && <>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
                <Paper variant="outlined" sx={panel}>
                  <Typography component="h2" variant="h6" fontWeight={800} mb={2}>{copy.operations}</Typography>
                  <Stack spacing={1.25}>
                    {financeOperations(report, copy, arabic).map(([label, value]) => (
                      <Stack direction="row" alignItems="baseline" justifyContent="space-between" key={label} gap={2}>
                        <Typography variant="body2">{label}</Typography>
                        <Typography variant="body2" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>{value}</Typography>
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
                <Breakdown title={copy.aging} note={copy.agingNote} rows={financeAgingRows(report, arabic)} arabic={arabic} color="#c18b27" />
              </Box>
              <ReportTable title={copy.services} columns={[arabic ? 'الخدمة' : 'Service', copy.visits, copy.booked, copy.collected]}
                rows={report.services.map((row) => [row.label, compact.format(row.visits), money(row.booked), money(row.collected)])} />
              </>}
              {visibleSection === 'expenses' && expensesAvailable && (report.expenseCategories.length
                ? <Breakdown title={copy.categories} rows={report.expenseCategories} arabic={arabic} color={expenseColor} />
                : <Alert severity="info">{copy.noExpenses}</Alert>)}
              {visibleSection === 'dental' && (
                <Breakdown title={copy.dental} note={copy.dentalNote} rows={report.dental} arabic={arabic} color="#5986b7" />
              )}

              {visibleSection === 'ledger' && (
              <Paper variant="outlined" sx={panel}>
                <Typography component="h2" variant="h6" fontWeight={800}>{copy.ledger}</Typography>
                {report.unpricedCount > 0 && (
                  <Typography variant="body2" color="text.secondary" my={1}>{copy.unpriced} · {compact.format(report.unpricedCount)}</Typography>
                )}
                <ToggleButtonGroup size="small" exclusive value={activeKind} aria-label={copy.ledger} sx={{ flexWrap: 'wrap', mt: 1, mb: 1 }}
                  onChange={(_, value) => { if (value) { setKind(value); setLimit(pageSize); } }}>
                  <ToggleButton value="all">{copy.all}</ToggleButton>
                  {Object.entries(FINANCE_ENTRY_TYPES).filter(([key]) => supportsFilter(key)).map(([key, labels]) => (
                    <ToggleButton key={key} value={key}>{labels[language]}</ToggleButton>
                  ))}
                </ToggleButtonGroup>
                {entries.length === 0 ? <Typography color="text.secondary" sx={{ py: 2 }}>{copy.noEntries}</Typography> : (
                  <TableContainer>
                    <Table size="small" aria-label={copy.ledger} sx={{ minWidth: 540 }}>
                      <TableHead>
                        <TableRow>
                          {[arabic ? 'التاريخ' : 'Date', arabic ? 'العملية' : 'Activity', arabic ? 'التفاصيل' : 'Details',
                            copy.clinic, arabic ? 'المبلغ' : 'Amount'].map((label) => (
                            <TableCell key={label} sx={{ textAlign: 'start', fontWeight: 800, bgcolor: 'action.hover' }}>{label}</TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {entries.slice(0, limit).map((entry) => {
                          const href = visitLink(entry, arabic);
                          const description = [entry.name, entry.service].filter(Boolean).join(' · ');
                          return (
                          <TableRow key={entry.kind + ':' + entry.id}>
                            <TableCell sx={{ textAlign: 'start', whiteSpace: 'nowrap' }}>
                              {entry.kind === 'paymentReview' && !entry.paidAt ? '—' : financeDay(entry.date, arabic)}
                            </TableCell>
                            <TableCell sx={{ textAlign: 'start' }}>
                              {FINANCE_ENTRY_TYPES[entry.kind][language]}
                              {entry.kind === 'paymentReview' && (
                                <Typography variant="caption" display="block" color="text.secondary">{paymentReviewDetail(entry, copy)}</Typography>
                              )}
                            </TableCell>
                            <TableCell sx={{ textAlign: 'start' }}>
                              {href ? <Button component={Link} href={href} size="small" sx={{ textAlign: 'start', p: 0 }}>{description}</Button> : description}
                            </TableCell>
                            <TableCell sx={{ textAlign: 'start' }}>{clinicLabels.get(entry.clinic)}</TableCell>
                            <TableCell sx={{ textAlign: 'start', whiteSpace: 'nowrap', fontWeight: 700 }}>{financeMoney(entry.value, arabic)}</TableCell>
                          </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
                {entries.length > limit && <Button sx={{ mt: 1 }} onClick={() => setLimit((count) => count + pageSize)}>{copy.more}</Button>}
              </Paper>)}
            </>}
          </Stack>
        </Container>
      </Box>
    </AppLayout>
  );
}
