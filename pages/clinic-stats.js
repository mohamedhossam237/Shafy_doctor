// تحليل أوقات العيادة: real waiting time, visit length, lateness and no-shows,
// from the arrivedAt / enteredAt / finishedAt times the assistant app records.
'use client';

import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Alert, Box, Chip, CircularProgress, IconButton, Paper, Stack, Typography,
} from '@mui/material';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import AlarmIcon from '@mui/icons-material/Alarm';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { db } from '@/lib/firebase';
import { useAuth } from '@/providers/AuthProvider';
import { getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import { toYMD } from '@/lib/clinic/queue';
import { pickClinic, slotMinutes } from '@/lib/clinic/booking';

const PERIODS = [{ days: 7, ar: 'أسبوع', en: 'week' }, { days: 30, ar: 'شهر', en: 'month' }, { days: 90, ar: '3 شهور', en: '3 months' }];
const DAYS_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const FIELDS = ['doctorId', 'doctorUID', 'doctorID'];

const ms = (v) => (v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : null);
const minutesBetween = (a, b) => (ms(a) != null && ms(b) != null ? (ms(b) - ms(a)) / 60000 : null);
const bookedAt = (a) => {
  const m = String(a.time || '').match(/(\d{1,2}):(\d{2})/);
  if (!m || !a.date) return null;
  const [y, mo, d] = String(a.date).split('-').map(Number);
  return new Date(y, mo - 1, d, Number(m[1]), Number(m[2])).getTime();
};
const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
const pct = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

async function loadAppointments(uid, fromDate) {
  const col = collection(db, 'appointments');
  const collect = (snaps, filter) => {
    const map = new Map();
    snaps.forEach((s) => s.docs.forEach((d) => { const a = d.data(); if (!filter || filter(a)) map.set(d.id, { id: d.id, ...a }); }));
    return Array.from(map.values());
  };
  try {
    const snaps = await Promise.all(FIELDS.map((f) => getDocs(query(col, where(f, '==', uid), where('date', '>=', fromDate)))));
    return collect(snaps);
  } catch (e) {
    console.log('[ClinicStats] range query failed (index?), falling back', e?.message);
    const snaps = await Promise.all(FIELDS.map((f) => getDocs(query(col, where(f, '==', uid)))));
    return collect(snaps, (a) => String(a.date || '') >= fromDate);
  }
}

export default function ClinicStatsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const uid = user?.uid;
  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    return true;
  }, [router?.query]);
  const t = (ar, en) => (isArabic ? ar : en);
  const fmtMin = (x) => (x == null ? '—' : t(`${Math.round(x)} د`, `${Math.round(x)} min`));
  const DAYS = isArabic ? DAYS_AR : DAYS_EN;

  const [days, setDays] = React.useState(30);
  const [rows, setRows] = React.useState(null);
  const [doctor, setDoctor] = React.useState(null);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    setRows(null);
    setErr('');
    const from = new Date(); from.setDate(from.getDate() - days);
    const today = toYMD();
    Promise.all([loadAppointments(uid, toYMD(from)), getDoc(doc(db, 'doctors', uid))])
      .then(([list, dSnap]) => {
        if (cancelled) return;
        if (dSnap.exists()) setDoctor(dSnap.data());
        setRows(list.filter((a) => String(a.date) <= today && a.bookingType !== 'medical_rep' && !a.isOnline && a.clinicId !== 'online_consultation'));
      })
      .catch((e) => { if (!cancelled) { setErr(e?.message || 'error'); setRows([]); } });
    return () => { cancelled = true; };
  }, [uid, days]);

  const st = React.useMemo(() => {
    if (!rows) return null;
    const total = rows.length;
    const noShow = rows.filter((a) => a.status === 'no_show').length;
    const cancelled = rows.filter((a) => a.status === 'cancelled').length;
    const active = rows.filter((a) => a.status !== 'no_show' && a.status !== 'cancelled');
    const tracked = active.filter((a) => a.arrivedAt || a.enteredAt);

    const waits = active.map((a) => minutesBetween(a.arrivedAt, a.enteredAt)).filter((x) => x != null && x >= 0 && x < 300);
    const visits = active.map((a) => minutesBetween(a.enteredAt, a.finishedAt)).filter((x) => x != null && x > 0.5 && x < 180);
    const visitsBy = (followup) => active.filter((a) => (getAppointmentTypeInfo(a, true).label === 'إعادة كشف') === followup)
      .map((a) => minutesBetween(a.enteredAt, a.finishedAt)).filter((x) => x != null && x > 0.5 && x < 180);
    const lateness = active.map((a) => (ms(a.arrivedAt) && bookedAt(a) ? (ms(a.arrivedAt) - bookedAt(a)) / 60000 : null))
      .filter((x) => x != null && Math.abs(x) < 240);
    const behind = active.map((a) => (ms(a.enteredAt) && bookedAt(a) ? (ms(a.enteredAt) - bookedAt(a)) / 60000 : null))
      .filter((x) => x != null && Math.abs(x) < 300);

    const byWeekday = Array.from({ length: 7 }, () => ({ n: 0, waits: [] }));
    const byHour = {};
    const dates = new Set();
    active.forEach((a) => {
      if (!a.date) return;
      dates.add(a.date);
      const [y, mo, d] = String(a.date).split('-').map(Number);
      const wd = new Date(y, mo - 1, d).getDay();
      byWeekday[wd].n += 1;
      const w = minutesBetween(a.arrivedAt, a.enteredAt);
      if (w != null && w >= 0 && w < 300) byWeekday[wd].waits.push(w);
      const h = Number(String(a.time || '').split(':')[0]);
      if (Number.isFinite(h) && String(a.time || '').includes(':')) byHour[h] = (byHour[h] || 0) + 1;
    });
    const weekdayDays = Array(7).fill(0);
    dates.forEach((dt) => { const [y, mo, d] = String(dt).split('-').map(Number); weekdayDays[new Date(y, mo - 1, d).getDay()] += 1; });

    return {
      total, noShow, cancelled, tracked: tracked.length,
      waitAvg: avg(waits), waitP90: pct(waits, 0.9), waitN: waits.length,
      visitMed: median(visits), visitN: visits.length,
      visitCheckup: median(visitsBy(false)), visitFollow: median(visitsBy(true)),
      lateMed: median(lateness), behindMed: median(behind),
      weekdays: byWeekday.map((w, i) => ({ i, perDay: weekdayDays[i] ? w.n / weekdayDays[i] : 0, wait: avg(w.waits) })),
      hours: Object.entries(byHour).map(([h, n]) => ({ h: Number(h), n })).sort((a, b) => a.h - b.h),
    };
  }, [rows]);

  const configured = React.useMemo(() => slotMinutes(pickClinic(doctor, null)), [doctor]);

  const advice = React.useMemo(() => {
    if (!st) return [];
    const out = [];
    if (st.visitN >= 8 && st.visitMed != null) {
      const real = st.visitMed;
      if (real > configured * 1.2) {
        const sug = Math.ceil(real / 5) * 5;
        out.push(t(
          `الكشف الفعلي بياخد حوالي ${Math.round(real)} دقيقة، والميعاد متظبط على ${configured}. ده بيعمل زحمة وتأخير متراكم: جرّب تخلي مدة الميعاد ${sug} دقيقة.`,
          `Visits really take about ${Math.round(real)} min but slots are ${configured} min. That builds up delays: try ${sug}-minute slots.`,
        ));
      } else if (real < configured * 0.6) {
        const sug = Math.max(10, Math.ceil(real / 5) * 5);
        out.push(t(
          `الكشف الفعلي حوالي ${Math.round(real)} دقيقة بس، والميعاد ${configured}. ممكن تقلل مدة الميعاد لـ ${sug} وتاخد مرضى أكتر.`,
          `Visits take only about ${Math.round(real)} min but slots are ${configured} min. You could use ${sug}-minute slots and see more patients.`,
        ));
      }
    }
    if (st.behindMed != null && st.behindMed > 20) {
      out.push(t(
        `المرضى بيدخلوا في المتوسط بعد ميعادهم بـ ${Math.round(st.behindMed)} دقيقة. زرار "هتتأخر؟" بيبلّغهم أوتوماتيك.`,
        `Patients go in about ${Math.round(st.behindMed)} min after their booked time. The "Running late?" button tells them automatically.`,
      ));
    }
    if (st.total >= 10 && st.noShow / st.total > 0.1) {
      const p = Math.round((st.noShow / st.total) * 100);
      out.push(t(
        `${p}% من المرضى ماجوش. شغّل التذكير الأوتوماتيك من تطبيق المساعد لو مش متشغّل.`,
        `${p}% of patients did not show up. Turn on automatic reminders in the assistant app if they are off.`,
      ));
    }
    if (st.lateMed != null && st.lateMed > 15) {
      out.push(t(`المرضى بيوصلوا متأخرين حوالي ${Math.round(st.lateMed)} دقيقة عن ميعادهم.`, `Patients arrive about ${Math.round(st.lateMed)} min late.`));
    }
    const busiest = [...st.weekdays].sort((a, b) => (b.wait || 0) - (a.wait || 0))[0];
    if (busiest?.wait && busiest.wait > 30) {
      out.push(t(
        `يوم ${DAYS_AR[busiest.i]} أطول انتظار (${Math.round(busiest.wait)} د). فكّر تقلل الحجوزات فيه أو تبدأ بدري.`,
        `${DAYS_EN[busiest.i]} has the longest wait (${Math.round(busiest.wait)} min). Consider fewer bookings or an earlier start.`,
      ));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st, configured, isArabic]);

  const maxHour = Math.max(1, ...(st?.hours || []).map((h) => h.n));
  const maxDay = Math.max(1, ...(st?.weekdays || []).map((w) => w.perDay));
  const cardSx = { p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider' };

  return (
    <AppLayout>
      <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ pb: 4 }}>
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
          <IconButton onClick={() => router.back()}><ArrowBackIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} /></IconButton>
          <Typography variant="h5" fontWeight={900}>{t('تحليل أوقات العيادة', 'Clinic timing analysis')}</Typography>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ mb: 2.5 }}>
          {PERIODS.map((p) => (
            <Chip
              key={p.days} clickable onClick={() => setDays(p.days)}
              label={t(`آخر ${p.ar}`, `Last ${p.en}`)}
              color={days === p.days ? 'primary' : 'default'}
              variant={days === p.days ? 'filled' : 'outlined'}
              sx={{ fontWeight: 800 }}
            />
          ))}
        </Stack>

        {err ? <Alert severity="error" sx={{ mb: 2 }}>{err}</Alert> : null}

        {!st ? <Stack alignItems="center" sx={{ py: 8 }}><CircularProgress /></Stack> : (
          <Stack spacing={2.5}>
            {st.tracked < 5 ? (
              <Alert severity="info" sx={{ borderRadius: 3 }}>
                {t(
                  `الأرقام دي بتتحسب من أوقات الوصول والدخول والخروج اللي المساعد بيسجّلها. لسه البيانات قليلة (${st.tracked} زيارة)، فالنتايج هتبقى أدق مع الوقت.`,
                  `These numbers come from the arrival, entry and exit times the assistant records. There is little data so far (${st.tracked} visits), so results get more accurate over time.`,
                )}
              </Alert>
            ) : null}

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
              <Tile Icon={HourglassTopIcon} color="#d97706" label={t('متوسط الانتظار', 'Average wait')} value={fmtMin(st.waitAvg)}
                sub={st.waitP90 != null ? t(`1 من كل 10 استنى أكتر من ${fmtMin(st.waitP90)}`, `1 in 10 waited over ${fmtMin(st.waitP90)}`) : t(`${st.waitN} زيارة`, `${st.waitN} visits`)} />
              <Tile Icon={MedicalServicesIcon} color="#2563eb" label={t('مدة الكشف الفعلية', 'Actual visit length')} value={fmtMin(st.visitMed)}
                sub={t(`الميعاد متظبط على ${configured} د`, `Slots are set to ${configured} min`)} />
              <Tile Icon={AlarmIcon} color="#7c3aed" label={t('التأخير عن الميعاد', 'Delay vs booking')} value={fmtMin(st.behindMed)}
                sub={t('من ميعاد الحجز لحد ما دخل', 'From booked time to going in')} />
              <Tile Icon={PersonOffIcon} color="#78716c" label={t('ماجوش', 'No-shows')} value={st.total ? `${Math.round((st.noShow / st.total) * 100)}%` : '—'}
                sub={t(`${st.noShow} من ${st.total} • اتلغى ${st.cancelled}`, `${st.noShow} of ${st.total} • ${st.cancelled} cancelled`)} />
            </Box>

            {advice.length > 0 && (
              <Paper elevation={0} sx={cardSx}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                  <LightbulbIcon sx={{ color: '#ca8a04' }} />
                  <Typography fontWeight={900}>{t('اقتراحات', 'Suggestions')}</Typography>
                </Stack>
                {advice.map((a) => <Typography key={a} fontWeight={600} sx={{ mt: 1, lineHeight: 1.8 }}>• {a}</Typography>)}
              </Paper>
            )}

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5 }}>
              <Paper elevation={0} sx={cardSx}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                  <AccessTimeIcon sx={{ color: '#2563eb' }} />
                  <Typography fontWeight={900}>{t('مدة الكشف حسب النوع', 'Visit length by type')}</Typography>
                </Stack>
                <Line label={t('كشف', 'Checkup')} value={fmtMin(st.visitCheckup)} />
                <Line label={t('إعادة كشف', 'Follow-up')} value={fmtMin(st.visitFollow)} />
                <Line
                  label={t('المريض بيوصل (مقارنة بميعاده)', 'Patients arrive (vs booking)')}
                  value={st.lateMed == null ? '—' : st.lateMed >= 0
                    ? t(`متأخر ${Math.round(st.lateMed)} د`, `${Math.round(st.lateMed)} min late`)
                    : t(`بدري ${Math.round(-st.lateMed)} د`, `${Math.round(-st.lateMed)} min early`)}
                />
              </Paper>

              <Paper elevation={0} sx={cardSx}>
                <Typography fontWeight={900}>{t('أيام الأسبوع', 'Weekdays')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('متوسط عدد المرضى في اليوم • متوسط الانتظار', 'Average patients per day • average wait')}</Typography>
                {st.weekdays.filter((w) => w.perDay > 0).map((w) => (
                  <Stack key={w.i} direction="row" alignItems="center" spacing={1.2} sx={{ mt: 1.2 }}>
                    <Typography sx={{ width: 80 }} fontWeight={800} fontSize={13}>{DAYS[w.i]}</Typography>
                    <Typography sx={{ width: 32 }} fontWeight={900} fontSize={13}>{w.perDay.toFixed(1)}</Typography>
                    <Box sx={{ flex: 1, height: 8, bgcolor: '#f1f5f9', borderRadius: 1, overflow: 'hidden' }}>
                      <Box sx={{ width: `${(w.perDay / maxDay) * 100}%`, height: '100%', bgcolor: '#2563eb', borderRadius: 1 }} />
                    </Box>
                    <Typography sx={{ width: 60 }} fontWeight={700} fontSize={12} color="#d97706">{w.wait != null ? fmtMin(w.wait) : ''}</Typography>
                  </Stack>
                ))}
              </Paper>
            </Box>

            {st.hours.length > 0 && (
              <Paper elevation={0} sx={cardSx}>
                <Typography fontWeight={900}>{t('أزحم الساعات', 'Busiest hours')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('عدد الحجوزات حسب ساعة الميعاد', 'Bookings by appointment hour')}</Typography>
                <Stack direction="row" alignItems="flex-end" spacing={1} sx={{ mt: 2, overflowX: 'auto', pb: 1 }} dir="ltr">
                  {st.hours.map((h) => (
                    <Stack key={h.h} alignItems="center" sx={{ minWidth: 36 }}>
                      <Typography fontWeight={900} fontSize={12}>{h.n}</Typography>
                      <Box sx={{ width: 22, height: 8 + (h.n / maxHour) * 120, bgcolor: '#6366f1', borderRadius: 1 }} />
                      <Typography variant="caption" fontWeight={700} color="text.secondary">
                        {h.h % 12 || 12}{h.h >= 12 ? t('م', 'pm') : t('ص', 'am')}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Paper>
            )}
          </Stack>
        )}
      </Box>
    </AppLayout>
  );
}

function Tile({ Icon, color, label, value, sub }) {
  return (
    <Paper elevation={0} sx={{ p: 2, borderRadius: 4, border: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: `${color}18`, display: 'grid', placeItems: 'center', mb: 1 }}>
        <Icon sx={{ color, fontSize: 20 }} />
      </Box>
      <Typography fontWeight={900} fontSize={22} sx={{ color }}>{value}</Typography>
      <Typography fontWeight={800} fontSize={13}>{label}</Typography>
      {sub ? <Typography variant="caption" color="text.secondary" fontWeight={600}>{sub}</Typography> : null}
    </Paper>
  );
}

function Line({ label, value }) {
  return (
    <Stack direction="row" justifyContent="space-between" sx={{ py: 1, borderBottom: '1px solid #f1f5f9' }}>
      <Typography fontWeight={700} color="text.secondary">{label}</Typography>
      <Typography fontWeight={900}>{value}</Typography>
    </Stack>
  );
}
