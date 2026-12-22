// What Shafy can look up and what it can propose. Proposals are only checked here, never executed.
import { normalize, whenOf } from '../askShafy/doctorContext.js';
import { latinDigits, parseDay, parseTime, storedPhone } from './values.js';

const text = (description) => ({ type: 'string', description });
const tool = (name, description, properties, required = Object.keys(properties)) => ({
  type: 'function', function: { name, description, parameters: { type: 'object', properties, required } },
});

/** Fields the agent may change on a patient. `list` fields can be added to without losing what is there. */
export const PATIENT_FIELDS = {
  phone: { ar: 'التليفون', en: 'Phone' }, age: { ar: 'السن', en: 'Age' },
  gender: { ar: 'النوع', en: 'Gender' }, address: { ar: 'العنوان', en: 'Address' },
  bloodType: { ar: 'فصيلة الدم', en: 'Blood type' }, weight: { ar: 'الوزن', en: 'Weight' }, height: { ar: 'الطول', en: 'Height' },
  bloodPressure: { ar: 'الضغط', en: 'Blood pressure' },
  allergies: { ar: 'الحساسية', en: 'Allergies', list: true }, conditions: { ar: 'الأمراض', en: 'Conditions', list: true },
  medications: { ar: 'الأدوية الحالية', en: 'Current medications', list: true }, notes: { ar: 'ملاحظات', en: 'Notes', list: true },
};

/** Pages Shafy can open. */
export const PAGES = {
  appointments: { href: '/appointments', ar: 'المواعيد', en: 'Appointments' },
  patients: { href: '/patients', ar: 'المرضى', en: 'Patients' },
  reports: { href: '/patient-reports', ar: 'التقارير', en: 'Reports' },
  finance: { href: '/finance/daily', ar: 'التقارير المالية', en: 'Finance' },
  statistics: { href: '/clinic-reports', ar: 'إحصائيات العيادة', en: 'Clinic analytics' },
  settings: { href: '/settings', ar: 'الإعدادات', en: 'Settings' },
};

// Patients are named, never identified by the model: it invents ids. The server finds the record.
const WHO = text('patient name exactly as the doctor said it, or phone');
const DAY = text('YYYY-MM-DD');
const TIME = text('HH:MM, 24 hours');
const CURRENT = text('YYYY-MM-DD of the existing appointment, only if the doctor said it');
export const TOOLS = [
  tool('get_patient_file', 'Look up one patient: health details, latest reports and upcoming appointments', { patient: WHO }),
  tool('list_appointments', 'Look up the appointments on one day', { date: DAY }),
  tool('find_free_slots', 'Look up the free appointment times on one day', { date: DAY }),
  tool('book_appointment', 'Propose booking an existing patient', {
    patient: WHO, date: DAY, time: TIME, type: { type: 'string', enum: ['checkup', 'followup'], description: 'followup only if the doctor says إعادة or متابعة' },
  }, ['patient', 'date', 'time']),
  tool('reschedule_appointment', 'Propose moving an existing appointment to a new date and time', { patient: WHO, currentDate: CURRENT, date: DAY, time: TIME }, ['patient', 'date', 'time']),
  tool('cancel_appointment', 'Propose cancelling an existing appointment', { patient: WHO, currentDate: CURRENT }, ['patient']),
  tool('set_appointment_status', 'Propose marking an existing appointment as confirmed, or that the patient did not come (no_show)', {
    patient: WHO, status: { type: 'string', enum: ['confirmed', 'no_show'] }, currentDate: CURRENT,
  }, ['patient', 'status']),
  tool('add_patient', 'Propose adding a new patient', { name: text('full name'), phone: text('phone number exactly as given'), age: text('age in years'), gender: { type: 'string', enum: ['male', 'female'] } }, ['name', 'phone']),
  tool('update_patient', 'Propose changing one field of a patient', {
    patient: WHO, field: { type: 'string', enum: Object.keys(PATIENT_FIELDS) }, value: text('new value only'),
    mode: { type: 'string', enum: ['add', 'replace'], description: 'add keeps the old value of lists such as allergies' },
  }, ['patient', 'field', 'value']),
  tool('draft_report', 'Propose a visit report or prescription (روشتة) using ONLY what the doctor dictated', {
    patient: WHO, complaint: text('complaint'), findings: text('findings'), diagnosis: text('diagnosis'), plan: text('plan and instructions'),
    medications: { type: 'array', items: { type: 'object', properties: { name: text('drug, written as the doctor wrote it'), dose: text('dose'), frequency: text('frequency'), duration: text('duration') }, required: ['name'] } },
  }, ['patient']),
  tool('draft_whatsapp', 'Prepare a WhatsApp message for one patient; the doctor sends it', { patient: WHO, message: text('message in simple Egyptian Arabic') }),
  tool('open_page', 'Open a page of the app, only when the doctor asks to open or go to it. page=patient opens one patient file', {
    page: { type: 'string', enum: ['patient', ...Object.keys(PAGES)] }, patient: WHO,
  }, ['page']),
];

/** Tools that clients released before the second action set cannot show. */
export const NEWER_TOOLS = new Set(['set_appointment_status', 'open_page']);

const clean = (v, max = 1500) => (typeof v === 'string' || typeof v === 'number' ? latinDigits(v).trim().slice(0, max) : '');
const fail = (error) => ({ error });
const REPORT_TEXT = ['complaint', 'findings', 'diagnosis', 'plan'];

function checkSlot(args, now) {
  const date = parseDay(args.date, now);
  const time = parseTime(args.time);
  if (!date) return fail('bad_date');
  if (!time) return fail('bad_time');
  if (`${date} ${time}` <= whenOf(now).sort) return fail('past');
  return { date, time };
}

/** Cleans the values of a proposal: { args } or { error }. Runs on the server and again on the card after an edit. */
export function checkArgs(type, args = {}, now = new Date()) {
  if (type === 'book_appointment' || type === 'reschedule_appointment') {
    const slot = checkSlot(args, now);
    if (slot.error) return slot;
    return { args: { ...slot, ...(type === 'book_appointment' ? { visitType: (args.visitType || args.type) === 'followup' ? 'followup' : 'checkup' } : {}), ...(args.clinicId ? { clinicId: String(args.clinicId) } : {}) } };
  }
  if (type === 'cancel_appointment') return { args: {} };
  if (type === 'set_appointment_status') return ['confirmed', 'no_show'].includes(args.status) ? { args: { status: args.status } } : fail('bad_status');
  if (type === 'add_patient') {
    const name = clean(args.name, 120).replace(/\s+/g, ' ');
    const phone = storedPhone(args.phone);
    const ageText = clean(args.age, 10);
    const age = ageText ? Number(ageText.match(/\d+/)?.[0]) : null;
    if (name.length < 2) return fail('bad_name');
    if (!phone) return fail('bad_phone');
    if (ageText && !(age >= 0 && age <= 120)) return fail('bad_age');
    return { args: { name, phone, age, gender: ['male', 'female'].includes(args.gender) ? args.gender : '' } };
  }
  if (type === 'update_patient') {
    const field = String(args.field || '');
    const info = Object.hasOwn(PATIENT_FIELDS, field) ? PATIENT_FIELDS[field] : null;
    let value = clean(args.value);
    if (!info) return fail('bad_field');
    if (!value) return fail('empty');
    if (field === 'phone') { value = storedPhone(value); if (!value) return fail('bad_phone'); }
    if (field === 'age') { value = Number(value.match(/^\d+/)?.[0] ?? NaN); if (!(value >= 0 && value <= 120)) return fail('bad_age'); }
    if (field === 'gender') {
      const g = normalize(value);
      value = /^(male|ذكر|راجل)$/.test(g) ? 'male' : /^(female|انثي|ست)$/.test(g) ? 'female' : '';
      if (!value) return fail('bad_gender');
    }
    return { args: { field, value, mode: info.list && args.mode !== 'replace' ? 'add' : 'replace' } };
  }
  if (type === 'draft_report') {
    const out = Object.fromEntries(REPORT_TEXT.map((k) => [k, clean(args[k], 3000)]));
    out.medications = (Array.isArray(args.medications) ? args.medications : [])
      .map((m) => (typeof m === 'string' ? { name: m } : m || {}))
      .map((m) => ({ name: clean(m.name, 120), dose: clean(m.dose, 80), frequency: clean(m.frequency, 80), duration: clean(m.duration, 80), notes: '' }))
      .filter((m) => m.name).slice(0, 15);
    return REPORT_TEXT.some((k) => out[k]) || out.medications.length ? { args: out } : fail('empty');
  }
  if (type === 'draft_whatsapp') {
    const message = clean(args.message, 1500);
    return message ? { args: { message } } : fail('empty');
  }
  return fail('unknown_action');
}

/** The value a patient field will hold after an update. Adding never removes what is already there. */
export function nextFieldValue(current, { value, mode }) {
  const isList = Array.isArray(current);
  const old = (isList ? current : String(current ?? '').split(/[,،\n]/)).map((x) => String(x).trim()).filter(Boolean);
  if (mode !== 'add' || !old.length) return isList && mode === 'add' ? [value] : value;
  if (old.some((x) => normalize(x) === normalize(value))) return current;
  return isList ? [...current, value] : `${String(current).trim()}، ${value}`;
}
