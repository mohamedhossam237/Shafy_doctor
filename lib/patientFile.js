// What the patient's page shows: alerts, recorded and missing facts, and visits. No React or Firebase, so it can be tested.
// Same rules as the mobile app's src/lib/patientFile.js; keep the two in step.
import { pastVisits } from './visit/history.js';
import { completed, inactive } from './visit/target.js';

const NONE = /^(لا ?يوجد|لا|مفيش|ما ?فيش|none|no|n\/a|-+)$/i;

export const listText = (v) => (Array.isArray(v) ? v.filter(Boolean).join('، ') : String(v ?? '').trim());
/** Written as "none" is an answer. An empty field is not: nobody asked, or nobody wrote it down. */
export const recorded = (v) => Boolean(listText(v));
const present = (v) => (NONE.test(listText(v)) ? '' : listText(v));

/** What the doctor must see before treating: { t, c } with the text and its color. */
export function patientAlerts(patient, isArabic = true) {
  if (!patient) return [];
  const t = (ar, en) => (isArabic ? ar : en);
  const conditions = present(patient.conditions);
  const out = [];
  if (present(patient.allergies)) out.push({ t: `${t('حساسية', 'Allergy')}: ${present(patient.allergies)}`, c: '#dc2626' });
  if (conditions) out.push({ t: `${t('أمراض مزمنة', 'Chronic conditions')}: ${conditions}`, c: '#b45309' });
  if (present(patient.medications)) out.push({ t: `${t('أدوية حالية', 'Current medications')}: ${present(patient.medications)}`, c: '#2563eb' });
  if (patient.isPregnant) out.push({ t: t('حامل', 'Pregnant'), c: '#db2777' });
  if (patient.isDiabetic && !/سكر|diabet/i.test(conditions)) out.push({ t: t('سكري', 'Diabetic'), c: '#b45309' });
  return out;
}

const GENDERS = { male: ['ذكر', 'Male'], female: ['أنثى', 'Female'] };
const MARITAL = { single: ['أعزب', 'Single'], married: ['متزوج', 'Married'], divorced: ['مطلق', 'Divorced'], widowed: ['أرمل', 'Widowed'] };
const known = (map, v, isArabic) => map[listText(v).toLowerCase()]?.[isArabic ? 0 : 1] || listText(v);

export const genderLabel = (patient, isArabic = true) => known(GENDERS, patient?.gender, isArabic);
export const maritalLabel = (patient, isArabic = true) => known(MARITAL, patient?.maritalStatus, isArabic);

/** The recorded measurements only, as [label, value]. */
export function measurements(patient, isArabic = true) {
  return [
    ['الضغط', 'Blood pressure', patient?.bloodPressure, '', ''], ['النبض', 'Pulse', patient?.heartRate, '', ''],
    ['الحرارة', 'Temperature', patient?.temperature, '°', '°'], ['الأكسجين', 'SpO2', patient?.oxygenSaturation, '%', '%'],
    ['الوزن', 'Weight', patient?.weight, ' كجم', ' kg'], ['الطول', 'Height', patient?.height, ' سم', ' cm'],
  ].filter(([, , value]) => recorded(value))
    .map(([ar, en, value, unitAr, unitEn]) => [isArabic ? ar : en, `${listText(value)}${isArabic ? unitAr : unitEn}`]);
}

export function historyFlags(patient, isArabic = true) {
  return [
    ['isDiabetic', 'سكري', 'Diabetic'], ['hadSurgeries', 'عمليات سابقة', 'Past surgeries'], ['isSmoker', 'مدخن', 'Smoker'],
    ['drinksAlcohol', 'كحول', 'Alcohol'], ['familyHistory', 'تاريخ عائلي', 'Family history'], ['isPregnant', 'حامل', 'Pregnant'],
  ].filter(([key]) => patient?.[key]).map(([, ar, en]) => (isArabic ? ar : en));
}

/**
 * Every appointment and report once: `upcoming` soonest first, `past` newest first.
 * Past rows are pastVisits rows, plus finished visits without a report and `missed` ones (cancelled, no show).
 */
export function patientVisits({ appointments = [], reports = [], today }) {
  const ahead = (a) => !inactive(a) && !completed(a) && a.date >= today;
  // A note written before the patient comes does not make today's booking a past visit.
  const seen = pastVisits({ appointments: appointments.filter((a) => !inactive(a)), reports, today })
    .filter((v) => v.report || !ahead(v.appointment));
  const used = new Set(seen.map((v) => v.id));
  const upcoming = [];
  const rest = [];
  appointments.filter((a) => a.date && !used.has(a.id)).forEach((a) => {
    if (ahead(a)) upcoming.push(a);
    else rest.push({ id: a.id, date: String(a.date).slice(0, 10), appointment: a, report: null, meds: [], diagnosis: '', missed: inactive(a) });
  });
  return {
    upcoming: upcoming.sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`)),
    past: [...seen, ...rest].sort((a, b) => b.date.localeCompare(a.date)),
  };
}
