// Persistent per-patient problem list for the 3D heart / body (cardiology and internal medicine).
// One document per problem, so it follows the patient from visit to visit until the doctor marks it treated.
// Collection: `patientProblems` — needs the same doctor-scoped rule as `dentalRecords`:
//   allow read, write: if request.auth != null && (resource == null ? request.resource.data.doctorUID : resource.data.doctorUID) == request.auth.uid;
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc, deleteDoc, updateDoc } from '@/lib/offlineFirestore';
import { todayKey } from '@/lib/dental';

export const PROBLEMS_COLLECTION = 'patientProblems';
const EMPTY = [];

const stamp = (row) => row.createdAt?.toMillis?.() || (row.createdAt?.seconds || 0) * 1000;

/** Live list of a patient's problems for one system ('heart' | 'organ'). Newest first. */
export function usePatientProblems({ doctorUid, patientId, system }) {
  const scope = doctorUid && patientId ? `${doctorUid}|${patientId}|${system}` : '';
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!scope) return undefined;
    const q = query(collection(db, PROBLEMS_COLLECTION), where('doctorUID', '==', doctorUid), where('patientID', '==', patientId));
    return onSnapshot(q,
      (snap) => setResult({
        scope, loading: false, error: null,
        rows: snap.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }))
          .filter((r) => r.system === system)
          .sort((a, b) => stamp(b) - stamp(a)),
      }),
      (error) => setResult({ scope, rows: EMPTY, loading: false, error }));
  }, [scope, doctorUid, patientId, system]);

  if (scope && result?.scope === scope) return result;
  return { rows: EMPTY, loading: Boolean(scope), error: null };
}

export const isResolved = (row) => row.status === 'resolved';

async function owned(id, doctorUid, patientId) {
  const ref = doc(db, PROBLEMS_COLLECTION, id);
  const data = (await getDoc(ref)).data();
  if (!data || data.doctorUID !== doctorUid || data.patientID !== patientId) throw new Error('problem_unavailable');
  return ref;
}

export async function addPatientProblem({ doctorUid, patientId, patientName, system, problem, appointmentId }) {
  if (!doctorUid || !patientId) throw new Error('missing_scope');
  const ref = await addDoc(collection(db, PROBLEMS_COLLECTION), {
    doctorUID: doctorUid, patientID: patientId, patientName: patientName || '', system,
    region: problem.region, type: problem.type, severity: problem.severity || 'moderate', note: problem.note || '',
    status: 'active', openedDate: todayKey(), openedAppointmentId: appointmentId || '',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function resolvePatientProblem({ id, doctorUid, patientId, note = '', appointmentId }) {
  const ref = await owned(id, doctorUid, patientId);
  await updateDoc(ref, { status: 'resolved', resolvedDate: todayKey(), resolvedNote: note, resolvedAppointmentId: appointmentId || '', updatedAt: serverTimestamp() });
}

export async function reopenPatientProblem({ id, doctorUid, patientId }) {
  const ref = await owned(id, doctorUid, patientId);
  await updateDoc(ref, { status: 'active', resolvedDate: '', resolvedNote: '', resolvedAppointmentId: '', updatedAt: serverTimestamp() });
}

export async function deletePatientProblem({ id, doctorUid, patientId }) {
  const ref = await owned(id, doctorUid, patientId);
  await deleteDoc(ref);
}

/** Compact copy stored inside a report so it keeps showing what was true on that date. */
export function problemsSnapshot(rows, appointmentId) {
  const pick = (r) => ({ region: r.region, type: r.type, severity: r.severity, note: r.note || '', openedDate: r.openedDate || '', resolvedDate: r.resolvedDate || '', resolvedNote: r.resolvedNote || '' });
  return {
    active: rows.filter((r) => !isResolved(r)).map(pick),
    resolvedThisVisit: rows.filter((r) => isResolved(r) && r.resolvedAppointmentId === appointmentId).map(pick),
  };
}
