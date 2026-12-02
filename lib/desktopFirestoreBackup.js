import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  waitForPendingWrites,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export const BACKUP_STATUS_EVENT = 'shafy:desktop-backup-status';

// Firestore collection behind each local backup scope.
const SCOPE_COLLECTIONS = {
  'patients-registered': 'patients',
  'patients-associated': 'patients',
  'appointments-uid': 'appointments',
  'appointments-id': 'appointments',
  reports: 'reports',
  'reports-created': 'reports',
  'clinic-reports': 'clinic_reports',
  articles: 'articles',
  pharmacies: 'pharmacies',
  labs: 'labs',
  'doctor-profile': 'doctors',
  'message-threads': 'messages_threads',
};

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

/** Turn JSON-encoded Firestore Timestamps ({type, seconds, nanoseconds}) back into Timestamps. */
function reviveTimestamps(value) {
  if (Array.isArray(value)) return value.map(reviveTimestamps);
  if (!value || typeof value !== 'object') return value;
  if (value.type === 'firestore/timestamp/1.0' && typeof value.seconds === 'number') {
    return new Timestamp(value.seconds, value.nanoseconds || 0);
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, reviveTimestamps(item)]));
}

function toMillis(value) {
  if (value?.toMillis) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  return null;
}

function waitUntilOnline() {
  if (navigator.onLine) return Promise.resolve();
  return new Promise((resolve) => window.addEventListener('online', resolve, { once: true }));
}

/**
 * Re-send edits from an earlier session that SQLite still holds as pending but that
 * Firestore never confirmed (e.g. its on-device queue was cleared before the internet
 * came back). Called after Firestore has flushed its own queue, so anything Firestore
 * still had is already on the server. Newer data on the server wins.
 */
async function recoverPendingEdits(uid, backup, rows, isStopped) {
  const seen = new Set();
  for (const row of rows) {
    if (isStopped()) return;
    const collectionName = SCOPE_COLLECTIONS[row.scope];
    const key = `${collectionName}/${row.id}`;
    try {
      if (collectionName && !seen.has(key)) {
        seen.add(key);
        const ref = doc(db, collectionName, row.id);
        const data = reviveTimestamps(JSON.parse(row.json));
        const server = await getDocFromServer(ref);
        const localTime = toMillis(data.updatedAt) ?? Date.parse(row.updatedAt);
        if (!server.exists()) {
          await setDoc(ref, data);
        } else {
          const serverTime = toMillis(server.data().updatedAt);
          if (serverTime !== null && serverTime < localTime) await setDoc(ref, data, { merge: true });
        }
      }
      await backup.removePending(uid, row.scope, row.id);
    } catch (error) {
      // Offline again: keep the edit for the next launch. Other errors (e.g. no
      // permission any more) would fail every time, so the edit is dropped.
      if (error?.code === 'unavailable') return;
      console.error('Could not re-send a pending local edit:', key, error?.code || error);
      await backup.removePending(uid, row.scope, row.id).catch(() => {});
    }
  }
}

export function startDesktopFirestoreBackup(uid, backup) {
  const launchedAt = new Date().toISOString();
  let stopped = false;
  const isStopped = () => stopped;

  // Pending edits are cleared from SQLite only once Firestore confirms them.
  let flushing = null;
  let flushAgain = false;
  let recovered = Promise.resolve();
  function flushPending() {
    if (!backup.ackPending) return;
    if (flushing) {
      flushAgain = true;
      return;
    }
    flushing = (async () => {
      await recovered;
      do {
        flushAgain = false;
        const before = new Date().toISOString();
        await waitForPendingWrites(db);
        if (stopped) return;
        await backup.ackPending(uid, before);
        announceStatus(uid);
      } while (flushAgain && !stopped);
    })()
      .catch((error) => console.error('Could not confirm local edits:', error?.code || error))
      .finally(() => { flushing = null; });
  }

  if (backup.listPending) {
    recovered = (async () => {
      const earlier = (await backup.listPending(uid)).filter((row) => row.updatedAt < launchedAt);
      if (earlier.length === 0) return;
      await waitUntilOnline();
      await waitForPendingWrites(db);
      await recoverPendingEdits(uid, backup, earlier, isStopped);
      announceStatus(uid);
    })().catch((error) => console.error('Could not recover local edits:', error?.code || error));
  }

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

  const toRows = (docs, options) => docs.map((item) => ({ id: item.id, json: JSON.stringify(item.data(options)) }));

  const subscriptions = sources.map(([scope, source]) => (
    onSnapshot(source, { includeMetadataChanges: true }, (snapshot) => {
      const docs = snapshot.docs ?? (snapshot.exists() ? [snapshot] : []);
      let write;
      if (snapshot.metadata.hasPendingWrites) {
        // Edits Firestore has not confirmed yet (e.g. made offline) go to the pending table,
        // so they are kept in SQL without replacing the last confirmed copy.
        const pending = docs.filter((item) => item.metadata.hasPendingWrites);
        if (!backup.savePending || pending.length === 0) return;
        // Estimated server timestamps keep `updatedAt` usable if the edit has to be re-sent.
        write = backup.savePending(uid, scope, toRows(pending, { serverTimestamps: 'estimate' }))
          .then(flushPending);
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
  flushPending();
  return () => {
    stopped = true;
    subscriptions.forEach(unsubscribe => unsubscribe());
  };
}
