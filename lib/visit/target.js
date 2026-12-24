// Which visit "add report" should open for a patient, and how the appointment page treats it.
// Same rules as the mobile app's src/lib/visit/target.js; keep the two in step.
const DOCTOR_FIELDS = ['doctorId', 'doctorUID', 'doctorID', 'doctorUid'];
const PATIENT_FIELDS = ['patientId', 'patientUid', 'patientUID', 'patientID'];
const RANK = { in_room: 0, waiting: 1 };

const statusOf = (a) => String(a?.status || 'pending').trim().toLowerCase();
/** Cancelled or no-show: nothing to examine. */
export const inactive = (a) => ['cancelled', 'canceled', 'no_show', 'noshow', 'missed'].includes(statusOf(a));
export const completed = (a) => !inactive(a) && (statusOf(a) === 'completed' || a?.queueStatus === 'done');
export const physical = (a) => !a?.isOnline && a?.clinicId !== 'online_consultation';
/** A medical rep is not a patient, so there is no report. */
export const medicalRep = (a) => a?.bookingType === 'medical_rep';

const rank = (a) => {
  if (a.queueStatus in RANK) return RANK[a.queueStatus];
  return a.queueStatus === 'done' || a.status === 'completed' ? 3 : 2;
};

/** The patient's visit with this doctor today: inside, then waiting, then booked, then finished. Null when there is none. */
export function visitToday(appointments, { doctorUid, patientId, date }) {
  return (appointments || [])
    .filter((a) => a.date === date && !inactive(a)
      && DOCTOR_FIELDS.some((field) => a[field] === doctorUid)
      && PATIENT_FIELDS.some((field) => a[field] === patientId))
    .sort((a, b) => rank(a) - rank(b) || String(a.time || '').localeCompare(String(b.time || '')))[0] || null;
}

/** True for a finished or old visit: saving its report must not move today's queue. */
export const savesReportOnly = (a, today) => completed(a)
  || (a?.queueStatus !== 'in_room' && Boolean(a?.date) && String(a.date) < today);

const reportNote = ({ diagnosis, plan }) => [diagnosis, plan].filter(Boolean).join('\n');

/** The part of an appointment's note the doctor typed by hand, without what the saved report put there. */
export function handNote(note, saved) {
  const text = String(note || '').trim();
  const fromReport = saved ? reportNote(saved).trim() : '';
  if (!fromReport) return text;
  if (text === fromReport) return '';
  return text.startsWith(`${fromReport}\n`) ? text.slice(fromReport.length + 1).trim() : text;
}

/** The appointment's note after saving a report: its summary, then the doctor's own words. */
export const noteWithReport = (report, own) => [reportNote(report), own].filter(Boolean).join('\n');
