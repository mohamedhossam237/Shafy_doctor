import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, CircularProgress, Container, FormControl, MenuItem,
  Paper, Select, Snackbar, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import * as firestore from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import ActivityLog from '@/components/finance/ActivityLog';
import AddExpenseDialog from '@/components/finance/AddExpenseDialog';
import FinanceSummary from '@/components/finance/FinanceSummary';
import OpenBalances from '@/components/finance/OpenBalances';
import { useAuth } from '@/providers/AuthProvider';
import { db } from '@/lib/firebase';
import { deleteDoc } from '@/lib/offlineFirestore';
import { financeCsv, financePrintHtml } from '@/lib/finance/export';
import { headline, openBalances, priorReport } from '@/lib/finance/insights';
import {
  buildFinanceReport, clinicOptions, financeCopy, financeCustomRange, financeDay, FINANCE_PERIODS, loadFinanceData,
} from '@/mobile_app/src/lib/financeReport';

export default function DailyFinancePage() {
  const { query } = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  const arabic = query.lang ? String(query.lang).toLowerCase().startsWith('ar')
    : query.ar ? ['1', 'true'].includes(String(query.ar).toLowerCase()) : true;
  const t = (ar, en) => (arabic ? ar : en);
  const copy = financeCopy(arabic);
  const defaultDays = query.period === 'today' ? 1 : 30;
  const [period, setPeriod] = React.useState(null);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [from, setFrom] = React.useState('');
  const [through, setThrough] = React.useState('');
  const [invalidDates, setInvalidDates] = React.useState(false);
  const [section, setSection] = React.useState('summary');
  const [clinic, setClinic] = React.useState(null);
  const [kind, setKind] = React.useState('all');
  const [printBlocked, setPrintBlocked] = React.useState(false);
  const [addingExpense, setAddingExpense] = React.useState(false);
  const [saved, setSaved] = React.useState(null);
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
  const expensesAvailable = Boolean(current?.expensesAvailable);
  const clinics = React.useMemo(() => current?.data ? clinicOptions(current.data, arabic) : [], [current, arabic]);
  const clinicLabels = React.useMemo(() => new Map(clinics.map(({ id, label }) => [id, label])), [clinics]);
  const selectedClinic = clinics.some((option) => option.id === clinic) ? clinic : null;
  const view = React.useMemo(() => {
    if (!current?.data) return null;
    const options = { clinic: selectedClinic, arabic };
    const report = buildFinanceReport(current.data, { days: defaultDays, ...period, ...options });
    const prior = priorReport(current.data, report, options);
    const open = openBalances(current.data, options);
    return {
      report, prior, open,
      sentence: headline(report, prior, { arabic, expensesAvailable }),
      clinicRows: report.clinics.map((row) => ({ ...row, label: clinicLabels.get(row.id) ?? row.id, open: open.byClinic.get(row.id) ?? 0 })),
      dentalPayments: report.entries.reduce((sum, row) => sum + (row.kind === 'dental' && row.type === 'payments' ? row.value : 0), 0),
    };
  }, [current, defaultDays, period, selectedClinic, arabic, expensesAvailable, clinicLabels]);
  const report = view?.report;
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
  };

  // Applied to the loaded records, so saving does not read two years of data again.
  const changeExpenses = (update) => setState((previous) => (previous?.uid === uid && previous.data
    ? { ...previous, data: { ...previous.data, expenses: update(previous.data.expenses) } } : previous));
  const expenseSaved = (row) => {
    setAddingExpense(false);
    changeExpenses((rows) => [...rows, row]);
    const shown = row.date >= report.startDate && row.date <= report.endDate && (selectedClinic === null || row.clinic === selectedClinic);
    setSaved({ id: row.id, text: shown ? t('المصروف اتسجل.', 'Expense saved.')
      : t('المصروف اتسجل، بس مش ظاهر في الفترة أو العيادة المختارة.', 'Expense saved, but it is outside the selected period or clinic.') });
  };
  const undoExpense = async () => {
    const { id } = saved;
    setSaved({ text: t('جاري التراجع…', 'Undoing…') });
    try {
      await deleteDoc(firestore.doc(db, 'expenses', id));
      changeExpenses((rows) => rows.filter((row) => row.id !== id));
      setSaved({ text: t('المصروف اتشال.', 'Expense removed.') });
    } catch (reason) {
      console.error('Expense undo failed:', reason?.code || reason);
      setSaved({ id, text: t('المصروف لسه متسجل. التراجع منفعش.', 'The expense is still recorded. Undo failed.') });
    }
  };
  const files = () => ({
    ...view, clinicLabels, clinicLabel: clinicLabels.get(selectedClinic) ?? copy.allClinics,
    summary: view.sentence, expensesAvailable, copy, arabic, doctorName: user?.displayName,
    printedOn: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()),
  });
  const download = () => {
    const url = URL.createObjectURL(new Blob([financeCsv(files())], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'shafy-finance-' + report.startDate + '-' + report.endDate + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const print = () => {
    const page = window.open('', '_blank', 'width=900,height=1000');
    setPrintBlocked(!page);
    if (!page) return;
    page.document.write(financePrintHtml(files()));
    page.document.close();
    page.focus();
    setTimeout(() => page.print(), 300);
  };

  return (
    <AppLayout>
      <Box dir={arabic ? 'rtl' : 'ltr'} sx={{ minHeight: '100vh', py: { xs: 2, md: 3 } }}>
        <Container maxWidth="lg">
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between" gap={1.5}>
              <Box>
                <Typography component="h1" variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '1.9rem' } }}>{copy.title}</Typography>
                {report && (
                  <Typography color="text.secondary">
                    {report.startDate === report.endDate ? financeDay(report.endDate, arabic, true)
                      : financeDay(report.startDate, arabic, true) + ' – ' + financeDay(report.endDate, arabic, true)}
                  </Typography>
                )}
              </Box>
              <Stack direction="row" gap={1} flexWrap="wrap">
                {report && expensesAvailable && (
                  <Button variant="outlined" onClick={() => setAddingExpense(true)} sx={{ gap: 0.75 }}><AddRounded fontSize="small" />{t('إضافة مصروف', 'Add expense')}</Button>
                )}
                <Button onClick={refresh} disabled={!current} sx={{ gap: 0.75 }}><RefreshRounded fontSize="small" />{copy.refresh}</Button>
                {report?.hasRecords && <>
                  <Button variant="outlined" onClick={download} sx={{ gap: 0.75 }}><DownloadRounded fontSize="small" />CSV</Button>
                  <Button variant="contained" onClick={print} sx={{ gap: 0.75 }}><PrintRounded fontSize="small" />{t('طباعة', 'Print')}</Button>
                </>}
              </Stack>
            </Stack>

            {printBlocked && <Alert severity="error" onClose={() => setPrintBlocked(false)}>{t('المتصفح منع نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرّب تاني.', 'The browser blocked the print window. Allow pop-ups and try again.')}</Alert>}
            {!current && <Stack alignItems="center" py={8}><CircularProgress aria-label={copy.title} /></Stack>}
            {current?.error && <Alert severity="error" action={<Button color="inherit" onClick={refresh}>{copy.retry}</Button>}>{copy.loadError}</Alert>}

            {report && <>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: '20px' }}>
                <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', md: 'center' }} gap={2}>
                  <ToggleButtonGroup size="small" color="primary" exclusive value={customOpen ? 'custom' : period?.through ? 'custom' : period?.days ?? defaultDays} aria-label={copy.period}
                    onChange={changePeriod}
                    sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, '& .MuiToggleButtonGroup-grouped': { border: '1px solid', borderColor: 'divider', borderRadius: 2, margin: 0, px: 1.5 } }}>
                    {FINANCE_PERIODS.map(([value, ar, en]) => <ToggleButton key={value} value={value}>{arabic ? ar : en}</ToggleButton>)}
                    <ToggleButton value="custom">{copy.custom}</ToggleButton>
                  </ToggleButtonGroup>
                  {clinics.length > 1 && (
                    <FormControl size="small" sx={{ minWidth: 210 }}>
                      <Select inputProps={{ 'aria-label': copy.clinic }}
                        value={selectedClinic === null ? 'all' : 'clinic:' + selectedClinic}
                        onChange={(event) => setClinic(event.target.value === 'all' ? null : event.target.value.slice(7))}>
                        <MenuItem value="all">{copy.allClinics}</MenuItem>
                        {clinics.map(({ id, label }) => <MenuItem key={id} value={'clinic:' + id}>{label}</MenuItem>)}
                      </Select>
                    </FormControl>
                  )}
                </Stack>
                {customOpen && (
                  <Box component="form" onSubmit={applyDates} sx={{ mt: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
                      <TextField type="date" size="small" label={t('من', 'From')} value={from} onChange={(event) => setFrom(event.target.value)}
                        error={invalidDates} slotProps={{ inputLabel: { shrink: true } }} />
                      <TextField type="date" size="small" label={t('إلى', 'To')} value={through} onChange={(event) => setThrough(event.target.value)}
                        error={invalidDates} slotProps={{ inputLabel: { shrink: true } }} />
                      <Button type="submit" variant="outlined">{copy.apply}</Button>
                    </Stack>
                    {invalidDates && <Typography role="alert" variant="body2" color="error" mt={1}>{copy.invalidDates}</Typography>}
                  </Box>
                )}
              </Paper>

              {!expensesAvailable && <Alert severity="warning">{copy.unavailable}</Alert>}
              {current.dentalUnavailable && <Alert severity="warning">{copy.dentalUnavailable}</Alert>}

              <Tabs value={section} onChange={(_, value) => setSection(value)} aria-label={copy.title}
                // The theme has no RTL direction, so the sliding indicator lands in the wrong place.
                slotProps={{ indicator: { sx: { display: 'none' } } }}
                sx={{ borderBottom: '1px solid', borderColor: 'divider', '& .MuiTab-root': { borderBottom: '3px solid transparent' }, '& .Mui-selected': { borderBottomColor: 'primary.main' } }}>
                <Tab value="summary" id="finance-tab-summary" aria-controls="finance-panel" label={t('الملخص', 'Summary')} />
                <Tab value="open" id="finance-tab-open" aria-controls="finance-panel" label={t('المتبقي', 'Outstanding')} />
                <Tab value="log" id="finance-tab-log" aria-controls="finance-panel" label={t('سجل الحركات', 'Activity log')} />
              </Tabs>
              <Box role="tabpanel" id="finance-panel" aria-labelledby={'finance-tab-' + section}>
                {section === 'summary' && (
                  <FinanceSummary {...view} expensesAvailable={expensesAvailable} copy={copy} arabic={arabic}
                    onAddExpense={() => setAddingExpense(true)}
                    onOpenBalances={() => setSection('open')} onReview={(value) => { setKind(value); setSection('log'); }} />
                )}
                {section === 'open' && <OpenBalances open={view.open} clinicLabels={clinicLabels} windowStart={current.windowStart} arabic={arabic} />}
                {section === 'log' && (
                  <ActivityLog report={report} kind={kind} onKind={setKind} hasDental={report.dental.length > 0}
                    expensesAvailable={expensesAvailable} clinicLabels={clinicLabels} copy={copy} arabic={arabic} />
                )}
              </Box>
            </>}
          </Stack>
        </Container>
        {addingExpense && report && (
          <AddExpenseDialog clinics={clinics.filter(({ id }) => id && id !== 'online_consultation')} clinic={selectedClinic} doctorUid={uid}
            arabic={arabic} onClose={() => setAddingExpense(false)} onSaved={expenseSaved} />
        )}
        <Snackbar open={Boolean(saved)} autoHideDuration={saved?.id ? 10000 : 4000} message={saved?.text}
          onClose={(_, reason) => { if (reason !== 'clickaway') setSaved(null); }}
          action={saved?.id && <Button color="inherit" size="small" onClick={undoExpense}>{t('تراجع', 'Undo')}</Button>} />
      </Box>
    </AppLayout>
  );
}
