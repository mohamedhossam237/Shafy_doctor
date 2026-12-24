// Which visit "add report" should open for a patient.
const DOCTOR_FIELDS = ['doctorId', 'doctorUID', 'doctorID', 'doctorUid'];
const PATIENT_FIELDS = ['patientId', 'patientUid', 'patientUID', 'patientID'];
const RANK = { in_room: 0, waiting: 1 };

const rank = (a) => {
  if (a.queueStatus in RANK) return RANK[a.queueStatus];
  return a.queueStatus === 'done' || a.status === 'completed' ? 3 : 2;
};

/** The patient's visit with this doctor today: inside, then waiting, then booked, then finished. Null when there is none. */
export function visitToday(appointments, { doctorUid, patientId, date }) {
  return (appointments || [])
    .filter((a) => a.date === date && !['cancelled', 'no_show'].includes(String(a.status || '').toLowerCase())
      && DOCTOR_FIELDS.some((field) => a[field] === doctorUid)
      && PATIENT_FIELDS.some((field) => a[field] === patientId))
    .sort((a, b) => rank(a) - rank(b) || String(a.time || '').localeCompare(String(b.time || '')))[0] || null;
}
