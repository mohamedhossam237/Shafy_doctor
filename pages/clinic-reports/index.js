// /pages/clinic-reports/index.js
//
// Clinic Command Center: one page, five tabs, URL-addressable state.
// Everything is computed from a single normalized appointment array so the
// numbers on every tab agree with each other.
'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Drawer,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';

import AddIcon from '@mui/icons-material/Add';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import DownloadIcon from '@mui/icons-material/Download';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import InsightsIcon from '@mui/icons-material/Insights';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PaidIcon from '@mui/icons-material/Paid';
import PeopleIcon from '@mui/icons-material/People';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import QueryStatsIcon from '@mui/icons-material/QueryStats';
import RefreshIcon from '@mui/icons-material/Refresh';
import RepeatIcon from '@mui/icons-material/Repeat';
import SaveIcon from '@mui/icons-material/Save';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';

import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';
import { loadDoctorProfile } from '@/lib/doctorProfile';
import { db } from '@/lib/firebase';
import { collection, doc, getDocs, query, where } from 'firebase/firestore';
import { updateDoc } from '@/lib/offlineFirestore';
import { buildFinanceReport, financeMoney, prepareFinanceData } from '@/mobile_app/src/lib/financeReport';
import {
  amountOf,
  appointmentDate,
  balanceOf,
  buildClinicAnalytics,
  normalizeStatus,
  receivedOf,
} from '@/lib/clinic/analytics';
import { Donut, FunnelBars, Heatmap, MiniBars, ProgressRing, Sparkline } from '@/components/reports/clinic/Charts';

/* ---------------- constants & utils ---------------- */

const FETCH_WINDOW_DAYS = 365;
const DAY_LABELS_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const RANGES = [
  { value: 7, ar: '٧ أيام', en: '7 days' },
  { value: 30, ar: '٣٠ يومًا', en: '30 days' },
  { value: 90, ar: '٩٠ يومًا', en: '90 days' },
  { value: 365, ar: 'سنة', en: '1 year' },
  { value: 0, ar: 'كل التاريخ', en: 'All time' },
];
const TABS = [
  { value: 'today', ar: 'اليوم', en: 'Today' },
  { value: 'performance', ar: 'الأداء', en: 'Performance' },
  { value: 'money', ar: 'المالية', en: 'Money' },
  { value: 'growth', ar: 'النمو', en: 'Growth' },
  { value: 'settings', ar: 'الإعدادات', en: 'Settings' },
];

const DAY_MS = 86400000;

function ymdDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function waLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const intl = digits.startsWith('0') ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

const STATUS_META = {
  completed: { ar: 'مكتمل', en: 'Completed', color: 'success' },
  confirmed: { ar: 'مؤكد', en: 'Confirmed', color: 'info' },
  pending: { ar: 'بانتظار التأكيد', en: 'Pending', color: 'warning' },
  cancelled: { ar: 'ملغي', en: 'Cancelled', color: 'default' },
  no_show: { ar: 'لم يحضر', en: 'No-show', color: 'error' },
};

function StatusChip({ status, isArabic }) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return <Chip size="small" label={isArabic ? meta.ar : meta.en} color={meta.color} variant="outlined" sx={{ fontWeight: 700 }} />;
}

function SurfaceCard({ title, subtitle, action, children, sx, icon }) {
  return (
    <Paper
      className="animate-fade-in"
      elevation={0}
      sx={{ p: { xs: 2, md: 2.5 }, borderRadius: 4, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', height: '100%', ...sx }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5} sx={{ mb: children ? 2 : 0 }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          {icon && (
            <Box sx={{ width: 36, height: 36, borderRadius: 2, display: 'grid', placeItems: 'center', flexShrink: 0, bgcolor: (t) => alpha(t.palette.primary.main, 0.1), color: 'primary.main' }}>
              {icon}
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={800} noWrap>{title}</Typography>
            {subtitle && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{subtitle}</Typography>}
          </Box>
        </Stack>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}

function TrendChip({ value, invert = false, compact = false }) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return null;
  const n = Math.round(Number(value));
  const positive = invert ? n <= 0 : n >= 0;
  const color = n === 0 ? 'default' : positive ? 'success' : 'error';
  return (
    <Chip
      size="small"
      color={color}
      variant="outlined"
      icon={n >= 0 ? <TrendingUpIcon fontSize="small" /> : <TrendingDownIcon fontSize="small" />}
      label={`${n > 0 ? '+' : ''}${n}%`}
      sx={{ fontWeight: 800, height: 22, ...(compact ? { '& .MuiChip-label': { px: 0.75, fontSize: 11 } } : {}) }}
    />
  );
}

function KpiCard({ icon, label, value, hint, color = 'primary', trend, invertTrend, spark, onClick }) {
  const theme = useTheme();
  return (
    <Paper
      className="animate-fade-in"
      elevation={0}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      sx={{
        p: 2,
        borderRadius: 4,
        height: '100%',
        minWidth: 0,
        border: '1px solid',
        borderColor: 'divider',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform .2s ease, box-shadow .2s ease, border-color .2s ease',
        '&:hover': onClick ? { transform: 'translateY(-3px)', borderColor: `${color}.main`, boxShadow: '0 14px 30px -18px rgba(15,23,42,.45)' } : undefined,
        '&:focus-visible': onClick ? { outline: '2px solid', outlineColor: `${color}.main` } : undefined,
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Box sx={{ width: 38, height: 38, borderRadius: 2.5, display: 'grid', placeItems: 'center', bgcolor: alpha(theme.palette[color].main, 0.12), color: `${color}.main` }}>
          {icon}
        </Box>
        {trend !== undefined && <TrendChip value={trend} invert={invertTrend} />}
      </Stack>
      <Typography variant="h5" fontWeight={900} sx={{ mt: 1.25, lineHeight: 1.15 }} noWrap title={String(value)}>{value}</Typography>
      <Typography variant="body2" color="text.secondary" fontWeight={600} noWrap>{label}</Typography>
      {hint && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }} noWrap>{hint}</Typography>}
      {spark && <Box sx={{ mt: 1, opacity: 0.85 }}><Sparkline values={spark} color={theme.palette[color].main} height={26} /></Box>}
    </Paper>
  );
}

function DrillDrawer({ open, title, subtitle, rows, onClose, isArabic, withLang, onExport }) {
  const dateFmt = React.useMemo(
    () => new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', weekday: 'short' }),
    [isArabic],
  );
  const money = React.useMemo(() => new Intl.NumberFormat(isArabic ? 'ar-EG' : 'en-EG', {
    style: 'currency', currency: 'EGP', maximumFractionDigits: 0,
  }), [isArabic]);
  const total = rows.reduce((sum, row) => sum + (Number(row._balance) || 0), 0);
  return (
    <Drawer
      anchor={isArabic ? 'left' : 'right'}
      open={open}
      onClose={onClose}
      PaperProps={{ sx: { width: { xs: '100%', sm: 460 }, p: 0 } }}
    >
      <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" fontWeight={900} noWrap>{title}</Typography>
            <Typography variant="caption" color="text.secondary">
              {subtitle || (isArabic ? `${rows.length} عنصر` : `${rows.length} items`)}
              {total > 0 ? ` · ${money.format(total)} ${isArabic ? 'متبقي' : 'outstanding'}` : ''}
            </Typography>
          </Box>
          <IconButton onClick={onClose} aria-label={isArabic ? 'إغلاق' : 'Close'}><CloseIcon /></IconButton>
        </Stack>
        <Box sx={{ p: 2, overflowY: 'auto', flex: 1 }}>
          {!rows.length ? (
            <Typography color="text.secondary" align="center" sx={{ py: 6 }}>
              {isArabic ? 'لا توجد بيانات لهذا الرقم.' : 'No records for this number.'}
            </Typography>
          ) : (
            <Stack spacing={1}>
              {rows.map((row, index) => {
                const message = row._message || (isArabic
                  ? `مرحبًا ${row.patientName || ''}، تذكير بموعدك في العيادة. من فضلك أكّد الحضور.`
                  : `Hello ${row.patientName || ''}, this is a reminder about your clinic appointment. Please confirm.`);
                const link = waLink(row.patientPhone || row.patientMobile || row.phone, message);
                return (
                  <Paper key={row.id || `${row.patientName || 'row'}-${index}`} variant="outlined" sx={{ p: 1.5, borderRadius: 2.5 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography fontWeight={700} noWrap>{row.patientName || row.name || '—'}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {row._dt ? dateFmt.format(row._dt) : '—'}{row.time ? ` · ${row.time}` : ''}
                          {row._note ? ` · ${row._note}` : ''}
                        </Typography>
                        {row._balance > 0 && (
                          <Typography variant="caption" color="warning.main" fontWeight={700}>
                            {isArabic ? 'متبقي' : 'Balance'}: {money.format(row._balance)}
                          </Typography>
                        )}
                      </Box>
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        {row._status && <StatusChip status={row._status} isArabic={isArabic} />}
                        {link && (
                          <Tooltip title={isArabic ? 'واتساب' : 'WhatsApp'}>
                            <IconButton size="small" component="a" href={link} target="_blank" rel="noreferrer" color="success">
                              <WhatsAppIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {row.id && row._link !== false && (
                          <Tooltip title={isArabic ? 'فتح الموعد' : 'Open appointment'}>
                            <IconButton size="small" component={Link} href={withLang(`/appointments/${row.id}`)}>
                              <OpenInNewIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Box>
        <Stack direction="row" spacing={1} sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button fullWidth variant="outlined" startIcon={<DownloadIcon />} onClick={onExport} disabled={!rows.length}>
            {isArabic ? 'تحميل CSV' : 'Download CSV'}
          </Button>
          <Button fullWidth onClick={onClose}>{isArabic ? 'إغلاق' : 'Close'}</Button>
        </Stack>
      </Box>
    </Drawer>
  );
}

function PageSkeleton() {
  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'flex', gap: 1.5, overflow: 'hidden' }}>
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} variant="rounded" height={110} sx={{ flex: 1 }} />)}
      </Box>
      <Grid container spacing={2}>
        <Grid item xs={12} md={8}><Skeleton variant="rounded" height={300} /></Grid>
        <Grid item xs={12} md={4}><Skeleton variant="rounded" height={300} /></Grid>
      </Grid>
      <Skeleton variant="rounded" height={220} />
    </Stack>
  );
}

/* ---------------- page ---------------- */

export default function ClinicReportsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const theme = useTheme();

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    if (q.ar) return q.ar === '1' || String(q.ar).toLowerCase() === 'true';
    return true;
  }, [router.query]);

  const withLang = React.useCallback(
    (path) => (isArabic ? `${path}${path.includes('?') ? '&' : '?'}lang=ar` : `${path}${path.includes('?') ? '&' : '?'}lang=en`),
    [isArabic],
  );
  const t = React.useCallback((en, ar) => (isArabic ? ar : en), [isArabic]);

  const [tab, setTab] = React.useState('today');
  const [range, setRange] = React.useState(30);
  const [compare, setCompare] = React.useState(false);
  const [clinicFilter, setClinicFilter] = React.useState('');

  const [loading, setLoading] = React.useState(true);
  const [snack, setSnack] = React.useState({ open: false, message: '', severity: 'info' });
  const [rows, setRows] = React.useState([]);
  const [doctor, setDoctor] = React.useState(null);
  const [reload, setReload] = React.useState(0);
  const [drill, setDrill] = React.useState({ open: false, title: '', subtitle: '', rows: [] });

  const [goalInput, setGoalInput] = React.useState('');
  const [checkupPrice, setCheckupPrice] = React.useState(0);
  const [followUpPrice, setFollowUpPrice] = React.useState(0);
  const [checkupPriceInput, setCheckupPriceInput] = React.useState('');
  const [followUpPriceInput, setFollowUpPriceInput] = React.useState('');
  const [extras, setExtras] = React.useState([]);
  const [newExtraNameAr, setNewExtraNameAr] = React.useState('');
  const [newExtraNameEn, setNewExtraNameEn] = React.useState('');
  const [newExtraPrice, setNewExtraPrice] = React.useState('');

  const now = React.useMemo(() => new Date(), []);
  const loadAll = range === 0;

  /* ---- hydrate state from the URL (shareable links) ---- */
  React.useEffect(() => {
    if (!router.isReady) return;
    const q = router.query;
    if (TABS.some((item) => item.value === String(q.tab))) setTab(String(q.tab));
    const numericRange = Number(q.range);
    if (RANGES.some((item) => item.value === numericRange)) setRange(numericRange);
    setCompare(q.compare === '1' || String(q.compare).toLowerCase() === 'true');
    setClinicFilter(q.clinic ? String(q.clinic) : '');
  }, [router.isReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const writeQuery = React.useCallback((patch) => {
    if (!router.isReady) return;
    const next = { ...router.query, ...patch };
    Object.keys(next).forEach((key) => {
      const value = next[key];
      if (value === '' || value == null || value === false) delete next[key];
    });
    router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
  }, [router]);

  const selectTab = (value) => {
    setTab(value);
    writeQuery({ tab: value });
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const selectRange = (value) => {
    setRange(value);
    writeQuery({ range: String(value) });
  };
  const toggleCompare = (value) => {
    setCompare(value);
    writeQuery({ compare: value ? '1' : '' });
  };
  const selectClinic = (value) => {
    setClinicFilter(value);
    writeQuery({ clinic: value });
  };

  /* ---- data ---- */
  React.useEffect(() => {
    if (!user?.uid) return undefined;
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const profile = await loadDoctorProfile(user.uid).catch(() => null);
        if (!active) return;
        if (profile) {
          setDoctor(profile);
          const target = Number(profile.monthlyRevenueGoal || profile.financeTarget || 0);
          setGoalInput(target > 0 ? String(target) : '');
          const cPrice = Number(profile.checkupPrice ?? 0);
          const fPrice = Number(profile.followUpPrice ?? 0);
          setCheckupPrice(Number.isFinite(cPrice) ? cPrice : 0);
          setFollowUpPrice(Number.isFinite(fPrice) ? fPrice : 0);
          setCheckupPriceInput(String(Number.isFinite(cPrice) ? cPrice : 0));
          setFollowUpPriceInput(String(Number.isFinite(fPrice) ? fPrice : 0));
          const list = Array.isArray(profile.extraServices) ? profile.extraServices : [];
          setExtras(list.filter(Boolean).map((item) => ({
            id: item.id || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name_ar: item.name_ar || item.name || '',
            name_en: item.name_en || item.name || item.name_ar || '',
            price: Number(item.price || 0),
            active: item.active !== false,
          })));
        }

        // Fetch the doctor's appointments once. A 12-month window keeps the
        // first render fast; "All time" removes it.
        const col = collection(db, 'appointments');
        const windowStart = ymdDaysAgo(FETCH_WINDOW_DAYS);
        const fetchFor = async (field) => {
          const base = query(col, where(field, '==', user.uid));
          if (loadAll) return getDocs(base);
          try {
            return await getDocs(query(base, where('date', '>=', windowStart)));
          } catch (error) {
            console.warn(
              '[clinic-reports] Windowed query unavailable; loading full history.',
              error?.code === 'failed-precondition' ? 'Deploy the (doctor, date) composite index.' : error,
            );
            return getDocs(base);
          }
        };
        const snaps = await Promise.all(['doctorUID', 'doctorId', 'doctorID'].map(fetchFor));
        if (!active) return;
        const map = new Map();
        snaps.forEach((snap) => snap.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() })));
        setRows(Array.from(map.values()).map((row) => ({ ...row, _dt: appointmentDate(row), _status: normalizeStatus(row.status) })));
      } catch (error) {
        console.error(error);
        if (active) {
          setSnack({ open: true, severity: 'error', message: error?.message || t('Failed to load reports', 'تعذر تحميل التقارير') });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [user?.uid, loadAll, reload, t]);

  /* ---- derived data (one pass) ---- */
  const scopedRows = React.useMemo(
    () => (clinicFilter ? rows.filter((row) => String(row.clinicId || '') === clinicFilter) : rows),
    [rows, clinicFilter],
  );

  const analytics = React.useMemo(
    () => buildClinicAnalytics(scopedRows, { clinics: doctor?.clinics || [], rangeDays: range }),
    [scopedRows, doctor, range],
  );

  const financeData = React.useMemo(
    () => prepareFinanceData(scopedRows, [], doctor?.clinics || [], []),
    [scopedRows, doctor],
  );

  const financeDays = React.useMemo(() => {
    if (range) return range;
    const earliest = analytics.window.from;
    if (!earliest) return 365;
    return Math.max(1, Math.ceil((now.getTime() - earliest.getTime()) / DAY_MS) + 1);
  }, [range, analytics.window.from, now]);

  const finance = React.useMemo(
    () => buildFinanceReport(financeData, { days: financeDays, arabic: isArabic }),
    [financeData, financeDays, isArabic],
  );

  const money = React.useCallback((value) => {
    const n = Number(value) || 0;
    return new Intl.NumberFormat(isArabic ? 'ar-EG' : 'en-EG', {
      style: 'currency', currency: 'EGP', maximumFractionDigits: 0,
    }).format(n);
  }, [isArabic]);

  const formatNum = React.useCallback(
    (n) => Number(n || 0).toLocaleString(isArabic ? 'ar-EG' : 'en-US'),
    [isArabic],
  );

  const shortDate = React.useMemo(
    () => new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' }),
    [isArabic],
  );
  const monthShort = React.useMemo(
    () => new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-GB', { month: 'short' }),
    [isArabic],
  );

  const monthRows = React.useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return scopedRows.filter((row) => row._dt >= start && row._dt <= end);
  }, [scopedRows, now]);

  const statusSegments = React.useMemo(() => [
    { key: 'completed', label: t('Completed', 'مكتمل'), value: analytics.status.completed, color: theme.palette.success.main },
    { key: 'confirmed', label: t('Confirmed', 'مؤكد'), value: analytics.status.confirmed, color: theme.palette.info.main },
    { key: 'pending', label: t('Pending', 'بانتظار التأكيد'), value: analytics.status.pending, color: theme.palette.warning.main },
    { key: 'cancelled', label: t('Cancelled', 'ملغي'), value: analytics.status.cancelled, color: theme.palette.grey[400] },
    { key: 'no_show', label: t('No-show', 'لم يحضر'), value: analytics.status.no_show, color: theme.palette.error.main },
  ], [analytics, t, theme]);

  /* ---- goal & pace ---- */
  const monthlyGoal = React.useMemo(() => {
    const target = Number(doctor?.monthlyRevenueGoal || doctor?.financeTarget || 0);
    if (target > 0) return { target, source: 'manual' };
    const fallback = Math.round((analytics.prev.collected || analytics.month.collected || 0) * 1.1);
    return { target: fallback, source: 'auto' };
  }, [doctor, analytics]);

  const goalPercent = monthlyGoal.target > 0
    ? Math.round((analytics.month.collected / monthlyGoal.target) * 100)
    : 0;
  const pace = React.useMemo(() => {
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    const elapsed = dayOfMonth / daysInMonth;
    const projected = elapsed > 0 ? Math.round((analytics.month.collected / elapsed) / Math.max(monthlyGoal.target, 1) * 100) : 0;
    return { daysInMonth, dayOfMonth, elapsed: Math.round(elapsed * 100), projected };
  }, [now, analytics.month.collected, monthlyGoal.target]);

  /* ---- drill-down helpers ---- */
  const openDrill = (title, list, subtitle) => setDrill({ open: true, title, subtitle: subtitle || '', rows: list });

  const mapAppointment = (row, patch = {}) => ({
    id: row.id,
    patientName: row.patientName || row.name || '',
    patientPhone: row.patientPhone || row.patientMobile || row.phone || '',
    time: row.time || '',
    _dt: row._dt || appointmentDate(row),
    _status: row._status || normalizeStatus(row.status),
    ...patch,
  });

  const agingRows = (bucketIndex) => {
    const bucket = analytics.aging[bucketIndex];
    if (!bucket) return [];
    return scopedRows
      .filter((row) => {
        if (row._status !== 'completed' && row.queueStatus !== 'done') return false;
        const balance = balanceOf(row);
        if (!balance) return false;
        const age = Math.floor((now.getTime() - row._dt.getTime()) / DAY_MS);
        const lower = bucketIndex === 0 ? 0 : analytics.aging[bucketIndex - 1].days + 1;
        return age >= lower && age <= bucket.days;
      })
      .map((row) => {
        const balance = balanceOf(row);
        const age = Math.floor((now.getTime() - row._dt.getTime()) / DAY_MS);
        return mapAppointment(row, {
          _balance: balance,
          _message: isArabic
            ? `مرحبًا ${row.patientName || ''}، تذكير بوجود مبلغ متبقٍ ${money(balance)} على زيارتك في ${shortDate.format(row._dt)}. يمكنك السداد عند زيارتك القادمة. شكرًا لك.`
            : `Hello ${row.patientName || ''}, a friendly reminder that ${money(balance)} remains for your visit on ${shortDate.format(row._dt)}. You can settle it at your next visit. Thank you.`,
          _note: isArabic ? `عمرها ${age} يوم` : `${age} days old`,
        });
      });
  };

  const heatRows = (dayIndex, hour) => {
    const cutoff = new Date(now.getTime() - 89 * DAY_MS);
    return scopedRows
      .filter((row) => row._dt >= cutoff && row._dt.getDay() === dayIndex && row._dt.getHours() === hour)
      .sort((a, b) => b._dt - a._dt)
      .map((row) => mapAppointment(row));
  };

  const funnelRows = (stepKey) => {
    const paid = (row) => receivedOf(row) > 0 || String(row.paymentStatus || '').toLowerCase() === 'paid';
    const attended = (row) => row._status === 'completed' || row.queueStatus === 'done'
      || (row._status === 'confirmed' && row._dt.getTime() < now.getTime());
    const confirmed = (row) => ['confirmed', 'completed'].includes(row._status) || row.queueStatus === 'done';
    const fullyPaid = (row) => amountOf(row) > 0 && receivedOf(row) >= amountOf(row);
    const pick = {
      booked: monthRows,
      confirmed: monthRows.filter(confirmed),
      attended: monthRows.filter(attended),
      paid: monthRows.filter(paid),
      fullyPaid: monthRows.filter(fullyPaid),
    }[stepKey] || [];
    return pick.map((row) => mapAppointment(row));
  };

  const riskRows = analytics.risk.map((row) => ({
    id: row.id,
    patientName: row.name,
    patientPhone: row.phone,
    _dt: row.when,
    _status: 'pending',
    _message: isArabic
      ? `مرحبًا ${row.name || ''}، موعدك في ${shortDate.format(row.when)} لسه محتاج تأكيد. من فضلك رد علينا لتأكيد الحضور.`
      : `Hello ${row.name || ''}, your appointment on ${shortDate.format(row.when)} is still unconfirmed. Please reply to confirm.`,
    _note: isArabic ? `خطورة ${row.score}` : `risk ${row.score}`,
  }));

  const lostRows = analytics.retention.lost.slice(0, 100).map((patient) => ({
    id: patient.key,
    _link: false,
    patientName: patient.name,
    patientPhone: patient.phone,
    _dt: patient.lastVisit,
    _status: 'completed',
    _note: `${t('Last visit', 'آخر زيارة')} · ${money(patient.collected)}`,
    _message: isArabic
      ? `مرحبًا ${patient.name || ''}، وحشتنا في العيادة. لو محتاج متابعة أو استشارة، احجز في أي وقت يناسبك.`
      : `Hello ${patient.name || ''}, we miss you at the clinic. If you need a follow-up or a consultation, book whenever suits you.`,
  }));

  /* ---- extras vs sold services ---- */
  const extrasGap = React.useMemo(() => {
    const list = (doctor?.extraServices || []).filter((item) => item && item.active !== false);
    const sold = new Map();
    for (const service of analytics.services) {
      const key = String(service.key || '').trim().toLowerCase();
      if (key) sold.set(key, service);
    }
    return list
      .map((item) => {
        const names = [item.name_ar, item.name_en].filter(Boolean).map((name) => String(name).toLowerCase());
        let matched = null;
        for (const [key, service] of sold) {
          if (!key) continue;
          if (names.some((name) => name.includes(key) || key.includes(name))) { matched = service; break; }
        }
        return {
          id: item.id || item.name_ar,
          name: isArabic ? item.name_ar : (item.name_en || item.name_ar),
          price: Number(item.price || 0),
          visits: matched?.visits || 0,
          collected: matched?.collected || 0,
        };
      })
      .filter((item) => item.visits === 0)
      .sort((a, b) => b.price - a.price);
  }, [doctor, analytics.services, isArabic]);

  /* ---- month comparison ---- */
  const monthComparison = React.useMemo(() => {
    const out = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
      const list = scopedRows.filter((row) => row._dt >= start && row._dt <= end);
      const collected = list.reduce((sum, row) => sum + receivedOf(row), 0);
      out.push({
        key: `${start.getFullYear()}-${start.getMonth()}`,
        month: start,
        label: monthShort.format(start),
        visits: list.length,
        collected,
      });
    }
    return out;
  }, [scopedRows, now, monthShort]);
  const bestMonth = React.useMemo(
    () => monthComparison.reduce((best, item) => (item.collected > (best?.collected || 0) ? item : best), null),
    [monthComparison],
  );

  /* ---- actionable insights (numbers first, buttons second) ---- */
  const insights = React.useMemo(() => {
    const cards = [];
    if (analytics.risk.length) {
      cards.push({
        key: 'risk',
        tone: 'warning',
        title: t(`${analytics.risk.length} appointments need confirmation`, `${analytics.risk.length} موعد محتاج تأكيد`),
        body: t('A no-show history or an unconfirmed booking. A reminder now is cheaper than an empty slot.',
          'سجل غياب أو حجز غير مؤكد. تذكير الآن أرخص من كرسي فاضي.'),
        action: t('Open risk list', 'افتح قائمة الخطر'),
        onClick: () => openDrill(t('Appointments at risk', 'مواعيد معرّضة للغياب'), riskRows),
      });
    }
    if (analytics.retention.lostCount) {
      cards.push({
        key: 'lost',
        tone: 'error',
        title: t(`${analytics.retention.lostCount} patients overdue`, `${analytics.retention.lostCount} مريض لم يعودوا`),
        body: t(`${money(analytics.retention.lostValue)} of historical value sits in that list. A recall message usually wins back 10-15%.`,
          `${money(analytics.retention.lostValue)} قيمة تاريخية في القائمة دي. رسالة استرجاع بترجّع عادة ١٠–١٥٪.`),
        action: t('Open recall list', 'افتح قائمة الاسترجاع'),
        onClick: () => openDrill(t('Patients to win back', 'مرضى للاسترجاع'), lostRows),
      });
    }
    if (analytics.risk.length === 0 && analytics.missRate >= 10) {
      cards.push({
        key: 'miss',
        tone: 'warning',
        title: t(`${analytics.missRate}% missed this month`, `${analytics.missRate}% غياب هذا الشهر`),
        body: t('Confirm every booking 24h before the visit and keep a short waiting list.',
          'أكّد كل حجز قبل الزيارة بـ٢٤ ساعة وخلّي قائمة انتظار قصيرة.'),
        action: t('Open appointments', 'افتح المواعيد'),
        href: '/appointments',
      });
    }
    if (extrasGap.length) {
      cards.push({
        key: 'extras',
        tone: 'info',
        title: t(`${extrasGap.length} services never sold`, `${extrasGap.length} خدمة إضافية مش بتتباع`),
        body: t(`Start with "${extrasGap[0].name}" — offer it as a bundle with the checkup.`,
          `ابدأ بـ«${extrasGap[0].name}» — اعرضها ضمن باقة مع الكشف.`),
        action: t('Review pricing', 'راجع التسعير'),
        onClick: () => selectTab('settings'),
      });
    }
    if (analytics.bestDayCount) {
      const day = (isArabic ? DAY_LABELS_AR : DAY_LABELS_EN)[analytics.busiestDayIndex];
      cards.push({
        key: 'peak',
        tone: 'primary',
        title: t(`${day} is your peak day`, `${day} أكثر يوم ازدحامًا`),
        body: t(`${analytics.bestDayCount} bookings in 90 days. Promote the quietest day instead.`,
          `${analytics.bestDayCount} حجز في ٩٠ يومًا. روّج لليوم الأهدأ بدلًا من ده.`),
        action: t('Open schedule', 'اعرض الجدول'),
        href: '/appointments',
      });
    }
    return cards.slice(0, 5);
  }, [analytics, extrasGap, isArabic, money, t, riskRows, lostRows]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- actions ---- */
  const snackSuccess = (message) => setSnack({ open: true, severity: 'success', message });
  const snackError = (error, fallback) => setSnack({ open: true, severity: 'error', message: error?.message || fallback });

  const saveGoal = async () => {
    if (!user?.uid) return;
    const value = Math.max(0, parseInt(String(goalInput).replace(/[^\d]/g, ''), 10) || 0);
    try {
      await updateDoc(doc(db, 'doctors', user.uid), { monthlyRevenueGoal: value });
      setDoctor((prev) => ({ ...(prev || {}), monthlyRevenueGoal: value }));
      snackSuccess(t('Monthly target saved', 'تم حفظ هدف الشهر'));
    } catch (error) {
      snackError(error, t('Could not save the target', 'تعذر حفظ الهدف'));
    }
  };

  const savePrices = async () => {
    if (!user) return;
    const cPrice = parseInt(String(checkupPriceInput).trim(), 10);
    const fPrice = parseInt(String(followUpPriceInput).trim(), 10);
    if (Number.isNaN(cPrice) || Number.isNaN(fPrice)) {
      setSnack({ open: true, message: t('Enter valid numbers', 'أدخل أرقاماً صحيحة'), severity: 'warning' });
      return;
    }
    try {
      await updateDoc(doc(db, 'doctors', user.uid), { checkupPrice: cPrice, followUpPrice: fPrice });
      setCheckupPrice(cPrice);
      setFollowUpPrice(fPrice);
      snackSuccess(t('Prices updated', 'تم تحديث الأسعار'));
    } catch (error) {
      snackError(error, t('Update failed', 'فشل التحديث'));
    }
  };

  const addExtra = () => {
    const nameAr = String(newExtraNameAr || '').trim();
    const nameEn = String(newExtraNameEn || '').trim() || nameAr;
    const priceNum = Number(newExtraPrice);
    if (!nameAr || !Number.isFinite(priceNum) || priceNum <= 0) {
      setSnack({ open: true, severity: 'warning', message: t('Enter an Arabic name and a valid price.', 'أدخل اسم الخدمة بالعربية وسعرًا صحيحًا.') });
      return;
    }
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setExtras((prev) => [...prev, { id, name_ar: nameAr, name_en: nameEn, price: priceNum, active: true }]);
    setNewExtraNameAr('');
    setNewExtraNameEn('');
    setNewExtraPrice('');
  };

  const updateExtra = (id, patch) => setExtras((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const deleteExtra = (id) => setExtras((prev) => prev.filter((item) => item.id !== id));

  const saveExtras = async () => {
    if (!user?.uid) return;
    try {
      await updateDoc(doc(db, 'doctors', user.uid), { extraServices: extras, updatedAt: new Date().toISOString() });
      snackSuccess(t('Extra services saved', 'تم حفظ الخدمات الإضافية'));
    } catch (error) {
      snackError(error, t('Failed to save extra services', 'تعذر حفظ الخدمات الإضافية'));
    }
  };

  const exportCsv = (list, filename) => {
    const header = [
      t('Date', 'التاريخ'), t('Time', 'الوقت'), t('Patient', 'المريض'), t('Phone', 'الهاتف'),
      t('Status', 'الحالة'), t('Amount', 'المبلغ'), t('Paid', 'المدفوع'), t('Balance', 'المتبقي'),
      t('Clinic', 'العيادة'), t('Service', 'الخدمة'),
    ];
    const lines = list.map((row) => [
      row._dt ? row._dt.toISOString().slice(0, 10) : '',
      row.time || (row._dt ? row._dt.toTimeString().slice(0, 5) : ''),
      row.patientName || row.name || '',
      row.patientPhone || row.patientMobile || row.phone || '',
      row._status || row.status || '',
      amountOf(row) || '',
      receivedOf(row) || '',
      balanceOf(row) || '',
      row.clinicName || row.clinicId || '',
      row.procedure || row.service || row.serviceName || '',
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([`\uFEFF${[header.join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    snackSuccess(t('CSV downloaded', 'تم تحميل ملف CSV'));
  };

  const shareSummary = async () => {
    const lines = [
      t('Clinic summary', 'ملخص العيادة'),
      `${t('Window', 'الفترة')}: ${range ? `${range} ${t('days', 'يوم')}` : t('All time', 'كل التاريخ')}`,
      `${t('Visits', 'الزيارات')}: ${formatNum(analytics.range.current.total)}`,
      `${t('Completed', 'المكتمل')}: ${formatNum(analytics.range.current.completed)}`,
      `${t('Patients', 'المرضى')}: ${formatNum(analytics.range.current.seen)}`,
      `${t('Missed', 'الغياب')}: ${formatNum(analytics.range.current.missed)}`,
      `${t('Collected', 'المحصّل')}: ${money(analytics.range.current.collected)}`,
      `${t('Outstanding', 'المتأخرات')}: ${money(analytics.outstanding)}`,
      `${t('Completion rate', 'معدل الإتمام')}: ${analytics.completionRate}%`,
    ].join('\n');
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: t('Clinic summary', 'ملخص العيادة'), text: lines });
      } else if (navigator?.clipboard) {
        await navigator.clipboard.writeText(lines);
        snackSuccess(t('Summary copied', 'تم نسخ الملخص'));
      }
    } catch {
      /* user cancelled */
    }
  };

  const printReport = React.useCallback((days) => {
    if (typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=900,height=1200');
    if (!win) {
      setSnack({ open: true, severity: 'warning', message: t('Enable popups to generate the report', 'فعّل النوافذ المنبثقة لتوليد التقرير') });
      return;
    }
    const stats = days === range ? analytics : buildClinicAnalytics(scopedRows, { clinics: doctor?.clinics || [], rangeDays: days });
    const current = stats.range.current;
    const rows = [
      [t('Visits', 'الزيارات'), formatNum(current.total)],
      [t('Completed', 'المكتمل'), formatNum(current.completed)],
      [t('Unique patients', 'المرضى الفريدون'), formatNum(current.seen)],
      [t('Missed / cancelled', 'الغياب/الإلغاء'), formatNum(current.missed)],
      [t('Completion rate', 'معدل الإتمام'), `${stats.completionRate}%`],
      [t('Collected', 'التحصيل'), money(current.collected)],
      [t('Outstanding', 'المتأخرات'), money(stats.outstanding)],
      [t('Goal progress', 'تقدم الهدف'), `${goalPercent}%`],
    ];
    const statCards = rows.map(([label, value]) => `<div class="card"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`).join('');
    const funnelRowsHtml = [
      [t('Booked', 'محجوز'), stats.funnel.booked],
      [t('Confirmed', 'مؤكد'), stats.funnel.confirmed],
      [t('Attended', 'حضر'), stats.funnel.attended],
      [t('Paid', 'دفع'), stats.funnel.paid],
    ].map(([label, value]) => `<tr><td>${label}</td><td>${formatNum(value)}</td></tr>`).join('');
    const actions = insights.map((insight) => `<li><strong>${insight.title}</strong><br/>${insight.body}</li>`).join('');
    const html = `<!doctype html><html lang="${isArabic ? 'ar' : 'en'}" dir="${isArabic ? 'rtl' : 'ltr'}"><head><meta charset="utf-8" />
      <title>${t('Clinic report', 'تقرير العيادة')}</title>
      <style>
        *{box-sizing:border-box}body{font-family:'Segoe UI',Tahoma,sans-serif;margin:0;padding:32px;background:#f7f9fb;color:#0f172a}
        h1{margin:0 0 4px;font-size:26px}h2{margin:24px 0 8px;font-size:18px}p{margin:4px 0 12px;color:#475569}
        .badge{display:inline-block;padding:4px 10px;border-radius:999px;border:1px solid #2563eb;color:#2563eb;font-weight:600;font-size:12px}
        .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:20px 0}
        .card{background:#fff;border-radius:12px;padding:14px;border:1px solid #e2e8f0}
        .stat-label{font-size:12px;color:#64748b;margin-bottom:6px}.stat-value{font-size:18px;font-weight:800}
        table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden}
        th,td{padding:9px 12px;border-bottom:1px solid #eef2f6;text-align:${isArabic ? 'right' : 'left'};font-size:13px}
        ul{padding-${isArabic ? 'right' : 'left'}:18px}li{margin:8px 0;line-height:1.5}
        .footer{margin-top:32px;font-size:12px;color:#94a3b8}
      </style></head><body>
      <div class="badge">${t('Live data', 'بيانات لحظية')}</div>
      <h1>${t('Clinic report', 'تقرير العيادة')}</h1>
      <p>${days === 7 ? t('Weekly report', 'تقرير أسبوعي') : `${days} ${t('days', 'يوم')}`} · ${new Date().toLocaleDateString(isArabic ? 'ar-EG' : 'en-GB')}${clinicFilter ? ` · ${doctor?.clinics?.find((c) => String(c.id) === clinicFilter)?.name_ar || clinicFilter}` : ''}</p>
      <div class="stats">${statCards}</div>
      <h2>${t('Conversion funnel', 'قمع التحويل')}</h2>
      <table><thead><tr><th>${t('Step', 'الخطوة')}</th><th>${t('Count', 'العدد')}</th></tr></thead><tbody>${funnelRowsHtml}</tbody></table>
      <h2>${t('What to act on', 'إيه اللي محتاج تصرّف')}</h2><ul>${actions || `<li>${t('No urgent actions.', 'لا توجد خطوات عاجلة.')}</li>`}</ul>
      <div class="footer">${t('Auto-generated from the clinic command center', 'تم الإنشاء تلقائيًا من مركز قيادة العيادة')}</div>
      <script>setTimeout(()=>window.print(),250)</script></body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
  }, [analytics, clinicFilter, doctor, formatNum, goalPercent, insights, isArabic, money, range, scopedRows, t]);

  /* ---- filter bar ---- */
  const clinicOptions = React.useMemo(() => {
    const map = new Map();
    (doctor?.clinics || []).forEach((clinic) => {
      if (clinic?.id) map.set(String(clinic.id), clinic.name_ar || clinic.name || clinic.name_en || String(clinic.id));
    });
    rows.forEach((row) => {
      const id = row.clinicId == null ? '' : String(row.clinicId);
      if (id && !map.has(id)) map.set(id, row.clinicName || id);
    });
    return Array.from(map, ([id, label]) => ({ id, label }));
  }, [doctor, rows]);

  const filterBar = (
    <Paper
      elevation={0}
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 20,
        p: 1.25,
        mb: 2,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: (t2) => alpha(t2.palette.background.paper, 0.92),
        backdropFilter: 'blur(12px)',
      }}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.25} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent="space-between">
        <Box sx={{ display: 'flex', gap: 0.5, overflowX: 'auto', p: 0.5, borderRadius: 999, bgcolor: 'action.hover', '&::-webkit-scrollbar': { display: 'none' } }}>
          {RANGES.map((option) => {
            const active = range === option.value;
            return (
              <Button
                key={option.value}
                size="small"
                onClick={() => selectRange(option.value)}
                sx={{
                  flexShrink: 0,
                  borderRadius: 999,
                  px: 1.75,
                  py: 0.5,
                  minWidth: 0,
                  fontWeight: 800,
                  color: active ? 'primary.contrastText' : 'text.secondary',
                  bgcolor: active ? 'primary.main' : 'transparent',
                  '&:hover': { bgcolor: active ? 'primary.dark' : 'action.selected' },
                }}
              >
                {isArabic ? option.ar : option.en}
              </Button>
            );
          })}
        </Box>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          {clinicOptions.length > 1 && (
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel id="clinic-filter-label">{t('Clinic', 'العيادة')}</InputLabel>
              <Select
                labelId="clinic-filter-label"
                label={t('Clinic', 'العيادة')}
                value={clinicFilter}
                onChange={(event) => selectClinic(event.target.value)}
              >
                <MenuItem value="">{t('All clinics', 'كل العيادات')}</MenuItem>
                {clinicOptions.map((option) => (
                  <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          <Button
            size="small"
            variant={compare ? 'contained' : 'outlined'}
            startIcon={compare ? <CheckCircleIcon /> : <RepeatIcon />}
            onClick={() => toggleCompare(!compare)}
            sx={{ borderRadius: 999, flexShrink: 0 }}
          >
            {t('Compare', 'قارن')}
          </Button>
          <Tooltip title={t('Refresh', 'تحديث')}>
            <IconButton size="small" onClick={() => setReload((value) => value + 1)}><RefreshIcon fontSize="small" /></IconButton>
          </Tooltip>
        </Stack>
      </Stack>
    </Paper>
  );

  const loadingSkeleton = <PageSkeleton />;

  /* ---------------- render ---------------- */
  return (
    <AppLayout>
      <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ textAlign: isArabic ? 'right' : 'left' }}>
        <Container disableGutters maxWidth="lg">
          {/* Header */}
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" spacing={1.5} sx={{ mb: 2 }}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <IconButton component={Link} href={withLang('/')} size="small" sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }}>
                <ArrowBackIcon />
              </IconButton>
              <Box>
                <Typography variant="h5" fontWeight={800}>
                  {t('Clinic command center', 'مركز قيادة العيادة')}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {range
                    ? t(`Last ${range} days`, `آخر ${range} يومًا`)
                    : t('All history', 'كل التاريخ')}
                  {' · '}
                  {t('every number opens its list', 'كل رقم يفتح قائمته')}
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportCsv(scopedRows, `clinic-appointments-${new Date().toISOString().slice(0, 10)}.csv`)}>
                CSV
              </Button>
              <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => printReport(range)}>
                PDF
              </Button>
              <Button size="small" variant="outlined" onClick={() => printReport(7)}>
                {t('Weekly', 'أسبوعي')}
              </Button>
              <Button size="small" variant="contained" startIcon={<InsightsIcon />} onClick={shareSummary}>
                {t('Share', 'مشاركة')}
              </Button>
            </Stack>
          </Stack>

          {/* Segmented tabs */}
          <Box sx={{ mb: 2, p: 0.5, borderRadius: 3, bgcolor: 'action.hover', display: 'flex', gap: 0.5, overflowX: 'auto' }}>
            {TABS.map((item) => {
              const active = tab === item.value;
              return (
                <Button
                  key={item.value}
                  onClick={() => selectTab(item.value)}
                  sx={{
                    flex: { xs: '0 0 auto', md: 1 },
                    borderRadius: 2.5,
                    py: 0.75,
                    fontWeight: 800,
                    color: active ? 'primary.main' : 'text.secondary',
                    bgcolor: active ? 'background.paper' : 'transparent',
                    boxShadow: active ? 1 : 0,
                    '&:hover': { bgcolor: active ? 'background.paper' : 'action.selected' },
                  }}
                >
                  {isArabic ? item.ar : item.en}
                </Button>
              );
            })}
          </Box>

          {filterBar}

          {loading ? loadingSkeleton : (
            <>
              {/* ---------------- TODAY ---------------- */}
              {tab === 'today' && (
                <Stack spacing={2}>
                  <Box
                    sx={{
                      display: 'flex',
                      gap: 1.5,
                      overflowX: { xs: 'auto', md: 'visible' },
                      pb: { xs: 1, md: 0 },
                      '& > *': { minWidth: { xs: 168, md: 0 }, flex: { md: 1 } },
                      '&::-webkit-scrollbar': { display: 'none' },
                    }}
                  >
                    <KpiCard icon={<CalendarTodayIcon fontSize="small" />} label={t("Today's appointments", 'مواعيد النهاردة')}
                      value={formatNum(analytics.today.total)} color="primary"
                      hint={t(`${analytics.today.upcoming} upcoming`, `${analytics.today.upcoming} قادم`)}
                      onClick={() => openDrill(t("Today's appointments", 'مواعيد اليوم'), analytics.today.rows.map((row) => mapAppointment(row)))} />
                    <KpiCard icon={<AccessTimeIcon fontSize="small" />} label={t('Waiting now', 'في الانتظار')}
                      value={formatNum(analytics.today.waiting)} color="warning"
                      onClick={() => openDrill(t('Waiting now', 'في الانتظار'), analytics.today.rows
                        .filter((row) => row.queueStatus === 'waiting' || row.queueStatus === 'in_room')
                        .map((row) => mapAppointment(row)))} />
                    <KpiCard icon={<CheckCircleIcon fontSize="small" />} label={t('Seen today', 'تم الكشف')}
                      value={formatNum(analytics.today.completed)} color="success"
                      onClick={() => openDrill(t('Seen today', 'تم الكشف'), analytics.today.rows
                        .filter((row) => row._status === 'completed')
                        .map((row) => mapAppointment(row)))} />
                    <KpiCard icon={<PaidIcon fontSize="small" />} label={t('Collected today', 'محصّل اليوم')}
                      value={money(analytics.today.collected)} color="info"
                      onClick={() => openDrill(t('Collected today', 'محصّل اليوم'), analytics.today.rows
                        .filter((row) => receivedOf(row) > 0)
                        .map((row) => mapAppointment(row, { _balance: 0, _note: money(receivedOf(row)) })))} />
                    <KpiCard icon={<EventBusyIcon fontSize="small" />} label={t('Outstanding (all time)', 'كل المتأخرات')}
                      value={money(analytics.outstanding)} color="error"
                      hint={t('Tap to chase every balance', 'اضغط لمتابعة كل مبلغ متأخر')}
                      onClick={() => openDrill(t('Outstanding balances', 'المبالغ المتأخرة'), scopedRows
                        .filter((row) => (row._status === 'completed' || row.queueStatus === 'done') && balanceOf(row) > 0)
                        .map((row) => mapAppointment(row, {
                          _balance: balanceOf(row),
                          _message: isArabic
                            ? `مرحبًا ${row.patientName || ''}، تذكير بوجود مبلغ متبقٍ ${money(balanceOf(row))} على زيارتك. شكرًا لك.`
                            : `Hello ${row.patientName || ''}, a friendly reminder that ${money(balanceOf(row))} remains on your visit. Thank you.`,
                        })))} />
                  </Box>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={7}>
                      <SurfaceCard
                        title={t("Today's schedule", 'جدول اليوم')}
                        subtitle={t('Sorted by time · tap WhatsApp to remind a patient', 'مرتب بالوقت · اضغط واتساب لتذكير المريض')}
                        icon={<CalendarTodayIcon fontSize="small" />}
                        action={<Button size="small" component={Link} href={withLang('/appointments')}>{t('Open', 'فتح')}</Button>}
                      >
                        {!analytics.today.rows.length ? (
                          <Typography color="text.secondary" align="center" sx={{ py: 4 }}>{t('No appointments booked today.', 'لا توجد مواعيد اليوم.')}</Typography>
                        ) : (
                          <Stack divider={<Divider flexItem />} spacing={1}>
                            {analytics.today.rows.slice(0, 9).map((row) => {
                              const link = waLink(row.patientPhone || row.patientMobile, t(
                                `Hello ${row.patientName || ''}, a reminder about your appointment today at ${row.time || ''}.`,
                                `مرحبًا ${row.patientName || ''}، تذكير بموعدك اليوم الساعة ${row.time || ''}.`,
                              ));
                              return (
                                <Stack key={row.id} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                                    <Box sx={{ width: 48, textAlign: 'center', flexShrink: 0 }}>
                                      <Typography variant="body2" fontWeight={900}>{row.time || '—'}</Typography>
                                    </Box>
                                    <Box sx={{ minWidth: 0 }}>
                                      <Typography variant="body2" fontWeight={700} noWrap>{row.patientName || '—'}</Typography>
                                      <Typography variant="caption" color="text.secondary">
                                        {row.clinicId ? t('Clinic visit', 'زيارة عيادة') : t('Checkup', 'كشف')}
                                        {row.queueStatus ? ` · ${row.queueStatus}` : ''}
                                      </Typography>
                                    </Box>
                                  </Stack>
                                  <Stack direction="row" spacing={0.5} alignItems="center">
                                    <StatusChip status={row._status} isArabic={isArabic} />
                                    {link && (
                                      <IconButton size="small" color="success" component="a" href={link} target="_blank" rel="noreferrer">
                                        <WhatsAppIcon fontSize="small" />
                                      </IconButton>
                                    )}
                                  </Stack>
                                </Stack>
                              );
                            })}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={5}>
                      <SurfaceCard
                        title={t('Monthly goal', 'هدف الشهر')}
                        subtitle={monthlyGoal.source === 'auto' ? t('Auto target: last month + 10%', 'هدف تلقائي: الشهر الماضي + ١٠٪') : t('Target from your profile', 'هدف محفوظ في ملفك')}
                        icon={<TrendingUpIcon fontSize="small" />}
                      >
                        <Stack direction="row" spacing={2} alignItems="center">
                          <ProgressRing value={goalPercent} size={116} thickness={13} color={goalPercent >= 100 ? theme.palette.success.main : theme.palette.primary.main} label={t('of target', 'من الهدف')} />
                          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" color="text.secondary">{t('Collected this month', 'المحصّل هذا الشهر')}</Typography>
                            <Typography variant="h6" fontWeight={900}>{money(analytics.month.collected)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Target', 'الهدف')}: {money(monthlyGoal.target)}</Typography>
                            <Typography variant="caption" color={goalPercent >= 100 ? 'success.main' : 'text.secondary'}>
                              {goalPercent >= 100
                                ? t('Target reached. Great month!', 'تم تحقيق الهدف. شهر ممتاز!')
                                : t(`${money(Math.max(0, monthlyGoal.target - analytics.month.collected))} to go`, `متبقي ${money(Math.max(0, monthlyGoal.target - analytics.month.collected))}`)}
                            </Typography>
                          </Stack>
                        </Stack>
                        <Divider sx={{ my: 1.5 }} />
                        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                          <Box>
                            <Typography variant="caption" color="text.secondary">
                              {t(`Day ${pace.dayOfMonth} of ${pace.daysInMonth}`, `يوم ${pace.dayOfMonth} من ${pace.daysInMonth}`)}
                            </Typography>
                            <Typography variant="body2" fontWeight={800} color={pace.projected >= 100 ? 'success.main' : 'warning.main'}>
                              {t(`At this pace you close at ${pace.projected}%`, `بالسرعة دي هتخلص الشهر على ${pace.projected}%`)}
                            </Typography>
                          </Box>
                          <TrendChip value={pace.projected - 100} invert />
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard
                        title={t('No-show risk', 'خطر الغياب')}
                        subtitle={t('Next appointments that need a confirmation', 'المواعيد القادمة التي تحتاج تأكيدًا')}
                        icon={<WarningAmberIcon fontSize="small" />}
                        action={<Chip size="small" color={analytics.risk.length ? 'warning' : 'success'} label={formatNum(analytics.risk.length)} />}
                      >
                        {!analytics.risk.length ? (
                          <Stack alignItems="center" spacing={1} sx={{ py: 4 }}>
                            <CheckCircleIcon color="success" />
                            <Typography color="text.secondary">{t('All upcoming visits look confirmed.', 'كل المواعيد القادمة تبدو مؤكدة.')}</Typography>
                          </Stack>
                        ) : (
                          <Stack spacing={1}>
                            {analytics.risk.slice(0, 5).map((row) => {
                              const link = waLink(row.phone, isArabic
                                ? `مرحبًا ${row.name || ''}، موعدك في ${shortDate.format(row.when)} لسه محتاج تأكيد. من فضلك رد علينا.`
                                : `Hello ${row.name || ''}, your appointment on ${shortDate.format(row.when)} is still unconfirmed. Please reply.`);
                              return (
                                <Stack key={row.id} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                  <Box sx={{ minWidth: 0 }}>
                                    <Typography variant="body2" fontWeight={700} noWrap>{row.name || '—'}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                      {shortDate.format(row.when)} · {t(`${row.days} days away`, `بعد ${row.days} يوم`)} · {t('risk', 'خطورة')} {row.score}
                                    </Typography>
                                  </Box>
                                  <Stack direction="row" spacing={0.5}>
                                    <IconButton size="small" color="success" component="a" href={link || undefined} target="_blank" rel="noreferrer" disabled={!link}>
                                      <WhatsAppIcon fontSize="small" />
                                    </IconButton>
                                    <Button size="small" onClick={() => openDrill(t('Appointments at risk', 'مواعيد معرّضة للغياب'), riskRows)}>
                                      {t('All', 'الكل')}
                                    </Button>
                                  </Stack>
                                </Stack>
                              );
                            })}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard title={t('Next best actions', 'أفضل خطوات تالية')} icon={<InsightsIcon fontSize="small" />}>
                        {!insights.length ? (
                          <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No urgent actions. Keep it up!', 'لا توجد خطوات عاجلة. استمر!')}</Typography>
                        ) : (
                          <Stack spacing={1}>
                            {insights.slice(0, 3).map((insight) => (
                              <Paper key={insight.key} variant="outlined" sx={{ p: 1.25, borderRadius: 2.5, borderColor: `${insight.tone}.main`, borderInlineStartWidth: 4 }}>
                                <Typography variant="body2" fontWeight={800}>{insight.title}</Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>{insight.body}</Typography>
                                {insight.onClick ? (
                                  <Button size="small" variant="contained" onClick={insight.onClick}>{insight.action}</Button>
                                ) : (
                                  <Button size="small" variant="contained" component={Link} href={withLang(insight.href)}>{insight.action}</Button>
                                )}
                              </Paper>
                            ))}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                  </Grid>
                </Stack>
              )}

              {/* ---------------- PERFORMANCE ---------------- */}
              {tab === 'performance' && (
                <Stack spacing={2}>
                  <Grid container spacing={2}>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<CalendarTodayIcon fontSize="small" />} label={t('Visits', 'الزيارات')}
                        value={formatNum(analytics.range.current.total)} color="primary"
                        trend={compare ? analytics.range.growth?.total : undefined}
                        spark={analytics.range.series.map((point) => point.count)}
                        onClick={() => openDrill(t('All visits in range', 'كل الزيارات في الفترة'), scopedRows.map((row) => mapAppointment(row)))} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<CheckCircleIcon fontSize="small" />} label={t('Completed', 'مكتمل')}
                        value={formatNum(analytics.range.current.completed)} color="success"
                        trend={compare ? analytics.range.growth?.completed : undefined}
                        spark={analytics.range.series.map((point) => point.completed)}
                        onClick={() => openDrill(t('Completed visits', 'الزيارات المكتملة'), scopedRows.filter((row) => row._status === 'completed').map((row) => mapAppointment(row)))} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<PeopleIcon fontSize="small" />} label={t('Unique patients', 'مرضى فريدون')}
                        value={formatNum(analytics.range.current.seen)} color="info"
                        trend={compare ? analytics.range.growth?.seen : undefined}
                        onClick={() => openDrill(t('Patients seen', 'المرضى الذين تم كشفهم'), scopedRows.filter((row) => row._status === 'completed').map((row) => mapAppointment(row)))} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<EventBusyIcon fontSize="small" />} label={t('Missed / cancelled', 'غياب/إلغاء')}
                        value={formatNum(analytics.range.current.missed)} color="warning"
                        trend={compare ? analytics.range.growth?.missed : undefined} invertTrend
                        onClick={() => openDrill(t('Missed and cancelled', 'الغياب والإلغاء'), scopedRows.filter((row) => ['cancelled', 'no_show'].includes(row._status)).map((row) => mapAppointment(row)))} />
                    </Grid>
                  </Grid>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={7}>
                      <SurfaceCard title={t('Conversion funnel', 'قمع التحويل')} subtitle={t('This month · where patients leak between booking and payment', 'هذا الشهر · أين يتسرب المرضى بين الحجز والدفع')} icon={<QueryStatsIcon fontSize="small" />}>
                        <FunnelBars
                          rtl={isArabic}
                          steps={[
                            { key: 'booked', label: t('Booked', 'محجوز'), value: analytics.funnel.booked, color: theme.palette.primary.main },
                            { key: 'confirmed', label: t('Confirmed', 'مؤكد'), value: analytics.funnel.confirmed, color: theme.palette.info.main },
                            { key: 'attended', label: t('Attended', 'حضر'), value: analytics.funnel.attended, color: theme.palette.success.main },
                            { key: 'paid', label: t('Paid', 'دفع'), value: analytics.funnel.paid, color: theme.palette.secondary.main },
                            { key: 'fully', label: t('Fully paid', 'سدد بالكامل'), value: analytics.funnel.fullyPaid, color: theme.palette.success.dark },
                          ]}
                        />
                        <Divider sx={{ my: 2 }} />
                        <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap>
                          <Box>
                            <Typography variant="h6" fontWeight={900}>{analytics.completionRate}%</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Completion rate', 'معدل الإتمام')}</Typography>
                          </Box>
                          <Box>
                            <Typography variant="h6" fontWeight={900}>{analytics.missRate}%</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Missed rate', 'نسبة الغياب')}</Typography>
                          </Box>
                          <Box>
                            <Typography variant="h6" fontWeight={900}>{formatNum(analytics.month.seen)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Patients seen', 'مرضى تم كشفهم')}</Typography>
                          </Box>
                        </Stack>
                        <Stack direction="row" spacing={0.5} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap>
                          {[
                            ['booked', t('Booked list', 'قائمة المحجوز')],
                            ['confirmed', t('Confirmed list', 'قائمة المؤكد')],
                            ['attended', t('Attended list', 'قائمة الحضور')],
                            ['paid', t('Paid list', 'قائمة الدفع')],
                          ].map(([key, label]) => (
                            <Button key={key} size="small" onClick={() => openDrill(label, funnelRows(key))}>{label}</Button>
                          ))}
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={5}>
                      <SurfaceCard title={t('Status mix', 'توزيع الحالات')} subtitle={t('This month', 'هذا الشهر')} icon={<InsightsIcon fontSize="small" />}>
                        <Stack direction="row" spacing={2} alignItems="center">
                          <Donut
                            segments={statusSegments}
                            centerValue={formatNum(analytics.month.total)}
                            centerLabel={t('visits', 'زيارة')}
                          />
                          <Stack spacing={0.75} sx={{ flex: 1 }}>
                            {statusSegments.map((segment) => (
                              <Stack key={segment.key} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                <Stack direction="row" spacing={0.75} alignItems="center">
                                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: segment.color }} />
                                  <Typography variant="caption" color="text.secondary">{segment.label}</Typography>
                                </Stack>
                                <Typography variant="caption" fontWeight={800}>{formatNum(segment.value)}</Typography>
                              </Stack>
                            ))}
                          </Stack>
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <SurfaceCard
                    title={t('When is the clinic busiest?', 'متى تكون العيادة أكثر ازدحامًا؟')}
                    subtitle={t('Booked visits over the last 90 days · tap any cell for its list', 'الزيارات المحجوزة خلال آخر ٩٠ يومًا · اضغط أي خلية لقائمتها')}
                    icon={<AccessTimeIcon fontSize="small" />}
                    action={<Chip size="small" color="primary" variant="outlined" label={t(`Peak: ${analytics.busiestHour}:00`, `الذروة: ${analytics.busiestHour}:00`)} />}
                  >
                    <Box sx={{ overflowX: 'auto' }}>
                      <Heatmap
                        matrix={analytics.heat.matrix}
                        hours={analytics.heat.hours}
                        dayLabels={isArabic ? DAY_LABELS_AR : DAY_LABELS_EN}
                        rtl={isArabic}
                        lessLabel={t('Less', 'أقل')}
                        moreLabel={t('More', 'أكثر')}
                        onCellClick={({ dayIndex, hour }) => openDrill(
                          `${(isArabic ? DAY_LABELS_AR : DAY_LABELS_EN)[dayIndex]} ${hour}:00`,
                          heatRows(dayIndex, hour),
                          t('Last 90 days', 'آخر ٩٠ يومًا'),
                        )}
                      />
                    </Box>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2 }}>
                      <Typography variant="body2" color="text.secondary">
                        {t(
                          `Busiest day: ${(isArabic ? DAY_LABELS_AR : DAY_LABELS_EN)[analytics.busiestDayIndex]} (${analytics.bestDayCount} visits).`,
                          `أكثر يوم: ${DAY_LABELS_AR[analytics.busiestDayIndex]} (${analytics.bestDayCount} زيارة).`,
                        )}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t(
                          `Quietest: ${(isArabic ? DAY_LABELS_AR : DAY_LABELS_EN)[analytics.slowestDayIndex]} (${analytics.worstDayCount}). Promote it.`,
                          `الأهدأ: ${DAY_LABELS_AR[analytics.slowestDayIndex]} (${analytics.worstDayCount}). روّج له.`,
                        )}
                      </Typography>
                    </Stack>
                  </SurfaceCard>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard title={t('Best & worst days', 'أفضل وأسوأ الأيام')} subtitle={t('Last 90 days', 'آخر ٩٠ يومًا')} icon={<TrendingUpIcon fontSize="small" />}>
                        <Stack spacing={1}>
                          {analytics.heat.days
                            .map((count, index) => ({ count, index, label: (isArabic ? DAY_LABELS_AR : DAY_LABELS_EN)[index] }))
                            .sort((a, b) => b.count - a.count)
                            .map((day, index) => {
                              const max = Math.max(1, ...analytics.heat.days);
                              return (
                                <Box key={day.index}>
                                  <Stack direction="row" justifyContent="space-between">
                                    <Stack direction="row" spacing={0.75} alignItems="center">
                                      <Typography variant="body2" fontWeight={700}>{day.label}</Typography>
                                      {index === 0 && <Chip size="small" color="success" label={t('Best', 'الأفضل')} />}
                                      {index === analytics.heat.days.length - 1 && <Chip size="small" color="warning" label={t('Quietest', 'الأهدأ')} />}
                                    </Stack>
                                    <Typography variant="caption" fontWeight={800}>{day.count}</Typography>
                                  </Stack>
                                  <LinearProgress variant="determinate" value={(day.count / max) * 100} color={index === 0 ? 'success' : 'primary'} sx={{ height: 6, borderRadius: 999, mt: 0.5 }} />
                                </Box>
                              );
                            })}
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard title={t('Top patients', 'أكثر المرضى')} subtitle={t('By completed visits', 'حسب الزيارات المكتملة')} icon={<PeopleIcon fontSize="small" />}>
                        {!analytics.topPatients.length ? (
                          <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No completed visits yet.', 'لا توجد زيارات مكتملة بعد.')}</Typography>
                        ) : (
                          <Stack spacing={1}>
                            {analytics.topPatients.map((patient, index) => (
                              <Stack key={patient.key} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                                  <Box sx={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'primary.50', color: 'primary.main', fontSize: 13, fontWeight: 800 }}>{index + 1}</Box>
                                  <Box sx={{ minWidth: 0 }}>
                                    <Typography variant="body2" fontWeight={700} noWrap>{patient.name || '—'}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                      {t(`${patient.visits} visits`, `${patient.visits} زيارة`)} · {money(patient.collected)}
                                    </Typography>
                                  </Box>
                                </Stack>
                                <Button size="small" onClick={() => openDrill(patient.name || t('Patient', 'مريض'),
                                  scopedRows.filter((row) => String(row.patientId || row.patientUID || row.patientName) === String(patient.key)).map((row) => mapAppointment(row)))}>
                                  {t('History', 'السجل')}
                                </Button>
                              </Stack>
                            ))}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                  </Grid>
                </Stack>
              )}

              {/* ---------------- MONEY ---------------- */}
              {tab === 'money' && (
                <Stack spacing={2}>
                  <Grid container spacing={2}>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<PaidIcon fontSize="small" />} label={t('Collected', 'محصّل')}
                        value={financeMoney(finance.collected, isArabic)} color="success"
                        trend={compare ? analytics.range.growth?.collected : undefined}
                        spark={analytics.range.series.map((point) => point.collected)}
                        onClick={() => openDrill(t('Collected payments', 'المدفوعات المحصّلة'),
                          scopedRows.filter((row) => receivedOf(row) > 0).map((row) => mapAppointment(row, { _note: money(receivedOf(row)) })))} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<AttachMoneyIcon fontSize="small" />} label={t('Outstanding', 'متأخرات')}
                        value={financeMoney(finance.outstanding, isArabic)} color="warning"
                        hint={t('Attended visits with a balance', 'زيارات حضرت ولم تُسدد بالكامل')}
                        onClick={() => openDrill(t('Outstanding balances', 'المبالغ المتأخرة'),
                          scopedRows.filter((row) => (row._status === 'completed' || row.queueStatus === 'done') && balanceOf(row) > 0)
                            .map((row) => mapAppointment(row, { _balance: balanceOf(row) })))} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<QueryStatsIcon fontSize="small" />} label={t('Average ticket', 'متوسط الفاتورة')}
                        value={financeMoney(finance.visits ? finance.booked / finance.visits : 0, isArabic)} color="info"
                        hint={t(`${finance.visits} priced visits`, `${finance.visits} زيارة مسعّرة`)} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <KpiCard icon={<CalendarTodayIcon fontSize="small" />} label={t('Visits', 'زيارات')}
                        value={formatNum(finance.visits)} color="primary"
                        trend={compare ? analytics.range.growth?.total : undefined} />
                    </Grid>
                  </Grid>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={8}>
                      <SurfaceCard
                        title={t('Collections trend', 'اتجاه التحصيل')}
                        subtitle={t('Selected window', 'الفترة المحددة')}
                        icon={<TrendingUpIcon fontSize="small" />}
                        action={<Button size="small" component={Link} href={withLang('/finance/daily')} endIcon={<OpenInNewIcon fontSize="small" />}>{t('Finance report', 'التقرير المالي')}</Button>}
                      >
                        <MiniBars values={analytics.range.series.map((point) => point.collected)} color={theme.palette.success.main} height={100} />
                        <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
                          <Typography variant="caption" color="text.secondary">{shortDate.format(analytics.range.from)}</Typography>
                          <Typography variant="caption" color="text.secondary">{t('Today', 'اليوم')}</Typography>
                        </Stack>
                        <Divider sx={{ my: 2 }} />
                        <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap>
                          <Box>
                            <Typography variant="subtitle1" fontWeight={900}>{financeMoney(finance.collected, isArabic)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Collected', 'محصّل')}</Typography>
                          </Box>
                          <Box>
                            <Typography variant="subtitle1" fontWeight={900}>{financeMoney(finance.booked, isArabic)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Booked value', 'قيمة الحجوزات')}</Typography>
                          </Box>
                          <Box>
                            <Typography variant="subtitle1" fontWeight={900}>{financeMoney(finance.extraFees, isArabic)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Extra fees', 'رسوم إضافية')}</Typography>
                          </Box>
                          <Box>
                            <Typography variant="subtitle1" fontWeight={900}>{formatNum(finance.untrackedCount)}</Typography>
                            <Typography variant="caption" color="text.secondary">{t('Untracked payments', 'بدون حالة دفع')}</Typography>
                          </Box>
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <SurfaceCard title={t('Outstanding ageing', 'أعمار المتأخرات')} icon={<EventBusyIcon fontSize="small" />} subtitle={t('Tap a bucket to chase it', 'اضغط الشريحة للمتابعة')}>
                        <Stack spacing={1.25}>
                          {[
                            { label: t('0–7 days', '٠–٧ أيام'), value: finance.aging[0] },
                            { label: t('8–30 days', '٨–٣٠ يومًا'), value: finance.aging[1] },
                            { label: t('31–90 days', '٣١–٩٠ يومًا'), value: finance.aging[2] },
                            { label: t('90+ days', 'أكثر من ٩٠ يومًا'), value: finance.aging[3] },
                          ].map((bucket, index) => {
                            const max = Math.max(...finance.aging, 1);
                            return (
                              <Box
                                key={bucket.label}
                                role="button"
                                tabIndex={0}
                                onClick={() => openDrill(t('Outstanding balances', 'المبالغ المتأخرة'), agingRows(index), bucket.label)}
                                onKeyDown={(event) => { if (event.key === 'Enter') openDrill(t('Outstanding balances', 'المبالغ المتأخرة'), agingRows(index), bucket.label); }}
                                sx={{ cursor: 'pointer', borderRadius: 2, p: 0.5, mx: -0.5, '&:hover': { bgcolor: 'action.hover' } }}
                              >
                                <Stack direction="row" justifyContent="space-between">
                                  <Typography variant="caption" color="text.secondary">{bucket.label}</Typography>
                                  <Typography variant="caption" fontWeight={800}>{financeMoney(bucket.value, isArabic)}</Typography>
                                </Stack>
                                <LinearProgress
                                  variant="determinate"
                                  value={(bucket.value / max) * 100}
                                  color={bucket.value > 0 ? 'warning' : 'success'}
                                  sx={{ height: 8, borderRadius: 999, mt: 0.5 }}
                                />
                              </Box>
                            );
                          })}
                        </Stack>
                        <Button
                          fullWidth
                          size="small"
                          variant="outlined"
                          sx={{ mt: 2 }}
                          startIcon={<WhatsAppIcon />}
                          onClick={() => openDrill(t('Ask for payment', 'اطلب الدفع'), agingRows(0).concat(agingRows(1), agingRows(2), agingRows(3)))}
                        >
                          {t('Request payments', 'اطلب الدفع')}
                        </Button>
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard title={t('Top services', 'أعلى الخدمات')} subtitle={t('Selected window · by collected value', 'الفترة المحددة · حسب التحصيل')} icon={<AttachMoneyIcon fontSize="small" />}>
                        {!analytics.services.length ? (
                          <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No priced visits yet.', 'لا توجد زيارات مسعّرة بعد.')}</Typography>
                        ) : (
                          <Stack spacing={1.25}>
                            {analytics.services.slice(0, 6).map((service) => (
                              <Stack key={`${service.key}-${service.visits}`} direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography variant="body2" fontWeight={700} noWrap>{service.key}</Typography>
                                  <Typography variant="caption" color="text.secondary">{t(`${service.visits} visits`, `${service.visits} زيارة`)}</Typography>
                                </Box>
                                <Typography variant="body2" fontWeight={800}>{money(service.collected)}</Typography>
                              </Stack>
                            ))}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <SurfaceCard title={t('Never-sold extras', 'خدمات إضافية لا تُباع')} subtitle={t('In your price list, zero bookings', 'في قائمة أسعارك وبدون أي حجز')} icon={<WarningAmberIcon fontSize="small" />}>
                        {!extrasGap.length ? (
                          <Stack alignItems="center" spacing={1} sx={{ py: 3 }}>
                            <CheckCircleIcon color="success" />
                            <Typography color="text.secondary">{t('Every extra service has been sold.', 'كل خدمة إضافية تم بيعها.')}</Typography>
                          </Stack>
                        ) : (
                          <Stack spacing={1.25}>
                            {extrasGap.slice(0, 5).map((item) => (
                              <Stack key={item.id} direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography variant="body2" fontWeight={700} noWrap>{item.name}</Typography>
                                  <Typography variant="caption" color="text.secondary">{money(item.price)} · {t('suggest a bundle', 'اقترح باقة')}</Typography>
                                </Box>
                                <Button size="small" onClick={() => selectTab('settings')}>{t('Price', 'التسعير')}</Button>
                              </Stack>
                            ))}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <SurfaceCard title={t('Clinic comparison', 'مقارنة العيادات')} subtitle={t('Selected window', 'الفترة المحددة')} icon={<QueryStatsIcon fontSize="small" />}>
                    {!analytics.clinics.length ? (
                      <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No clinic data yet.', 'لا توجد بيانات عيادات بعد.')}</Typography>
                    ) : (
                      <Box sx={{ overflowX: 'auto' }}>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell>{t('Clinic', 'العيادة')}</TableCell>
                              <TableCell align="center">{t('Visits', 'زيارات')}</TableCell>
                              <TableCell align="center">{t('Completion', 'الإتمام')}</TableCell>
                              <TableCell align="center">{t('Missed', 'الغياب')}</TableCell>
                              <TableCell align="center">{t('Avg ticket', 'متوسط الفاتورة')}</TableCell>
                              <TableCell align="right">{t('Collected', 'محصّل')}</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {analytics.clinics.map((clinic) => (
                              <TableRow
                                key={clinic.id || 'default'}
                                hover
                                sx={{ cursor: 'pointer' }}
                                onClick={() => selectClinic(clinic.id)}
                              >
                                <TableCell sx={{ fontWeight: 700 }}>{clinic.name || t('Main clinic', 'العيادة')}</TableCell>
                                <TableCell align="center">{formatNum(clinic.total)}</TableCell>
                                <TableCell align="center">{clinic.rate}%</TableCell>
                                <TableCell align="center">{formatNum(clinic.missed)}</TableCell>
                                <TableCell align="center">{money(clinic.total ? clinic.collected / clinic.total : 0)}</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 800 }}>{money(clinic.collected)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </Box>
                    )}
                  </SurfaceCard>
                </Stack>
              )}

              {/* ---------------- GROWTH ---------------- */}
              {tab === 'growth' && (
                <Stack spacing={2}>
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={4}>
                      <SurfaceCard title={t('New vs returning', 'جدد × عائدون')} subtitle={t('Patients in the selected window', 'مرضى الفترة المحددة')} icon={<PersonAddIcon fontSize="small" />}>
                        <Stack direction="row" spacing={2} alignItems="center">
                          <Donut
                            segments={[
                              { key: 'new', label: t('New', 'جديد'), value: analytics.range.newPatients, color: theme.palette.primary.main },
                              { key: 'returning', label: t('Returning', 'عائد'), value: analytics.range.returningPatients, color: theme.palette.success.main },
                            ]}
                            centerValue={formatNum(analytics.range.newPatients + analytics.range.returningPatients)}
                            centerLabel={t('patients', 'مريض')}
                          />
                          <Stack spacing={1}>
                            <Stack direction="row" spacing={0.75} alignItems="center">
                              <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'primary.main' }} />
                              <Typography variant="caption">{t('New', 'جديد')} · {formatNum(analytics.range.newPatients)}</Typography>
                            </Stack>
                            <Stack direction="row" spacing={0.75} alignItems="center">
                              <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'success.main' }} />
                              <Typography variant="caption">{t('Returning', 'عائد')} · {formatNum(analytics.range.returningPatients)}</Typography>
                            </Stack>
                          </Stack>
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <SurfaceCard title={t('Retention', 'استرجاع المرضى')} subtitle={t(`No visit in ${analytics.retention.days} days`, `بدون زيارة منذ ${analytics.retention.days} يومًا`)} icon={<RepeatIcon fontSize="small" />}>
                        <Typography variant="h5" fontWeight={900}>{formatNum(analytics.retention.lostCount)}</Typography>
                        <Typography variant="caption" color="text.secondary">{t('patients overdue', 'مريض متأخر')}</Typography>
                        <Typography variant="body2" sx={{ mt: 1 }}>
                          {t('Historical value', 'قيمتهم التاريخية')}: <strong>{money(analytics.retention.lostValue)}</strong>
                        </Typography>
                        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
                          <Button size="small" variant="contained" onClick={() => openDrill(t('Patients to win back', 'مرضى للاسترجاع'), lostRows)}>
                            {t('Open list', 'افتح القائمة')}
                          </Button>
                          <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => exportCsv(analytics.retention.lost.slice(0, 500).map((patient) => ({
                            patientName: patient.name, patientPhone: patient.phone, _dt: patient.lastVisit, _status: 'completed',
                          })), 'retention.csv')}>
                            {t('Download', 'تحميل')}
                          </Button>
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <SurfaceCard title={t('Missed revenue', 'إيراد معرّض للفقد')} subtitle={t('From no-shows and cancellations this month', 'من الغياب والإلغاء هذا الشهر')} icon={<EventBusyIcon fontSize="small" />}>
                        <Typography variant="h5" fontWeight={900}>{formatNum(analytics.month.missed)}</Typography>
                        <Typography variant="caption" color="text.secondary">{t('appointments lost', 'موعد ضائع')}</Typography>
                        <Typography variant="body2" sx={{ mt: 1 }}>
                          {t('Miss rate', 'نسبة الغياب')}: <strong>{analytics.missRate}%</strong>
                        </Typography>
                        <Button size="small" sx={{ mt: 1.5 }} component={Link} href={withLang('/appointments')}>
                          {t('Open appointments', 'افتح المواعيد')}
                        </Button>
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <Grid container spacing={2}>
                    <Grid item xs={12} md={5}>
                      <SurfaceCard title={t('Booking sources', 'مصادر الحجز')} subtitle={t('Where appointments come from', 'من أين تأتي المواعيد')} icon={<QueryStatsIcon fontSize="small" />}>
                        {!analytics.range.sources.length ? (
                          <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No source data yet.', 'لا توجد بيانات مصادر بعد.')}</Typography>
                        ) : (
                          <Stack spacing={1.25}>
                            {analytics.range.sources.slice(0, 6).map((source) => {
                              const max = Math.max(...analytics.range.sources.map((item) => item.count), 1);
                              const label = source.key === 'direct'
                                ? t('Direct / walk-in', 'مباشر / بدون مصدر')
                                : source.key;
                              return (
                                <Box key={source.key}>
                                  <Stack direction="row" justifyContent="space-between">
                                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                                    <Typography variant="caption" fontWeight={800}>{formatNum(source.count)}</Typography>
                                  </Stack>
                                  <LinearProgress variant="determinate" value={(source.count / max) * 100} sx={{ height: 7, borderRadius: 999, mt: 0.5 }} />
                                </Box>
                              );
                            })}
                          </Stack>
                        )}
                      </SurfaceCard>
                    </Grid>
                    <Grid item xs={12} md={7}>
                      <SurfaceCard
                        title={t('Month over month', 'مقارنة الشهور')}
                        subtitle={bestMonth ? t(`Best month: ${bestMonth.label}`, `أفضل شهر: ${bestMonth.label}`) : undefined}
                        icon={<TrendingUpIcon fontSize="small" />}
                      >
                        <Stack spacing={1}>
                          {monthComparison.map((month) => {
                            const max = Math.max(...monthComparison.map((item) => item.collected), 1);
                            return (
                              <Stack key={month.key} direction="row" spacing={1.5} alignItems="center">
                                <Typography variant="caption" color="text.secondary" sx={{ width: 44, flexShrink: 0 }}>{month.label}</Typography>
                                <Box sx={{ flex: 1 }}>
                                  <LinearProgress variant="determinate" value={(month.collected / max) * 100} sx={{ height: 10, borderRadius: 999 }} color={month.key === bestMonth?.key ? 'success' : 'primary'} />
                                </Box>
                                <Typography variant="caption" fontWeight={800} sx={{ width: 84, textAlign: 'end', flexShrink: 0 }}>{money(month.collected)}</Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ width: 54, textAlign: 'end', flexShrink: 0 }}>{formatNum(month.visits)} {t('visits', 'زيارة')}</Typography>
                              </Stack>
                            );
                          })}
                        </Stack>
                      </SurfaceCard>
                    </Grid>
                  </Grid>

                  <SurfaceCard
                    title={t('Win-back list', 'قائمة الاسترجاع')}
                    subtitle={t('Sorted by historical value · one tap to WhatsApp', 'مرتبة بالقيمة التاريخية · واتساب بضغطة')}
                    icon={<RepeatIcon fontSize="small" />}
                    action={<Chip size="small" label={formatNum(analytics.retention.lostCount)} />}
                  >
                    {!analytics.retention.lost.length ? (
                      <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No overdue patients.', 'لا يوجد مرضى متأخرون.')}</Typography>
                    ) : (
                      <Stack spacing={1}>
                        {analytics.retention.lost.slice(0, 10).map((patient) => {
                          const link = waLink(patient.phone, isArabic
                            ? `مرحبًا ${patient.name || ''}، وحشتنا في العيادة. لو محتاج متابعة أو استشارة، احجز في أي وقت يناسبك.`
                            : `Hello ${patient.name || ''}, we miss you at the clinic. If you need a follow-up or a consultation, book whenever suits you.`);
                          return (
                            <Stack key={patient.key} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" fontWeight={700} noWrap>{patient.name || '—'}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {t('Last visit', 'آخر زيارة')}: {patient.lastVisit ? shortDate.format(patient.lastVisit) : '—'} · {money(patient.collected)}
                                </Typography>
                              </Box>
                              <IconButton size="small" color="success" component="a" href={link || undefined} target="_blank" rel="noreferrer" disabled={!link}>
                                <WhatsAppIcon fontSize="small" />
                              </IconButton>
                            </Stack>
                          );
                        })}
                      </Stack>
                    )}
                  </SurfaceCard>
                </Stack>
              )}

              {/* ---------------- SETTINGS ---------------- */}
              {tab === 'settings' && (
                <Stack spacing={2}>
                  <SurfaceCard
                    title={t('Report window', 'نطاق التقرير')}
                    subtitle={t('The dashboard loads a rolling 12-month window for speed.', 'اللوحة تحمّل آخر ١٢ شهرًا للسرعة.')}
                  >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent="space-between">
                      <Box>
                        <Typography variant="body2" fontWeight={700}>
                          {t('Load full history', 'تحميل كل التاريخ')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {t('Use this once for very old clinics; it makes the next load slower.', 'استخدمه مرة واحدة للعيادات القديمة؛ يجعل التحميل التالي أبطأ.')}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        {range === 0 && <Chip size="small" color="warning" label={t('All time', 'كل التاريخ')} />}
                        <Switch checked={range === 0} onChange={(event) => selectRange(event.target.checked ? 0 : 30)} />
                      </Stack>
                    </Stack>
                  </SurfaceCard>

                  <SurfaceCard title={t('Monthly target', 'هدف الشهر')} subtitle={t('Drives the progress ring and the pace projection.', 'يشغّل حلقة التقدم وتوقع سرعة الإنجاز.')} icon={<TrendingUpIcon fontSize="small" />}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }}>
                      <TextField
                        size="small"
                        label={t('Target (EGP)', 'الهدف (جنيه)')}
                        value={goalInput}
                        onChange={(event) => setGoalInput(event.target.value.replace(/[^\d]/g, ''))}
                        sx={{ maxWidth: 220 }}
                      />
                      <Button variant="contained" startIcon={<SaveIcon />} onClick={saveGoal} sx={{ borderRadius: 2 }}>
                        {t('Save target', 'حفظ الهدف')}
                      </Button>
                      <Typography variant="caption" color="text.secondary">
                        {t('Current target', 'الهدف الحالي')}: {money(monthlyGoal.target)}
                      </Typography>
                    </Stack>
                  </SurfaceCard>

                  <SurfaceCard title={t('Pricing settings', 'إعدادات التسعير')} subtitle={t('Used when a new booking is created.', 'تُستخدم عند إنشاء حجز جديد.')} icon={<AttachMoneyIcon fontSize="small" />}>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={5}>
                        <TextField
                          fullWidth
                          label={t('Examination price (new)', 'سعر الكشف (جديد)')}
                          type="number"
                          value={String(checkupPriceInput === '' || checkupPriceInput === null || checkupPriceInput === undefined ? checkupPrice ?? 0 : checkupPriceInput)}
                          onChange={(event) => setCheckupPriceInput(event.target.value)}
                          InputProps={{ startAdornment: <Typography color="text.secondary" sx={{ mx: 1 }}>EGP</Typography> }}
                        />
                      </Grid>
                      <Grid item xs={12} md={5}>
                        <TextField
                          fullWidth
                          label={t('Follow-up price', 'سعر إعادة الكشف')}
                          type="number"
                          value={String(followUpPriceInput === '' || followUpPriceInput === null || followUpPriceInput === undefined ? followUpPrice ?? 0 : followUpPriceInput)}
                          onChange={(event) => setFollowUpPriceInput(event.target.value)}
                          InputProps={{ startAdornment: <Typography color="text.secondary" sx={{ mx: 1 }}>EGP</Typography> }}
                        />
                      </Grid>
                      <Grid item xs={12} md={2} sx={{ display: 'flex', alignItems: 'stretch' }}>
                        <Button fullWidth variant="contained" startIcon={<SaveIcon />} onClick={savePrices} sx={{ borderRadius: 2 }}>
                          {t('Save', 'حفظ')}
                        </Button>
                      </Grid>
                    </Grid>
                  </SurfaceCard>

                  <SurfaceCard title={t('Extra services', 'الخدمات الإضافية')} subtitle={t('Services patients can add during booking.', 'خدمات يمكن للمريض إضافتها أثناء الحجز.')} icon={<AddIcon fontSize="small" />}>
                    <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 3, bgcolor: 'background.default', borderStyle: 'dashed' }}>
                      <Grid container spacing={1.5} alignItems="center">
                        <Grid item xs={12} md={4}>
                          <TextField label={t('Name (Arabic)', 'الاسم (عربي)')} value={newExtraNameAr} onChange={(event) => setNewExtraNameAr(event.target.value)} fullWidth size="small" />
                        </Grid>
                        <Grid item xs={12} md={4}>
                          <TextField label={t('Name (English)', 'الاسم (إنجليزي)')} value={newExtraNameEn} onChange={(event) => setNewExtraNameEn(event.target.value)} fullWidth size="small" />
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <TextField label={t('Price', 'السعر')} type="number" value={newExtraPrice} onChange={(event) => setNewExtraPrice(event.target.value)} fullWidth size="small" />
                        </Grid>
                        <Grid item xs={6} md={2}>
                          <Button startIcon={<AddIcon />} variant="contained" onClick={addExtra} fullWidth disableElevation>{t('Add', 'إضافة')}</Button>
                        </Grid>
                      </Grid>
                    </Paper>

                    {!extras.length ? (
                      <Typography color="text.secondary" align="center" sx={{ py: 3 }}>{t('No extra services yet.', 'لا توجد خدمات إضافية بعد.')}</Typography>
                    ) : (
                      <Stack spacing={1.25}>
                        {extras.map((extra) => (
                          <Paper key={extra.id} variant="outlined" sx={{ p: 1.5, borderRadius: 2.5 }}>
                            <Grid container spacing={1.5} alignItems="center">
                              <Grid item xs={12} sm={4}>
                                <TextField size="small" label={t('Name (Arabic)', 'الاسم (عربي)')} value={extra.name_ar} onChange={(event) => updateExtra(extra.id, { name_ar: event.target.value })} fullWidth variant="standard" />
                              </Grid>
                              <Grid item xs={12} sm={4}>
                                <TextField size="small" label={t('Name (English)', 'الاسم (إنجليزي)')} value={extra.name_en} onChange={(event) => updateExtra(extra.id, { name_en: event.target.value })} fullWidth variant="standard" />
                              </Grid>
                              <Grid item xs={6} sm={2}>
                                <TextField size="small" type="number" label={t('Price', 'السعر')} value={extra.price} onChange={(event) => updateExtra(extra.id, { price: Number(event.target.value) })} fullWidth variant="standard" />
                              </Grid>
                              <Grid item xs={6} sm={2}>
                                <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5}>
                                  <Switch size="small" checked={extra.active !== false} onChange={(event) => updateExtra(extra.id, { active: event.target.checked })} />
                                  <IconButton size="small" color="error" onClick={() => deleteExtra(extra.id)}>
                                    <DeleteIcon fontSize="small" />
                                  </IconButton>
                                </Stack>
                              </Grid>
                            </Grid>
                          </Paper>
                        ))}
                      </Stack>
                    )}

                    <Stack direction="row" justifyContent="flex-end" sx={{ mt: 2 }} spacing={1}>
                      <Button component={Link} href={withLang('/settings')} variant="outlined">{t('More settings', 'إعدادات أخرى')}</Button>
                      <Button startIcon={<SaveIcon />} variant="contained" onClick={saveExtras} sx={{ borderRadius: 2 }}>
                        {t('Save services', 'حفظ الخدمات')}
                      </Button>
                    </Stack>
                  </SurfaceCard>
                </Stack>
              )}
            </>
          )}

          <DrillDrawer
            open={drill.open}
            title={drill.title}
            subtitle={drill.subtitle}
            rows={drill.rows}
            onClose={() => setDrill((value) => ({ ...value, open: false }))}
            isArabic={isArabic}
            withLang={withLang}
            onExport={() => exportCsv(drill.rows, `${String(drill.title).replace(/\s+/g, '-')}.csv`)}
          />

          <Snackbar
            open={snack.open}
            autoHideDuration={4000}
            onClose={() => setSnack((value) => ({ ...value, open: false }))}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          >
            <Alert severity={snack.severity} onClose={() => setSnack((value) => ({ ...value, open: false }))}>
              {snack.message}
            </Alert>
          </Snackbar>
        </Container>
      </Box>
    </AppLayout>
  );
}
