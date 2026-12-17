import * as React from 'react';
import {
  addPatientProblem, deletePatientProblem, reopenPatientProblem, resolvePatientProblem, usePatientProblems,
} from '@/lib/patientProblems';

/** Binds the persistent problem list of one patient to add/resolve/reopen/remove actions. */
export function useProblemStore({ doctorUid, patientId, patientName, system, appointmentId, onChange }) {
  const { rows, loading, error } = usePatientProblems({ doctorUid, patientId, system });
  return React.useMemo(() => {
    const scope = { doctorUid, patientId };
    const after = async (p) => { const r = await p; onChange?.(); return r; };
    return {
      rows, loading, error,
      add: (problem) => after(addPatientProblem({ ...scope, patientName, system, problem, appointmentId })),
      resolve: (row, note) => after(resolvePatientProblem({ ...scope, id: row.id, note, appointmentId })),
      reopen: (row) => after(reopenPatientProblem({ ...scope, id: row.id })),
      remove: (row) => after(deletePatientProblem({ ...scope, id: row.id })),
    };
  }, [rows, loading, error, doctorUid, patientId, patientName, system, appointmentId, onChange]);
}
