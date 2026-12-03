// Free-slot search and one-tap follow-up booking (same rules as the mobile app).
// clinic.working_hours[day] = { open, start, end };
// duration = clinic.appointmentDuration || working_hours.appointmentDuration || 30 min.

import { collection, query, where, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc } from '@/lib/offlineFirestore';
import { isInactiveStatus, toYMD } from './queue';

const pad = (n) => String(n).padStart(2, '0');
const weekdayKey = (d) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
const mins = (hhmm) => {
  const [h = 0, m = 0] = String(hhmm || '').split(':').map((x) => parseInt(x, 10) || 0);
  return h * 60 + m;
};
const hhmm = (t) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
const DAY_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const dayLabel = (ymd, isAr = true) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  if (ymd === toYMD(new Date())) return isAr ? 'النهارده' : 'Today';
  if (ymd === toYMD(tmr)) return isAr ? 'بكرة' : 'Tomorrow';
  return `${(isAr ? DAY_AR : DAY_EN)[dt.getDay()]} ${d}/${m}`;
};

/** Physical clinic to book in: the appointment's own clinic, else the first active one. */
export const pickClinic = (doctor, clinicId) => {
  const list = (doctor?.clinics || []).filter((c) => c.id !== 'online_consultation');
  return list.find((c) => c.id === clinicId) || list.find((c) => c.active !== false) || list[0] || null;
};

/** Configured visit length for a clinic, in minutes. */
export const slotMinutes = (clinic) => {
  const v = Number(clinic?.appointmentDuration || clinic?.working_hours?.appointmentDuration);
  return Number.isFinite(v) && v > 0 ? v : 30;
};

async function takenTimes(doctorUid, date) {
  const snaps = await Promise.all(['doctorId', 'doctorUID', 'doctorID'].map((f) =>
    getDocs(query(collection(db, 'appointments'), where(f, '==', doctorUid), where('date', '==', date)))));
  const taken = new Set();
  snaps.forEach((s) => s.docs.forEach((d) => {
    const a = d.data();
    if (!isInactiveStatus(a.status)) taken.add(mins(a.time));
  }));
  return taken;
}

/**
 * First free slot per day starting `afterDays` days from today, looking `searchDays` ahead.
 * Returns up to `max` slots: [{ date, time }].
 */
export async function findFreeSlots({ doctorUid, clinic, afterDays, searchDays = 10, max = 4 }) {
  if (!clinic) return [];
  const wh = clinic.working_hours || {};
  const step = slotMinutes(clinic);
  const out = [];
  const now = new Date();
  for (let i = afterDays; i < afterDays + searchDays && out.length < max; i++) {
    const day = new Date(); day.setDate(day.getDate() + i);
    const cfg = wh[weekdayKey(day)];
    if (!cfg || !cfg.open) continue;
    const date = toYMD(day);
    const taken = await takenTimes(doctorUid, date);
    const nowMin = i === 0 ? now.getHours() * 60 + now.getMinutes() + 15 : -1;
    for (let t = mins(cfg.start); t + step <= mins(cfg.end); t += step) {
      if (t > nowMin && !taken.has(t)) {
        out.push({ date, time: hhmm(t) });
        break; // one suggestion per day reads better than four on the same morning
      }
    }
  }
  return out;
}

/** Book a confirmed follow-up ("إعادة كشف") for the patient of `orig` at the chosen slot. */
export async function bookFollowUp({ doctorUid, doctor, clinic, orig, slot }) {
  const price = Number(doctor?.followUpPrice || 0);
  const taken = await takenTimes(doctorUid, slot.date);
  if (taken.has(mins(slot.time))) throw new Error('slot_taken');
  const ref = await addDoc(collection(db, 'appointments'), {
    patientId: orig.patientId || null,
    patientUid: orig.patientId || null,
    patientName: orig.patientName || '',
    patientPhone: orig.patientPhone || orig.patientMobile || '',
    familyRelation: orig.familyRelation || null,
    doctorId: doctorUid, doctorUID: doctorUid,
    doctorName_ar: doctor?.name_ar || '', doctorName_en: doctor?.name_en || '',
    doctorPrice: price,
    date: slot.date, time: slot.time,
    appointmentType: 'followup', bookingType: 'followup', type: 'followup',
    clinicId: clinic?.id || orig.clinicId || '',
    isOnline: false,
    extraFees: [], additionalFees: 0,
    totalAmount: price, totalCost: price,
    note: 'إعادة كشف — حجزها الدكتور من شاشة الكشف',
    status: 'confirmed',
    source: 'Doctor_Web',
    fromDoctorApp: true,
    followUpOf: orig.id,
    createdAt: serverTimestamp(),
  });
  return ref?.id;
}
