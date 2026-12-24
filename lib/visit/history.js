// The patient's previous visits as one list: each appointment with the report written for it,
// plus reports written without an appointment.

const day = (v) => String(v || '').slice(0, 10);
const reportDay = (r) => day(r.dateStr || (typeof r.date === 'string' ? r.date : ''));
const medsOf = (r) => (r?.medicationsList || []).map((m) => (typeof m === 'string' ? { name: m } : m)).filter((m) => m?.name);

export function pastVisits({ appointments = [], reports = [], today, currentId, currentReportId }) {
  const others = reports.filter((r) => r.id !== currentReportId && (!r.appointmentId || r.appointmentId !== currentId));
  const used = new Set();
  const visits = appointments
    .filter((a) => a.id !== currentId && day(a.date) && day(a.date) <= today && !['cancelled', 'no_show'].includes(a.status))
    .map((a) => {
      const report = others.find((r) => r.appointmentId === a.id)
        // Older reports were not linked to their appointment.
        || others.find((r) => !r.appointmentId && !used.has(r.id) && reportDay(r) === day(a.date)) || null;
      if (report) used.add(report.id);
      return { id: a.id, date: day(a.date), appointment: a, report };
    })
    // A booking that never became a visit says nothing about the patient.
    .filter((v) => v.report || v.appointment.doctorNote || v.date < today);
  others.filter((r) => !used.has(r.id)).forEach((r) => visits.push({ id: r.id, date: reportDay(r), appointment: null, report: r }));
  return visits
    .map((v) => ({ ...v, meds: medsOf(v.report), diagnosis: v.report?.diagnosis || '' }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
