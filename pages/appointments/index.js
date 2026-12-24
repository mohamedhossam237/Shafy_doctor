// /pages/appointments/index.js
'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  Box,
  Stack,
  Typography,
  Paper,
  Skeleton,
  Snackbar,
  Alert,
  Button,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import HistoryIcon from '@mui/icons-material/History';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';

import Protected from '@/components/Protected';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';
import { db } from '@/lib/firebase';
import {
  collection,
  getDocs,
  query,
  where,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { updateDoc } from '@/lib/offlineFirestore';
import { dentalBookingLabel, getAppointmentTypeInfo, getTodayEgyptDate } from '@/lib/appointmentUtils';
import { subscribeDayAppointments, queueOf, QUEUE_INFO, isPaid, minutesSince, toYMD } from '@/lib/clinic/queue';
import { toDayKey } from '@/lib/dates';
import globalCache, { readSessionCache, writeSessionCache } from '@/lib/cache';
import { loadDoctorProfile } from '@/lib/doctorProfile';

/* ---------------- utils ---------------- */

function toDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'string') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (val?.toDate) return val.toDate();
  if (typeof val === 'object' && 'seconds' in val) return new Date(val.seconds * 1000);
  try { return new Date(val); } catch { return null; }
}

function normStatus(x) {
  const s = String(x || '').toLowerCase().trim();
  if (['complete', 'completed', 'done', 'finished'].includes(s)) return 'completed';
  if (['confirm', 'confirmed'].includes(s)) return 'confirmed';
  if (['cancel', 'cancelled', 'canceled'].includes(s)) return 'cancelled';
  if (['no_show', 'noshow', 'missed', 'absent'].includes(s)) return 'no_show';
  if (['pending', 'scheduled', 'new'].includes(s)) return 'pending';
  return s || 'pending';
}

function isToday(d) {
  if (!d) return false;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const formatted = `${year}-${month}-${day}`;
  
  const now = new Date();
  const nowYear = now.getFullYear();
  const nowMonth = String(now.getMonth() + 1).padStart(2, '0');
  const nowDay = String(now.getDate()).padStart(2, '0');
  const today = `${nowYear}-${nowMonth}-${nowDay}`;
  
  return formatted === today;
}

/** ['9:30', 'ص'] or ['9:30', 'AM'] */
function clockParts(d, isArabic) {
  const h = d.getHours();
  const period = isArabic ? (h < 12 ? 'ص' : 'م') : (h < 12 ? 'AM' : 'PM');
  return [`${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`, period];
}

// Build Date object from either shape:
// - { appointmentDate: Timestamp/ISO }
// - { date: 'YYYY-MM-DD', time: 'HH:MM' }
function apptDate(appt) {
  if (appt?._dt) return appt._dt; // precomputed
  if (appt?.appointmentDate) return toDate(appt.appointmentDate);
  if (appt?.date) {
    const [y, m, d] = String(appt.date).split('-').map((n) => parseInt(n, 10));
    const [hh = 0, mm = 0] = String(appt.time || '00:00').split(':').map((n) => parseInt(n, 10));
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0);
    }
  }
  return null;
}

const normalizeHoursFromAny = (sourceObj) => {
  if (!sourceObj || typeof sourceObj !== "object") {
    return { sun: "", mon: "", tue: "", wed: "", thu: "", fri: "", sat: "" };
  }
  const src =
    sourceObj.working_hours ||
    sourceObj.workingHours ||
    (sourceObj.clinic &&
      (sourceObj.clinic.working_hours || sourceObj.clinic.workingHours)) ||
    null;
  if (src && typeof src === "object" && typeof src.sun === "string") return src;
  if (src && typeof src === "object" && typeof src.sun === "object") {
    const out = {};
    for (const k of ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]) {
      // Helper to convert {start, end} object to string "start-end"
      const day = src[k];
      if (day && day.open !== false) {
         const s = day.start || "09:00";
         const e = day.end || "17:00";
         out[k] = `${s}-${e}`;
      } else {
         out[k] = "";
      }
    }
    return out;
  }
  return { sun: "", mon: "", tue: "", wed: "", thu: "", fri: "", sat: "" };
};

// Normalize clinics from the doctor document
const sanitizeClinics = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .filter(Boolean)
    .map((c) => ({
      id: c.id || c._id || `c_${Math.random().toString(36).slice(2, 8)}`,
      name_en: String(c.name_en || c.name || '').trim(),
      name_ar: String(c.name_ar || c.name || '').trim(),
      active: c.active !== false,
    }));

// Get patient ID from appointment (checking all possible field names)
function getPatientId(appt) {
  if (!appt) return null;
  return appt.patientId || appt.patientUID || appt.patientID || appt.patientUid || null;
}

function getRelationLabel(relation, isArabic) {
  if (!relation || relation === 'himself') return '';
  const map = {
    son: isArabic ? 'ابن' : 'Son',
    wife: isArabic ? 'زوجة' : 'Wife',
    mom: isArabic ? 'أم' : 'Mom',
    dad: isArabic ? 'أب' : 'Dad',
  };
  const label = map[relation] || relation;
  return ` (${label})`;
}

/* ---------------- row/card ---------------- */

// MUI's own icon margin sits on the wrong side in Arabic.
const ICON_GAP = { gap: 1, '& .MuiButton-startIcon': { m: 0 } };

const STATUS_LOOK = {
  pending: { ar: 'لسه ما اتأكدش', en: 'Not confirmed', color: '#b45309', bg: '#fef3c7' },
  confirmed: { ar: 'مؤكد', en: 'Confirmed', color: '#1d4ed8', bg: '#dbeafe' },
  arrived: { ar: 'وصل', en: 'Arrived', color: '#6d28d9', bg: '#ede9fe' },
  completed: { ar: 'منجز', en: 'Completed', color: '#047857', bg: '#d1fae5' },
  cancelled: { ar: 'ملغي', en: 'Cancelled', color: '#57534e', bg: '#f5f5f4' },
  no_show: { ar: 'ما جاش', en: 'No-show', color: '#57534e', bg: '#f5f5f4' },
};
const QUEUE_TEXT = { in_room: '#1d4ed8', waiting: '#b45309', done: '#047857' }; // dark enough to read on their tints

const isOff = (appt) => ['cancelled', 'no_show'].includes(normStatus(appt?.status));

/** Where the visit stands, in one label: the waiting room says more than the booking's own status. */
function standing(appt, isArabic) {
  const queue = isOff(appt) ? null : queueOf(appt);
  if (!queue) {
    const look = STATUS_LOOK[normStatus(appt?.status)] || STATUS_LOOK.pending;
    return { ...look, label: isArabic ? look.ar : look.en };
  }
  const waited = queue === 'waiting' ? minutesSince(appt.arrivedAt) : null;
  const label = isArabic ? QUEUE_INFO[queue].ar : QUEUE_INFO[queue].en;
  return {
    bg: QUEUE_INFO[queue].bg, color: QUEUE_TEXT[queue],
    label: waited != null ? `${label} · ${waited} ${isArabic ? 'د' : 'min'}` : label,
  };
}

function AppointmentCard({ appt, isArabic, onConfirm, confirming, detailHref, clinicLabel, hasAmHours }) {
  const router = useRouter();
  const d = apptDate(appt);

  // Smart AM/PM Logic:
  // If the doctor/clinic has NO morning hours (hasAmHours === false),
  // then any AM time (0-11) is likely a data entry error or simple format (3:00) meant to be PM.
  // Force it to PM for display.
  // If they DO have AM hours, we respect the original AM time.
  if (d && !hasAmHours) {
    const h = d.getHours();
    if (h < 12) {
       d.setHours(h + 12);
    }
  }

  const off = isOff(appt);
  const inRoom = !off && queueOf(appt) === 'in_room';
  const pending = normStatus(appt?.status) === 'pending';
  const state = standing(appt, isArabic);
  const patientId = getPatientId(appt);
  const patientName = `${appt?.patientName || (isArabic ? 'بدون اسم' : 'Unnamed')}${getRelationLabel(appt?.familyRelation, isArabic)}`;
  // Only a booking the patient made is worth telling apart; the rest are the clinic's own.
  const fromPatient = String(appt?.source || '').trim() === 'patient_app' || appt?.fromPatientApp === true;
  const facts = [
    dentalBookingLabel(appt, isArabic) || getAppointmentTypeInfo(appt, isArabic).label,
    clinicLabel,
    fromPatient ? (isArabic ? 'حجز من تطبيق المريض' : 'Booked in the patient app') : '',
  ].filter(Boolean);
  const [clock, period] = d ? clockParts(d, isArabic) : ['—', ''];

  const handleCardClick = (e) => {
    // Don't navigate if clicking on buttons or interactive elements
    if (e.target.closest('button') || e.target.closest('a')) {
      return;
    }
    // Don't navigate for cancelled appointments (reference only)
    if (off) {
      return;
    }
    router.push(detailHref);
  };

  return (
    <Paper
      component="li"
      elevation={0}
      onClick={handleCardClick}
      sx={{
        display: 'flex', flexWrap: { xs: 'wrap', sm: 'nowrap' }, alignItems: 'center', columnGap: 2, rowGap: 1.5,
        px: { xs: 1.5, sm: 2 }, py: 1.5, borderRadius: '14px', border: '1px solid',
        borderColor: inRoom ? 'primary.main' : 'divider', bgcolor: off ? '#f8fafc' : 'background.paper',
        cursor: off ? 'default' : 'pointer',
        ...(off ? {} : { '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }),
      }}
    >
      <Box sx={{ width: { xs: 58, sm: 72 }, flexShrink: 0, textAlign: 'center' }}>
        <Typography component="div" fontWeight={900} dir="ltr" sx={{ fontSize: { xs: 18, sm: 21 }, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums', color: off ? 'text.secondary' : 'text.primary' }}>{clock}</Typography>
        <Typography component="div" fontWeight={700} fontSize={13} color="text.secondary">{period}</Typography>
      </Box>

      <Box sx={{ alignSelf: 'stretch', width: '1px', bgcolor: 'divider' }} />

      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          component={patientId ? Link : 'span'} {...(patientId ? { href: `/patients/${patientId}${isArabic ? '?lang=ar' : ''}` } : {})}
          noWrap title={patientName}
          sx={{ display: 'inline-block', maxWidth: '100%', verticalAlign: 'top', fontWeight: 800, fontSize: 17, color: off ? 'text.secondary' : 'text.primary', textDecoration: 'none', ...(patientId ? { '&:hover': { color: 'primary.main', textDecoration: 'underline' } } : {}) }}
        >
          {patientName}
        </Typography>
        <Typography fontSize={14} color="text.secondary">
          {!off && appt._queue ? `${isArabic ? 'رقم' : 'No.'} ${appt._queue} · ` : ''}{facts.join(' · ')}
          {isPaid(appt) ? <Box component="span" sx={{ color: '#047857', fontWeight: 700 }}>{` · ${isArabic ? 'مدفوع' : 'Paid'}`}</Box> : null}
        </Typography>
      </Box>

      <Stack direction="row" alignItems="center" gap={1} sx={{ flexShrink: 0, width: { xs: '100%', sm: 'auto' } }}>
        <Box component="span" sx={{ px: 1.25, py: 0.5, borderRadius: '8px', bgcolor: state.bg, color: state.color, fontWeight: 800, fontSize: 13, whiteSpace: 'nowrap', marginInlineEnd: { xs: 'auto', sm: 1 } }}>
          {state.label}
        </Box>
        {!off && pending ? (
          <Button variant="contained" onClick={() => onConfirm?.(appt.id)} disabled={confirming} sx={{ borderRadius: '10px', fontWeight: 800, px: 2 }}>
            {confirming ? (isArabic ? 'جارٍ التأكيد…' : 'Confirming…') : (isArabic ? 'تأكيد' : 'Confirm')}
          </Button>
        ) : null}
        {!off ? (
          <Button component={Link} href={detailHref} variant={inRoom ? 'contained' : 'outlined'} aria-label={isArabic ? `فتح موعد ${patientName}` : `Open ${patientName}'s appointment`} sx={{ borderRadius: '10px', fontWeight: 800, px: 2 }}>
            {isArabic ? 'فتح' : 'Open'}
          </Button>
        ) : null}
      </Stack>
    </Paper>
  );
}

const inStatus = (appt, value) => value === 'all' || (value === 'off' ? isOff(appt) : normStatus(appt?.status) === value);

/** One row of choices with their counts; the chosen one is filled. */
function Choices({ label, value, onChange, options }) {
  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', gap: 1, overflowX: 'auto', py: 0.5, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Button
            key={option.value} aria-pressed={on} onClick={() => onChange(option.value)} variant={on ? 'contained' : 'outlined'} color={on ? 'primary' : 'inherit'} disableElevation
            sx={{ flexShrink: 0, borderRadius: '10px', px: 1.75, fontWeight: 700, whiteSpace: 'nowrap', ...(on ? {} : { borderColor: 'divider', bgcolor: 'background.paper', color: 'text.primary' }) }}
          >
            {option.label}
            <Box component="span" sx={{ marginInlineStart: 1, fontWeight: 900, fontVariantNumeric: 'tabular-nums', opacity: on ? 1 : 0.7 }}>{option.count}</Box>
          </Button>
        );
      })}
    </Box>
  );
}

/* ---------------- page ---------------- */

export default function AppointmentsPage() {
  const router = useRouter();
  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    if (q.ar) return q.ar === '1' || String(q.ar).toLowerCase() === 'true';
    return true;
  }, [router.query]);
  const { user } = useAuth();

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [ok, setOk] = React.useState('');
  const [todayRows, setTodayRows] = React.useState([]); // base rows for today (unfiltered)
  const [confirmingId, setConfirmingId] = React.useState(null);
  const todayRowsRef = React.useRef([]);

  // Clinics state (for toggle filter)
  const [clinics, setClinics] = React.useState([]);
  const [selectedClinicId, setSelectedClinicId] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [hasAmHours, setHasAmHours] = React.useState(true); // Default to true (safe) until loaded

  // Load doctor clinics (doc id == user.uid) & check working hours
  React.useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        // Shared cached profile: normally zero extra Firestore reads.
        const data = await loadDoctorProfile(user.uid);
        if (data) {
          const arr = sanitizeClinics(data?.clinics);
          setClinics(arr);
          // keep selectedClinicId if still present; else reset to 'all'
          if (selectedClinicId !== 'all' && !arr.some((c) => c.id === selectedClinicId)) {
            setSelectedClinicId('all');
          }

          // Check for AM hours
          const hours = normalizeHoursFromAny(data);
          let foundAm = false;
          // Check all days strings "09:00-17:00"
          Object.values(hours).forEach(rangeStr => {
             if (!rangeStr) return;
             // Split by comma in case of multiple ranges "09:00-12:00,14:00-18:00"
             const ranges = rangeStr.split(',');
             ranges.forEach(r => {
                const start = r.split('-')[0]; // "09:00"
                if (start) {
                   const [h] = start.split(':').map(n => parseInt(n, 10));
                   if (Number.isFinite(h) && h < 12) {
                      foundAm = true;
                   }
                }
             });
          });
          setHasAmHours(foundAm);

        } else {
          setClinics([]);
          setSelectedClinicId('all');
        }
      } catch {
        setClinics([]);
        setSelectedClinicId('all');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  // Load today's appointments for this doctor
  React.useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    const sessionKey = `appts_${user.uid}`;

    const cachedRaw = globalCache.appointments || readSessionCache(sessionKey, 3 * 60 * 1000);
    if (cachedRaw && Array.isArray(cachedRaw)) {
      const hydrated = cachedRaw.map((r) => ({ ...r, _dt: apptDate(r) }));
      setTodayRows(hydrated);
      todayRowsRef.current = hydrated;
      setLoading(false);
    }

    (async () => {
      if (!cachedRaw) {
        setLoading(true);
      }
      setError('');

      try {
        const col = collection(db, 'appointments');
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const todayStr = `${year}-${month}-${day}`;

        const [snapOldDate, snapNewDate] = await Promise.all([
          getDocs(query(col, where('doctorUID', '==', user.uid), where('date', '==', todayStr))),
          getDocs(query(col, where('doctorId', '==', user.uid), where('date', '==', todayStr))),
        ]);

        if (cancelled) return;

        const map = new Map();
        [...snapOldDate.docs, ...snapNewDate.docs].forEach((docSnap) => {
          map.set(docSnap.id, { id: docSnap.id, ...docSnap.data() });
        });
        // Desktop app offline with a cold Firestore cache: use the local SQLite copy.
        if (map.size === 0 && !navigator.onLine) {
          // Desktop-only fallback: load the local SQLite helper on demand.
          const { readDesktopRecords } = await import('@/lib/desktopFirestoreBackup');
          const localRows = await readDesktopRecords(user.uid, ['appointments-uid', 'appointments-id']);
          if (cancelled) return;
          (localRows || []).forEach((row) => map.set(row.id, row));
        }
        const initialRows = Array.from(map.values());

        const uniqueMap = new Map();
        initialRows.forEach((row) => {
          const t = row.time || '00:00';
          const pid = getPatientId(row) || row.patientName || 'unknown';
          const key = `${t}_${pid}`;

          if (!uniqueMap.has(key)) {
            uniqueMap.set(key, row);
          } else {
            const existing = uniqueMap.get(key);
            const statusNew = normStatus(row.status);
            const statusOld = normStatus(existing.status);

            if (statusNew === 'completed' && statusOld !== 'completed') {
              uniqueMap.set(key, row);
            } else if (statusNew === 'confirmed' && statusOld !== 'completed' && statusOld !== 'confirmed') {
              uniqueMap.set(key, row);
            }
          }
        });
        const rows = Array.from(uniqueMap.values());

        const todayOnly = rows
          .map((r) => ({ ...r, _dt: apptDate(r) }))
          .filter((r) => isToday(r._dt));

        // Optimistically mark passed confirmed appointments & persist in background (non-blocking!)
        const now = new Date();
        const buffer = 5 * 60 * 1000;
        // Clinics using the waiting room (assistant app) close visits themselves.
        const usesQueue = todayOnly.some((r) => r.queueStatus);
        const toUpdate = todayOnly.filter((r) => {
          if (usesQueue || r.queueStatus) return false;
          if (normStatus(r?.status) !== 'confirmed') return false;
          const dt = r._dt;
          return dt instanceof Date && dt.getTime() + buffer < now.getTime();
        });

        if (toUpdate.length > 0) {
          const updateIds = new Set(toUpdate.map((u) => u.id));
          todayOnly.forEach((r) => {
            if (updateIds.has(r.id)) r.status = 'completed';
          });
          Promise.all(
            toUpdate.map((r) =>
              updateDoc(doc(db, 'appointments', r.id), {
                status: 'completed',
                updatedAt: serverTimestamp(),
              }).catch(() => null)
            )
          );
        }

        setTodayRows(todayOnly);
        todayRowsRef.current = todayOnly;
        globalCache.appointments = todayOnly;
        writeSessionCache(sessionKey, todayOnly);
      } catch (e) {
        if (!cancelled) {
          console.error(e);
          setError(isArabic ? 'تعذر تحميل المواعيد' : 'Failed to load appointments');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  // Live waiting-room fields: the assistant moves patients through the queue in real time.
  React.useEffect(() => {
    if (!user?.uid) return undefined;
    const LIVE = ['status', 'queueStatus', 'arrivedAt', 'enteredAt', 'finishedAt', 'paymentStatus', 'paidAmount'];
    const same = (a, b) => a === b || (a?.isEqual && b ? a.isEqual(b) : false);
    return subscribeDayAppointments({ doctorUid: user.uid, date: toYMD() }, (list) => {
      const byId = new Map(list.map((a) => [a.id, a]));
      setTodayRows((prev) => {
        let changed = false;
        const next = prev.map((r) => {
          const live = byId.get(r.id);
          if (!live || LIVE.every((k) => same(live[k] ?? null, r[k] ?? null))) return r;
          changed = true;
          const merged = { ...r };
          LIVE.forEach((k) => { merged[k] = live[k] ?? null; });
          return merged;
        });
        return changed ? next : prev;
      });
    });
  }, [user?.uid]);

  // Keep ref in sync with state
  React.useEffect(() => {
    todayRowsRef.current = todayRows;
  }, [todayRows]);

  // Auto-check and update confirmed appointments that passed their time (every minute)
  React.useEffect(() => {
    if (!user) return;

    const checkAndUpdate = async () => {
      const currentRows = todayRowsRef.current;
      if (currentRows.length === 0) return;

      const now = new Date();
      const buffer = 5 * 60 * 1000; // 5 minutes in milliseconds

      // Clinics using the waiting room (assistant app) close visits themselves.
      if (currentRows.some((r) => r.queueStatus)) return;
      const toUpdate = currentRows.filter((r) => {
        const status = normStatus(r?.status);
        if (status !== 'confirmed') return false;
        const dt = r._dt;
        if (!dt || !(dt instanceof Date)) return false;
        return dt.getTime() + buffer < now.getTime();
      });

      // Update in Firestore
      if (toUpdate.length > 0) {
        const updatePromises = toUpdate.map((r) =>
          updateDoc(doc(db, 'appointments', r.id), {
            status: 'completed',
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            console.error(`Failed to auto-complete appointment ${r.id}:`, err);
            return null;
          })
        );
        await Promise.all(updatePromises);

        // Update local state
        setTodayRows((prev) =>
          prev.map((r) => {
            if (toUpdate.some((u) => u.id === r.id)) {
              return { ...r, status: 'completed' };
            }
            return r;
          })
        );
      }
    };

    // Check immediately
    checkAndUpdate();

    // Then check every minute
    const interval = setInterval(checkAndUpdate, 60 * 1000);

    return () => clearInterval(interval);
  }, [user]);

  // Derived: counts per clinic and filtered list
  const clinicNameById = React.useMemo(() => {
    const map = new Map();
    clinics.forEach((c) => {
      const label = isArabic ? (c.name_ar || c.name_en) : (c.name_en || c.name_ar);
      map.set(c.id, label || (isArabic ? 'عيادة' : 'Clinic'));
    });
    return map;
  }, [clinics, isArabic]);

  const countsByClinic = React.useMemo(() => {
    const counts = new Map();
    todayRows.forEach((r) => {
      const cid = r.clinicId || r.clinicID || ''; // legacy safety
      counts.set(cid, (counts.get(cid) || 0) + 1);
    });
    return counts;
  }, [todayRows]);

  const filtered = React.useMemo(() => {
    const base = selectedClinicId === 'all'
      ? todayRows
      : todayRows.filter((r) => (r.clinicId || r.clinicID || '') === selectedClinicId);

    // Separate cancelled and active appointments
    const active = base.filter((r) => normStatus(r?.status) !== 'cancelled');
    const cancelled = base.filter((r) => normStatus(r?.status) === 'cancelled');

    // Helper to get effective sort time
    const getSortTime = (r) => {
        let t = r._dt?.getTime() || 0;
        // If sorting needs Smart PM adjustment:
        if (!hasAmHours && r._dt) {
            const h = r._dt.getHours();
            if (h < 12) {
                // Return time shifted by 12h
                return t + (12 * 60 * 60 * 1000);
            }
        }
        return t;
    };

    // sort by time, then assign queue numbers only for active appointments
    const sortedActive = [...active].sort((a, b) => getSortTime(a) - getSortTime(b));
    const withQueue = sortedActive.map((r, i) => ({ ...r, _queue: i + 1 }));
    
    // Append cancelled appointments without queue numbers (for reference only)
    const cancelledWithoutQueue = cancelled.map((r) => ({ ...r, _queue: null }));
    
    // Return active appointments first, then cancelled (sorted by time)
    const sortedCancelled = [...cancelledWithoutQueue].sort((a, b) => getSortTime(a) - getSortTime(b));
    return [...withQueue, ...sortedCancelled];
  }, [todayRows, selectedClinicId, hasAmHours]);

  const newHref = `/appointments/new${isArabic ? '?lang=ar' : ''}`;
  const historyHref = `/appointments/history${isArabic ? '?lang=ar' : ''}`;
  const detailHref = (id) => `/appointments/${id}${isArabic ? '?lang=ar' : ''}`;

  const confirmAppt = async (id) => {
    if (!id) return;
    setConfirmingId(id);
    try {
      await updateDoc(doc(db, 'appointments', id), {
        status: 'confirmed',
        updatedAt: serverTimestamp(),
      });
      // reflect in UI
      // Update both in todayRows and filtered (filtered is derived, so only update todayRows)
      setTodayRows((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: 'confirmed' } : a))
      );
      setOk(isArabic ? 'تم التأكيد' : 'Appointment confirmed');
    } catch (e) {
      console.error(e);
      setError(e?.message || (isArabic ? 'فشل التأكيد' : 'Failed to confirm'));
    } finally {
      setConfirmingId(null);
    }
  };

  const clinicOptions = [
    { value: 'all', label: isArabic ? 'كل العيادات' : 'All clinics', count: todayRows.length },
    ...clinics.map((c) => ({ value: c.id, label: clinicNameById.get(c.id), count: countsByClinic.get(c.id) || 0 })),
  ];

  const statusOptions = [
    { value: 'all', label: isArabic ? 'الكل' : 'All' },
    { value: 'pending', label: isArabic ? 'لسه ما اتأكدش' : 'Not confirmed' },
    { value: 'confirmed', label: isArabic ? 'مؤكد' : 'Confirmed' },
    { value: 'completed', label: isArabic ? 'منجز' : 'Completed' },
    { value: 'off', label: isArabic ? 'ملغي أو ما جاش' : 'Cancelled or no-show' },
  ].map((o) => ({ ...o, count: filtered.filter((r) => inStatus(r, o.value)).length }))
    .filter((o) => o.value === 'all' || o.count > 0);
  // Confirming the last pending one empties that filter: fall back to the whole day.
  const shownStatus = statusOptions.some((o) => o.value === statusFilter) ? statusFilter : 'all';
  const visible = filtered.filter((r) => inStatus(r, shownStatus));

  return (
    <Protected>
      <AppLayout>
        <Box sx={{ pb: 4, maxWidth: 1100, mx: 'auto' }}>
          <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5} sx={{ mb: 2 }}>
            <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
              <Typography component="h1" fontWeight={900} sx={{ fontSize: { xs: 22, md: 26 } }}>
                {isArabic ? 'مواعيد اليوم' : "Today's Appointments"}
              </Typography>
              <Typography color="text.secondary" fontWeight={600}>
                {new Date().toLocaleDateString(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
              </Typography>
            </Box>
            <Button component={Link} href={historyHref} variant="outlined" startIcon={<HistoryIcon />} sx={{ ...ICON_GAP, borderRadius: '10px', fontWeight: 700 }}>
              {isArabic ? 'السجل' : 'History'}
            </Button>
          </Stack>

          {!loading && todayRows.length > 0 ? (
            <Stack spacing={0.5} sx={{ mb: 2 }}>
              {clinics.length > 1 ? (
                <Choices label={isArabic ? 'العيادة' : 'Clinic'} value={selectedClinicId} onChange={setSelectedClinicId} options={clinicOptions} />
              ) : null}
              <Choices label={isArabic ? 'حالة الموعد' : 'Appointment status'} value={shownStatus} onChange={setStatusFilter} options={statusOptions} />
            </Stack>
          ) : null}

          {loading ? (
            <Stack spacing={1.25} aria-busy="true">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} variant="rounded" height={76} sx={{ borderRadius: '14px' }} />)}
            </Stack>
          ) : visible.length === 0 ? (
            <Paper elevation={0} sx={{ px: 3, py: 6, textAlign: 'center', borderRadius: '14px', border: '1px solid', borderColor: 'divider' }}>
              <CalendarTodayIcon sx={{ fontSize: 36, color: 'text.disabled', mb: 1 }} />
              <Typography fontWeight={800} fontSize={18}>
                {todayRows.length ? (isArabic ? 'مفيش مواعيد في العيادة دي النهارده' : 'No appointments at this clinic today') : (isArabic ? 'مفيش مواعيد النهارده' : 'No appointments today')}
              </Typography>
              <Button component={Link} href={newHref} variant="contained" startIcon={<AddIcon />} sx={{ ...ICON_GAP, mt: 2, borderRadius: '10px', fontWeight: 800 }}>
                {isArabic ? 'احجز موعد' : 'Book an appointment'}
              </Button>
            </Paper>
          ) : (
            <Stack component="ul" spacing={1.25} sx={{ listStyle: 'none', p: 0, m: 0 }}>
              {visible.map((appt) => (
                <AppointmentCard
                  key={appt.id}
                  appt={appt}
                  isArabic={isArabic}
                  confirming={confirmingId === appt.id}
                  onConfirm={confirmAppt}
                  detailHref={detailHref(appt.id)}
                  clinicLabel={clinics.length > 1 && selectedClinicId === 'all' ? clinicNameById.get(appt.clinicId || appt.clinicID || '') : ''}
                  hasAmHours={hasAmHours}
                />
              ))}
            </Stack>
          )}

          <Snackbar open={Boolean(error)} autoHideDuration={4000} onClose={() => setError('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
            <Alert severity="error" onClose={() => setError('')}>{error}</Alert>
          </Snackbar>
          <Snackbar open={Boolean(ok)} autoHideDuration={2500} onClose={() => setOk('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
            <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>
          </Snackbar>
        </Box>
      </AppLayout>
    </Protected>
  );
}
