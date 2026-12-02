import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export const BACKUP_STATUS_EVENT = 'shafy:desktop-backup-status';

export async function readDesktopRecords(uid, scopes) {
  const backup = window.electronAPI?.firestoreBackup;
  if (!backup) return null;
  try {
    const entries = await backup.read(uid, scopes);
    if (!entries.length) return null;
    const records = entries.flatMap(({ documents }) => documents.map(({ id, data }) => ({ ...data, id })));
    return [...new Map(records.map(record => [record.id, record])).values()];
  } catch {
    return null;
  }
}

export async function readDesktopBackupStatus(uid) {
  const backup = window.electronAPI?.firestoreBackup;
  if (!backup?.status || !uid) return null;
  try {
    return await backup.status(uid);
  } catch {
    return null;
  }
}

function announceStatus(uid) {
  readDesktopBackupStatus(uid).then((status) => {
    if (status) window.dispatchEvent(new CustomEvent(BACKUP_STATUS_EVENT, { detail: status }));
  });
}

export function startDesktopFirestoreBackup(uid, backup) {
  const forAccount = (name, field, operator = '==') => (
    query(collection(db, name), where(field, operator, uid))
  );
  const sources = [
    ['patients-registered', forAccount('patients', 'registeredBy')],
    ['patients-associated', forAccount('patients', 'associatedDoctors', 'array-contains')],
    ['appointments-uid', forAccount('appointments', 'doctorUID')],
    ['appointments-id', forAccount('appointments', 'doctorId')],
    ['reports', forAccount('reports', 'doctorUID')],
    ['reports-created', forAccount('reports', 'createdBy')],
    ['clinic-reports', forAccount('clinic_reports', 'doctorUID')],
    ['articles', forAccount('articles', 'authorId')],
    ['pharmacies', forAccount('pharmacies', 'doctorUID')],
    ['labs', forAccount('labs', 'doctorUID')],
    ['doctor-profile', doc(db, 'doctors', uid)],
    ['message-threads', forAccount('messages_threads', 'participants', 'array-contains')],
  ];

  const toRows = (docs) => docs.map((item) => ({ id: item.id, json: JSON.stringify(item.data()) }));

  const subscriptions = sources.map(([scope, source]) => (
    onSnapshot(source, { includeMetadataChanges: true }, (snapshot) => {
      const docs = snapshot.docs ?? (snapshot.exists() ? [snapshot] : []);
      let write;
      if (snapshot.metadata.hasPendingWrites) {
        // Edits Firestore has not confirmed yet (e.g. made offline) go to the pending table,
        // so they are kept in SQL without replacing the last confirmed copy.
        const pending = docs.filter((item) => item.metadata.hasPendingWrites);
        if (!backup.savePending || pending.length === 0) return;
        write = backup.savePending(uid, scope, toRows(pending));
      } else if (snapshot.metadata.fromCache) {
        // An initial empty or stale cache must not replace a confirmed backup.
        return;
      } else {
        write = backup.save(uid, scope, toRows(docs));
      }
      write
        .then(() => announceStatus(uid))
        .catch(() => console.error('Could not save local backup scope:', scope));
    }, (error) => console.error('Could not sync local backup scope:', scope, error.code))
  ));
  announceStatus(uid);
  return () => subscriptions.forEach(unsubscribe => unsubscribe());
}
