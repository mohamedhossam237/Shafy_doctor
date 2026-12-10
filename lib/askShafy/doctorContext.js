// Builds the clinic data context that Ask Shafy answers from: the doctor's profile,
// practice statistics, appointments, recent reports and any patient named in the question.
// Pure functions only, so they can be tested without Firestore.

import { dentalAppointmentAmount, isDentistProfile, revenueByDentalProcedure } from '../dental.js';

/** Decodes a Firestore REST value (including arrays and maps) to plain JS. */
export function decodeFirestoreValue(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeFirestoreValue);
  if ('mapValue' in v) return decodeFirestoreFields(v.mapValue.fields || {});
  return null;
}

export function decodeFirestoreFields(fields = {}) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) out[key] = decodeFirestoreValue(value);
  return out;
}

export const asDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object' && 'seconds' in v) return new Date(v.seconds * 1000);
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
};
// All days and times are Egypt (Africa/Cairo) wall-clock time, whatever the server's time zone.
const CAIRO_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const CAIRO_WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', weekday: 'long' });
const DAY_KEY = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** { key: 'YYYY-MM-DD', hm: 'HH:MM' | '', sort } in Cairo time, from a Timestamp/ISO value or a 'YYYY-MM-DD' day (+ 'HH:MM' time). */
export function whenOf(value, time) {
  if (typeof value === 'string' && DAY_KEY.test(value.trim())) {
    const [, y, m, d] = value.trim().match(DAY_KEY);
    const key = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const t = String(time || '').match(/^(\d{1,2}):(\d{2})/);
    const hm = t ? `${t[1].padStart(2, '0')}:${t[2]}` : '';
    return { key, hm, sort: `${key} ${hm}` };
  }
  const date = asDate(value);
  if (!date) return null;
  const p = Object.fromEntries(CAIRO_PARTS.formatToParts(date).map((x) => [x.type, x.value]));
  const key = `${p.year}-${p.month}-${p.day}`;
  const hm = `${p.hour}:${p.minute}`;
  return { key, hm, sort: `${key} ${hm}` };
}
/** Adds whole days to a 'YYYY-MM-DD' key. */
export const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const day = (w) => w?.key || '—';
const dayTime = (w) => (w ? `${w.key}${w.hm ? ` ${w.hm}` : ''}` : '—');
const bySortDesc = (getWhen) => (a, b) => String(getWhen(b)?.sort || '').localeCompare(String(getWhen(a)?.sort || ''));
const clip = (s, n) => {
  const str = String(s ?? '').replace(/\s+/g, ' ').trim();
  return str.length > n ? `${str.slice(0, n)}…` : str;
};

export const normalize = (s) => String(s || '').toLowerCase().replace(/[ً-ْ]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
export const digits = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '');

const reportWhen = (r) => whenOf(r.date) || whenOf(r.dateStr) || whenOf(r.createdAt);
// Bookings are stored either with appointmentDate (Timestamp) or as date 'YYYY-MM-DD' + time 'HH:MM'.
export const apptWhen = (a) => whenOf(a.appointmentDate) || whenOf(a.date, a.time) || whenOf(a.dateStr, a.timeStr || a.time);
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function medsOf(r) {
  return [...list(r.medications), ...list(r.medicationsList)]
    .map((m) => (typeof m === 'string' ? m : [m?.name, m?.dose, m?.frequency, m?.duration].filter(Boolean).join(' ')))
    .map((m) => clip(m, 80))
    .filter(Boolean);
}
function testsOf(r) {
  return [...list(r.tests), ...list(r.testsList)]
    .map((t) => {
      if (typeof t === 'string') return { name: t };
      return { name: t?.test || t?.name || '', result: t?.result || '', unit: t?.unit || '', ref: t?.refRange || '', flag: t?.flag || '', notes: t?.notes || '' };
    })
    .filter((t) => t.name);
}
const testLine = (t) => `${t.name}${t.result ? `: ${t.result}${t.unit ? ` ${t.unit}` : ''}` : ''}${t.ref ? ` (ref ${t.ref})` : ''}${t.flag ? ` [${t.flag}]` : ''}`;
const isAbnormalFlag = (flag) => {
  const f = String(flag || '').trim().toLowerCase();
  return /^(h|l|hh|ll|a|\*)$/.test(f) || /high|low|abnormal|crit|مرتفع|منخفض|غير طبيعي|حرج/.test(f);
};

function vitalsOf(r) {
  const parts = [];
  if (r.vitalsBP) parts.push(`BP ${r.vitalsBP}`);
  if (r.vitalsHR) parts.push(`HR ${r.vitalsHR}`);
  if (r.vitalsTemp) parts.push(`Temp ${r.vitalsTemp}`);
  if (r.vitalsSpO2) parts.push(`SpO2 ${r.vitalsSpO2}`);
  if (r.vitalsWEIGHT) parts.push(`Wt ${r.vitalsWEIGHT}`);
  if (r.vitalsHEIGHT) parts.push(`Ht ${r.vitalsHEIGHT}`);
  if (r.vitalsBMI) parts.push(`BMI ${r.vitalsBMI}`);
  for (const f of list(r.extraVitalsFields)) if (f?.value) parts.push(`${f.label || f.key} ${f.value}`);
  return parts.join(', ');
}
const reportTitle = (r) => r.titleEn || r.titleAr || r.title || (r.type === 'lab' ? 'Lab report' : 'Clinical report');

/** One-line summary of a report for lists. */
function reportLine(r) {
  const meds = medsOf(r);
  const tests = testsOf(r);
  return `- ${day(reportWhen(r))} — ${r.patientName || '—'} — ${reportTitle(r)}`
    + (r.chiefComplaint ? ` • CC: ${clip(r.chiefComplaint, 80)}` : '')
    + (r.diagnosis ? ` • Dx: ${clip(r.diagnosis, 100)}` : '')
    + (meds.length ? ` • Rx: ${meds.slice(0, 4).join('; ')}` : '')
    + (tests.length ? ` • Tests: ${tests.slice(0, 4).map(testLine).join('; ')}` : '');
}

/** Full detail of a report for a matched patient. */
function reportDetail(r) {
  const meds = medsOf(r);
  const tests = testsOf(r);
  const vitals = vitalsOf(r);
  const followUp = whenOf(r.followUp);
  return [
    `  Report ${day(reportWhen(r))} — ${reportTitle(r)}${r.type === 'lab' && r.labName ? ` (lab: ${r.labName})` : ''}`,
    r.chiefComplaint && `    Chief complaint: ${clip(r.chiefComplaint, 300)}`,
    vitals && `    Vitals: ${vitals}`,
    r.findings && `    Findings: ${clip(r.findings, 400)}`,
    r.diagnosis && `    Diagnosis: ${clip(r.diagnosis, 300)}`,
    r.procedures && `    Procedures: ${clip(r.procedures, 200)}`,
    meds.length && `    Medications: ${meds.join('; ')}`,
    tests.length && `    Tests: ${tests.map(testLine).join('; ')}`,
    r.interpretation && `    Interpretation: ${clip(r.interpretation, 300)}`,
    r.notes && `    Notes: ${clip(r.notes, 300)}`,
    followUp && `    Follow-up: ${day(followUp)}`,
  ].filter(Boolean).join('\n');
}

function patientProfile(p) {
  const flags = [
    p.isDiabetic && 'diabetic', p.isSmoker && 'smoker', p.drinksAlcohol && 'drinks alcohol',
    p.hadSurgeries && 'previous surgeries', p.familyHistory && 'relevant family history', p.isPregnant && 'pregnant',
  ].filter(Boolean);
  return [
    `Patient: ${p.name || '—'}${p.age ? `, ${p.age} y` : ''}${p.gender ? `, ${p.gender}` : ''}${p.phone ? `, phone ${p.phone}` : ''}`,
    p.bloodType && `  Blood type: ${p.bloodType}`,
    p.allergies && `  Allergies: ${clip(p.allergies, 200)}`,
    p.conditions && `  Conditions: ${clip(p.conditions, 300)}`,
    p.medications && `  Current medications: ${clip(p.medications, 300)}`,
    flags.length && `  Risk flags: ${flags.join(', ')}`,
    p.maritalStatus && `  Marital status: ${p.maritalStatus}`,
    whenOf(p.lastVisit) && `  Last visit: ${day(whenOf(p.lastVisit))}`,
    whenOf(p.createdAt) && `  Registered: ${day(whenOf(p.createdAt))}`,
  ].filter(Boolean).join('\n');
}

/**
 * People named in the message: matched by full name / first two name words, or by 7+ phone digits.
 * Searches the patient list first, then names that only appear on reports or appointments.
 */
export function matchPatients(message, { patients = [], reports = [], appointments = [] }, max = 3) {
  const msg = normalize(message);
  const msgDigits = digits(message);
  if (!msg) return [];
  const candidates = [
    ...patients.map((p) => ({ id: p._id, name: p.name, phone: p.phone, patient: p })),
    ...reports.map((r) => ({ id: r.patientID, name: r.patientName })),
    ...appointments.map((a) => ({ id: a.patientID || a.patientUID, name: a.patientName, phone: a.patientPhone })),
  ];
  const found = [];
  for (const c of candidates) {
    const n = normalize(c.name);
    const phone = digits(c.phone);
    const words = n.split(' ').filter((w) => w.length > 1);
    const byName = words.length >= 2 ? msg.includes(words.slice(0, 2).join(' ')) : n.length >= 4 && msg.includes(n);
    const byPhone = phone.length >= 7 && msgDigits.length >= 7 && (phone.endsWith(msgDigits) || msgDigits.endsWith(phone));
    if (!byName && !byPhone) continue;
    const known = found.some((f) => (c.id && f.id === c.id) || (n && normalize(f.name) === n));
    if (!known) found.push(c);
    if (found.length >= max) break;
  }
  return found.map((person) => {
    const n = normalize(person.name);
    const same = (id, name) => (person.id && id === person.id) || (n && normalize(name) === n);
    return {
      ...person,
      reports: reports.filter((r) => same(r.patientID, r.patientName))
        .sort(bySortDesc(reportWhen)).slice(0, 8),
      appointments: appointments.filter((a) => same(a.patientID || a.patientUID, a.patientName))
        .sort(bySortDesc(apptWhen)).slice(0, 8),
    };
  });
}

function topCounts(values, n) {
  const counts = new Map();
  for (const v of values) {
    const key = clip(v, 80);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => `${k} (${c})`).join('، ') || '—';
}

/**
 * Plain-text context for the model.
 * Returns { text, matchedPatients, counts }.
 */
export function buildDoctorContext({ doctor = {}, patients = [], reports = [], appointments = [], message = '', financialSummary = '', now = new Date() }) {
  const nowWhen = whenOf(now);
  const today = nowWhen.key;
  const lastUpcoming = addDays(today, 14);
  const monthAgo = addDays(today, -29);
  const dentist = isDentistProfile(doctor);

  const name = doctor.name_en || doctor.name_ar || doctor.name || 'Doctor';
  const specialty = doctor.specialty_en || doctor.specialty_ar || doctor.specialty || '';
  const subs = list(doctor.subspecialties_detail).map((s) => (typeof s === 'string' ? s : s?.name_en || s?.name_ar || '')).filter(Boolean);
  const clinics = list(doctor.clinics).filter((c) => c && c.active !== false)
    .map((c, i) => `- ${c.name_en || c.name_ar || c.name || `Clinic ${i + 1}`}${c.address_en || c.address_ar || c.address ? ` — ${c.address_en || c.address_ar || c.address}` : ''}${c.phone ? ` — ${c.phone}` : ''}`);
  const services = list(doctor.extraServices).filter((s) => s && s.active !== false)
    .map((s) => `${s.name_en || s.name_ar || s.name} ${Number(s.price || 0)} EGP`);
  const profile = [
    `Doctor: ${name}${doctor.name_ar && doctor.name_ar !== name ? ` (${doctor.name_ar})` : ''}`,
    `Specialty: ${specialty || 'not set'}${subs.length ? `; subspecialties: ${subs.join(', ')}` : ''}`,
    (doctor.qualifications_en || doctor.qualifications_ar) && `Qualifications: ${clip(doctor.qualifications_en || doctor.qualifications_ar, 300)}`,
    (doctor.university_en || doctor.university_ar) && `University: ${doctor.university_en || doctor.university_ar}`,
    doctor.graduationYear && `Graduation year: ${doctor.graduationYear}`,
    doctor.experienceYears && `Years of experience: ${doctor.experienceYears}`,
    (doctor.bio_en || doctor.bio_ar) && `Bio: ${clip(doctor.bio_en || doctor.bio_ar, 300)}`,
    `Prices: check-up ${Number(doctor.checkupPrice || 0) || 'not set'}${doctor.checkupPrice ? ' EGP' : ''}, follow-up ${Number(doctor.followUpPrice || 0) || 'not set'}${doctor.followUpPrice ? ' EGP' : ''}${services.length ? `; extra services: ${services.join(', ')}` : ''}`,
    `Active clinics:\n${clinics.join('\n') || '—'}`,
  ].filter(Boolean).join('\n');

  // Appointments
  const appts = appointments.map((a) => ({ ...a, _w: apptWhen(a) })).filter((a) => a._w);
  const bySortAsc = (a, b) => a._w.sort.localeCompare(b._w.sort);
  const todays = appts.filter((a) => a._w.key === today).sort(bySortAsc);
  const upcoming = appts.filter((a) => a._w.key > today && a._w.key <= lastUpcoming).sort(bySortAsc);
  const statusCounts = {};
  for (const a of appts.filter((x) => x._w.key >= monthAgo && x._w.key <= today)) {
    const s = String(a.status || 'pending').toLowerCase();
    statusCounts[s] = (statusCounts[s] || 0) + 1;
  }
  const apptLine = (a) => `- ${dayTime(a._w)} — ${a.patientName || '—'} — ${a.status || 'pending'}${a.appointmentType ? ` — ${a.appointmentType}` : ''}${dentist && a.procedure ? ` — dental procedure: ${clip(a.procedure, 100)}${a.tooth ? `, tooth ${clip(a.tooth, 3)}` : ''}${a.sessionNumber ? `, session ${a.sessionNumber}/${a.sessionsTotal || 1}` : ''}` : ''}${a.queueNumber ? ` — #${a.queueNumber}` : ''}${a.clinicName ? ` — ${a.clinicName}` : ''}`;
  const dentalRevenue = dentist ? revenueByDentalProcedure(appts.filter((a) => (
    a.procedure && a._w.key.slice(0, 7) === today.slice(0, 7) && a._w.key <= today &&
    /^(complete(d)?|done|finished|confirm(ed)?)$/i.test(a.status || '') && dentalAppointmentAmount(a) !== null
  )), dentalAppointmentAmount) : [];

  // Reports and clinical patterns
  const sortedReports = [...reports].sort(bySortDesc(reportWhen));
  const reportsMonth = sortedReports.filter((r) => (reportWhen(r)?.key || '') >= monthAgo);
  const abnormalLabs = reportsMonth
    .map((r) => ({ r, bad: testsOf(r).filter((t) => isAbnormalFlag(t.flag)) }))
    .filter((x) => x.bad.length).slice(0, 8)
    .map(({ r, bad }) => `- ${day(reportWhen(r))} — ${r.patientName || '—'}: ${bad.slice(0, 5).map(testLine).join('; ')}`);
  const newPatientsMonth = patients.filter((p) => (whenOf(p.createdAt)?.key || '') >= monthAgo).length;

  const matched = matchPatients(message, { patients, reports, appointments });
  const matchedText = matched.map((m) => {
    const p = m.patient || { name: m.name, phone: m.phone };
    const reps = m.reports.map(reportDetail).join('\n') || '  No reports.';
    const aps = m.appointments.map((a) => `  Appointment ${dayTime(apptWhen(a))} — ${a.status || 'pending'}${a.appointmentType ? ` — ${a.appointmentType}` : ''}`).join('\n') || '  No appointments.';
    return `${patientProfile(p)}\n${reps}\n${aps}`;
  });

  const text = [
    `Today: ${today} (${CAIRO_WEEKDAY.format(now)}), time now ${nowWhen.hm} Egypt time. Tomorrow: ${addDays(today, 1)}. Data loaded: ${patients.length} patients, ${reports.length} latest reports, ${appointments.length} appointments.`,
    `DOCTOR PROFILE\n${profile}`,
    `PRACTICE STATISTICS\nPatients: ${patients.length} (new in last 30 days: ${newPatientsMonth}). Reports in last 30 days: ${reportsMonth.length}.\nAppointments in last 30 days by status: ${Object.entries(statusCounts).map(([s, n]) => `${s} ${n}`).join(', ') || 'none'}.\nMost common diagnoses: ${topCounts(sortedReports.map((r) => r.diagnosis), 6)}.\nMost common complaints: ${topCounts(sortedReports.map((r) => r.chiefComplaint), 6)}.\nMost prescribed medications: ${topCounts(sortedReports.flatMap((r) => medsOf(r).map((m) => m.split(' ')[0])), 8)}.`,
    financialSummary && `FINANCIAL DATA\n${financialSummary}`,
    dentist && `DENTAL PROCEDURE BOOKING REVENUE, CURRENT MONTH THROUGH TODAY (confirmed/completed appointments with recorded prices, EGP; these are booked amounts)\n${dentalRevenue.map(([name, { total, count }]) => `- ${clip(name, 100)}: ${count} appointments, ${total} EGP`).join('\n') || 'No priced dental procedures found in the loaded records.'}`,
    `TODAY'S APPOINTMENTS (${todays.length})\n${todays.slice(0, 30).map(apptLine).join('\n') || '—'}`,
    `UPCOMING APPOINTMENTS, NEXT 14 DAYS (${upcoming.length})\n${upcoming.slice(0, 40).map(apptLine).join('\n') || '—'}`,
    `ABNORMAL LAB VALUES, LAST 30 DAYS\n${abnormalLabs.join('\n') || '—'}`,
    `LATEST REPORTS\n${sortedReports.slice(0, 25).map(reportLine).join('\n') || '—'}`,
    matched.length
      ? `PATIENTS MENTIONED IN THE QUESTION (full detail)\n${matchedText.join('\n\n')}`
      : "PATIENT LOOKUP: NO patient in this doctor's records matches a name or phone number in the question. If the question is about a specific person, say they were not found in your records and ask for the exact name or phone number. Say nothing else about that person.",
  ].filter(Boolean).join('\n\n');

  return {
    text,
    matchedPatients: matched.length,
    counts: { patients: patients.length, reports: reports.length, appointments: appointments.length },
  };
}
