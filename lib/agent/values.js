// Reads dates, times, phones and names the way the model or the doctor writes them. Cairo time throughout.
import { addDays, digits, normalize, whenOf } from '../askShafy/doctorContext.js';

export const latinDigits = (v) => String(v ?? '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

const WEEKDAYS = { احد: 0, اتنين: 1, اثنين: 1, تلات: 2, ثلاثاء: 2, اربع: 3, اربعاء: 3, خميس: 4, جمعه: 5, سبت: 6 };
export const weekdayOf = (key) => new Date(`${key}T12:00:00Z`).getUTCDay();
const DAY_AR = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
export const dayName = (key) => DAY_AR[weekdayOf(key)];

/** 'YYYY-MM-DD' or null. Accepts Arabic digits, النهارده / بكرة / بعد بكرة and weekday names. */
export function parseDay(value, now = new Date()) {
  const s = normalize(latinDigits(value));
  const today = whenOf(now).key;
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const key = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const d = new Date(`${key}T12:00:00Z`);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === key ? key : null;
  }
  if (/بعد (بكر|غد)/.test(s)) return addDays(today, 2);
  if (/بكر[هاة]|غدا|tomorrow/.test(s)) return addDays(today, 1);
  if (/النهارد|اليوم|today/.test(s)) return today;
  for (const [name, n] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`(^|\\s|ال)${name}($|\\s)`).test(s)) return addDays(today, ((n - weekdayOf(today) + 7) % 7) || 7);
  }
  return null;
}

/** 'HH:MM' (24h) or null. "5 م" and "5 pm" are evening; a bare "17:00" stays as it is. */
export function parseTime(value) {
  const s = normalize(latinDigits(value));
  const m = s.match(/(\d{1,2})(?::(\d{2}))?/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const evening = /مساء|بالليل|العصر|المغرب|العشاء|الظهر|(^|[\s\d])م($|\s)|pm/.test(s);
  const morning = /صباح|الصبح|(^|[\s\d])ص($|\s)|am/.test(s);
  if (evening && h < 12) h += 12;
  if (morning && h === 12) h = 0;
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}

/** Same stored format as the patient forms: +20 and the number without its leading zero. Null if not a phone. */
export function storedPhone(value) {
  const d = digits(latinDigits(value)).replace(/^0+/, '');
  if (d.length < 8 || d.length > 13) return null;
  return d.startsWith('20') ? `+${d}` : `+20${d}`;
}

/** Every way the app's forms store this phone, for duplicate checks. */
export const phoneForms = (stored) => {
  const local = digits(stored).replace(/^20/, '');
  return [`+20${local}`, `20${local}`, `0${local}`];
};

export const minutesOf = (hm) => { const [h = 0, m = 0] = String(hm || '').split(':').map(Number); return h * 60 + m; };
const hm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const bookableClinics = (doctor) => (Array.isArray(doctor?.clinics) ? doctor.clinics : [])
  .filter((c) => c?.id && c.id !== 'online_consultation' && c.active !== false);

/** Free times of a clinic on a day; null when the clinic has no hours set for it to be checked against. */
export function freeTimes(clinic, day, taken, now = new Date()) {
  const cfg = clinic?.working_hours?.[DAY_KEYS[weekdayOf(day)]];
  if (!cfg || typeof cfg !== 'object') return null;
  if (!cfg.open) return [];
  const configured = Number(clinic.appointmentDuration || clinic.working_hours?.appointmentDuration);
  const step = configured > 0 ? configured : 30;
  const current = whenOf(now);
  const out = [];
  for (let t = minutesOf(cfg.start || '09:00'); t + step <= minutesOf(cfg.end || '17:00'); t += step) {
    if (!taken.has(t) && (day > current.key || t > minutesOf(current.hm))) out.push(hm(t));
  }
  return out;
}
