// Waiting-room queue shared with the Shafy assistant app and the doctor mobile app.
// Field contract (same as mobile src/lib/clinicQueue.js):
//   appointments.queueStatus: null | 'waiting' | 'in_room' | 'done'
//   appointments.status:      ... | 'no_show'
//   appointments.paymentStatus: 'paid' | 'unpaid', paidAmount, paidAt
//   queueCalls: { doctorUid, clinicId, type, appointmentId, patientName, message, handled, createdAt, createdBy }

import {
  collection, query, where, onSnapshot, doc, serverTimestamp, deleteField, orderBy, limit,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc, updateDoc } from '@/lib/offlineFirestore';

const DOCTOR_FIELDS = ['doctorId', 'doctorUID', 'doctorID'];

/** Statuses that free the slot and don't count toward the day's work or money. */
export const isInactiveStatus = (status) => {
  const st = String(status || '').toLowerCase();
  return st === 'cancelled' || st === 'no_show';
};

export const queueOf = (a) => {
  const q = a?.queueStatus;
  return q === 'waiting' || q === 'in_room' || q === 'done' ? q : null;
};

export const QUEUE_INFO = {
  in_room: { ar: 'عند الدكتور', en: 'With doctor', color: '#2563eb', bg: '#dbeafe' },
  waiting: { ar: 'في الانتظار', en: 'Waiting', color: '#d97706', bg: '#fef3c7' },
  done: { ar: 'خلص', en: 'Done', color: '#059669', bg: '#d1fae5' },
};

export const STATUS_INFO = {
  pending: { ar: 'قيد الانتظار', en: 'Pending', color: '#f59e0b', bg: '#fef3c7' },
  confirmed: { ar: 'مؤكد', en: 'Confirmed', color: '#3b82f6', bg: '#dbeafe' },
  arrived: { ar: 'وصل', en: 'Arrived', color: '#8b5cf6', bg: '#ede9fe' },
  completed: { ar: 'مكتمل', en: 'Completed', color: '#10b981', bg: '#d1fae5' },
  cancelled: { ar: 'ملغي', en: 'Cancelled', color: '#ef4444', bg: '#fee2e2' },
  no_show: { ar: 'ما جاش', en: 'No-show', color: '#78716c', bg: '#f5f5f4' },
};

export const label = (info, isAr) => (info ? (isAr ? info.ar : info.en) : '');

export const isPaid = (a) => a?.paymentStatus === 'paid';

/** Amount due for an appointment, across the field names the apps have used. */
export const apptTotal = (a) =>
  Number(a?.totalCost || a?.totalAmount || a?.fees || a?.doctorPrice || 0) || 0;

/** Money actually collected (paid and not cancelled / no-show). */
export const collectedAmount = (a) => {
  if (!isPaid(a) || isInactiveStatus(a?.status)) return 0;
  return Number(a.paidAmount || 0) || apptTotal(a);
};

const cleanTime = (t) => String(t || '99:99').replace(/[^0-9:]/g, '');
const byTime = (a, b) => cleanTime(a.time).localeCompare(cleanTime(b.time));
const millis = (v) => v?.toMillis?.() ?? (v?.seconds ? v.seconds * 1000 : 0);
const byMillis = (field) => (a, b) => millis(a[field]) - millis(b[field]);

/**
 * Split a day's appointments the way the doctor sees the clinic:
 * with the doctor now → waiting (by booking time) → not arrived yet → finished; inactive last.
 */
export function partitionQueue(list) {
  const inRoom = [], waiting = [], notArrived = [], done = [], inactive = [];
  (list || []).forEach((a) => {
    const st = String(a.status || 'pending').toLowerCase();
    if (isInactiveStatus(st)) return inactive.push(a);
    const q = queueOf(a);
    if (q === 'in_room') inRoom.push(a);
    else if (q === 'waiting') waiting.push(a);
    else if (q === 'done' || st === 'completed') done.push(a);
    else notArrived.push(a);
  });
  inRoom.sort(byMillis('enteredAt'));
  waiting.sort(byTime);
  notArrived.sort(byTime);
  done.sort((a, b) => byMillis('finishedAt')(b, a));
  return { inRoom, waiting, notArrived, done, inactive };
}

/**
 * Shared day-appointment subscription.
 *
 * One set of listeners is kept per (doctor, date, clinic) and shared by every
 * component that needs it. Navigating dashboard ⇄ appointments reuses the
 * already-warm snapshot instead of tearing down and re-querying Firestore.
 */
const DAY_TEARDOWN_MS = 45 * 1000;
const daySubscriptions = new Map();

function ensureDaySubscription(key, doctorUid, clinicId, date) {
  let entry = daySubscriptions.get(key);
  if (entry) return entry;

  entry = {
    subscribers: new Set(),
    parts: {},
    unsubs: [],
    last: [],
    timer: null,
    onError: null,
    emit: null,
  };

  entry.emit = () => {
    const map = new Map();
    Object.values(entry.parts).forEach((rows) => rows.forEach((r) => map.set(r.id, r)));
    const rows = Array.from(map.values()).sort(byTime);
    entry.last = rows;
    entry.subscribers.forEach((fn) => {
      try { fn(rows); } catch {}
    });
  };

  entry.unsubs = DOCTOR_FIELDS.map((field) => {
    let q = query(collection(db, 'appointments'), where(field, '==', doctorUid), where('date', '==', date));
    if (clinicId) q = query(q, where('clinicId', '==', clinicId));
    return onSnapshot(
      q,
      (snap) => {
        entry.parts[field] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        entry.emit();
      },
      (err) => {
        console.warn(`[clinicQueue] ${field} listener error`, err?.message);
        entry.parts[field] = [];
        entry.emit();
        entry.onError?.(err);
      },
    );
  });

  daySubscriptions.set(key, entry);
  return entry;
}

/**
 * Live listener on one day's appointments for this doctor (all three doctor-id spellings).
 * Returns an unsubscribe function.
 */
export function subscribeDayAppointments({ doctorUid, clinicId = null, date }, onChange, onError) {
  if (!doctorUid || !date) return () => {};

  const key = `${doctorUid}|${date}|${clinicId || ''}`;
  const entry = ensureDaySubscription(key, doctorUid, clinicId, date);
  entry.onError = onError || entry.onError;

  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }

  entry.subscribers.add(onChange);
  // Instant hydration from the warm snapshot.
  if (entry.last.length) onChange(entry.last);

  return () => {
    entry.subscribers.delete(onChange);
    if (entry.subscribers.size > 0) return;
    entry.timer = setTimeout(() => {
      if (entry.subscribers.size > 0) return;
      entry.unsubs.forEach((u) => { try { u(); } catch {} });
      daySubscriptions.delete(key);
    }, DAY_TEARDOWN_MS);
  };
}

const apptRef = (id) => doc(db, 'appointments', id);

/** Same transitions the assistant app writes. */
export async function setQueueStatus(appt, next) {
  const now = serverTimestamp();
  const updates = { queueStatus: next, updatedAt: now };
  const status = String(appt.status || 'pending').toLowerCase();
  if (next === 'waiting') {
    updates.arrivedAt = now;
    if (status === 'pending') updates.status = 'confirmed';
  } else if (next === 'in_room') {
    updates.enteredAt = now;
    if (!appt.arrivedAt) updates.arrivedAt = now;
    if (status === 'pending') updates.status = 'confirmed';
  } else if (next === 'done') {
    updates.finishedAt = now;
    updates.status = 'completed';
  } else {
    updates.arrivedAt = deleteField();
    updates.enteredAt = deleteField();
    updates.finishedAt = deleteField();
  }
  await updateDoc(apptRef(appt.id), updates);
}

export async function setNoShow(appt, noShow) {
  await updateDoc(apptRef(appt.id), {
    status: noShow ? 'no_show' : 'confirmed',
    queueStatus: null,
    noShowAt: noShow ? serverTimestamp() : deleteField(),
    updatedAt: serverTimestamp(),
  });
}

export async function setPaid(appt, paid) {
  await updateDoc(apptRef(appt.id), {
    paymentStatus: paid ? 'paid' : 'unpaid',
    paidAmount: paid ? apptTotal(appt) : 0,
    paidAt: paid ? serverTimestamp() : deleteField(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * "اللي بعده": finish whoever is inside, then ask the assistant to send in the next patient.
 * `target` is optional: a specific waiting patient the doctor picked by name.
 */
export async function callNextPatient({ doctorUid, clinicId = null, currentUid, inRoom = [], target = null }) {
  await Promise.all(inRoom.map((a) => setQueueStatus(a, 'done')));
  const ref = await addDoc(collection(db, 'queueCalls'), {
    doctorUid,
    clinicId: clinicId ?? null,
    type: 'next',
    appointmentId: target?.id ?? null,
    patientName: target?.patientName ?? null,
    handled: false,
    createdAt: serverTimestamp(),
    createdBy: currentUid || doctorUid,
  });
  return ref?.id;
}

/** Quick requests to the assistant (same `queueCalls` collection, with a `type`). */
export const CLINIC_REQUESTS = {
  labs: { ar: 'هات التحاليل', en: 'Bring the labs', sentAr: 'طلبت التحاليل والأشعة', sentEn: 'Asked for labs and X-rays' },
  need_someone: { ar: 'محتاج حد', en: 'Need someone', sentAr: 'طلبت حد يدخلك', sentEn: 'Asked someone to come in' },
  stop_booking: { ar: 'وقّف الحجز', en: 'Stop booking', sentAr: 'قلت للمساعد يوقف الحجز النهارده', sentEn: 'Told the assistant to stop booking today' },
  custom: { ar: 'رسالة', en: 'Message', sentAr: 'بعت رسالة للمساعد', sentEn: 'Sent a message to the assistant' },
};

export async function sendClinicRequest({ doctorUid, clinicId = null, currentUid, type, message = null, patient = null }) {
  const ref = await addDoc(collection(db, 'queueCalls'), {
    doctorUid,
    clinicId: clinicId ?? null,
    type,
    message: message ? String(message).slice(0, 300) : null,
    appointmentId: patient?.id ?? null,
    patientName: patient?.patientName ?? null,
    handled: false,
    createdAt: serverTimestamp(),
    createdBy: currentUid || doctorUid,
  });
  return ref?.id;
}

/** Latest call this doctor sent, so the UI can show "sent" → "assistant got it". */
export function subscribeLatestQueueCall(doctorUid, onChange) {
  if (!doctorUid) return () => {};
  const q = query(
    collection(db, 'queueCalls'),
    where('doctorUid', '==', doctorUid),
    orderBy('createdAt', 'desc'),
    limit(1),
  );
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs[0] ? { id: snap.docs[0].id, ...snap.docs[0].data() } : null),
    (err) => {
      // Needs a (doctorUid, createdAt desc) index; without it the button still works, just no receipt.
      console.warn('[clinicQueue] latest call listener error', err?.message);
      onChange(null);
    },
  );
}

/** Minutes since a Firestore timestamp, or null. */
export const minutesSince = (ts) => {
  const ms = millis(ts);
  return ms ? Math.max(0, Math.floor((Date.now() - ms) / 60000)) : null;
};

/** "9:30 م" / "9:30 PM" from "21:30". */
export const format12h = (hhmm, isAr = true) => {
  const m = String(hhmm || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return '';
  let h = Number(m[1]);
  const suffix = h >= 12 ? (isAr ? 'م' : 'PM') : (isAr ? 'ص' : 'AM');
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suffix}`;
};

/** Clock time of a Firestore timestamp, 12h. */
export const clockOf = (ts, isAr = true) => {
  const ms = millis(ts);
  if (!ms) return null;
  const d = new Date(ms);
  return format12h(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, isAr);
};

const RELATIONS = {
  son: { ar: 'ابن', en: 'Son' },
  wife: { ar: 'زوجة', en: 'Wife' },
  mom: { ar: 'أم', en: 'Mom' },
  dad: { ar: 'أب', en: 'Dad' },
};

/** Patient name with the family relation, e.g. "سارة (ابن)". */
export const nameWithRelation = (a, isAr = true) => {
  const n = a?.patientName || (isAr ? 'مريض' : 'Patient');
  const rel = a?.familyRelation;
  if (!rel || rel === 'himself' || typeof rel !== 'string') return n;
  const lbl = RELATIONS[rel] ? (isAr ? RELATIONS[rel].ar : RELATIONS[rel].en) : rel;
  return `${n} (${lbl})`;
};

/** Local YYYY-MM-DD. */
export const toYMD = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
