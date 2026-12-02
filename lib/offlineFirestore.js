// Offline-aware Firestore writes for the desktop app.
//
// Firestore's on-device cache queues every write and sends it when the connection
// returns, but the promise from addDoc/setDoc/... only resolves once the server
// confirms it. Offline, a save button awaiting it would spin until the internet is
// back, and the doctor might save again and create a duplicate.
//
// In the desktop app these wrappers resolve once the write is queued on the device
// (immediately when offline, or after a short wait when the connection is slow) and
// let Firestore upload it in the background. In the web app they behave exactly like
// the Firebase functions they wrap.
import {
  addDoc as firestoreAddDoc,
  setDoc as firestoreSetDoc,
  updateDoc as firestoreUpdateDoc,
  deleteDoc as firestoreDeleteDoc,
  getCountFromServer as firestoreGetCountFromServer,
  getDocsFromCache,
  doc,
} from 'firebase/firestore';

export const SAVED_ON_DEVICE_EVENT = 'shafy:saved-on-device';

const SERVER_ACK_WAIT_MS = 4000;

export function isDesktopApp() {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.firestoreBackup);
}

/** Resolve when Firestore confirms the write, or once it is safely queued on this device. */
function settle(write) {
  if (!isDesktopApp()) return write;
  let timer;
  const queued = new Promise((resolve) => {
    timer = setTimeout(() => resolve(SAVED_ON_DEVICE_EVENT), navigator.onLine ? SERVER_ACK_WAIT_MS : 0);
  });
  // Validation and permission errors still reject the save as before.
  return Promise.race([write.finally(() => clearTimeout(timer)), queued]).then((result) => {
    if (result !== SAVED_ON_DEVICE_EVENT) return result;
    write.catch((error) => {
      console.error('A change saved on this device was rejected by Firebase:', error?.code || error);
    });
    window.dispatchEvent(new CustomEvent(SAVED_ON_DEVICE_EVENT));
    return undefined;
  });
}

export function addDoc(collectionRef, data) {
  if (!isDesktopApp()) return firestoreAddDoc(collectionRef, data);
  // Pick the ID on the device so the caller gets the reference without waiting for the server.
  const ref = doc(collectionRef);
  return settle(firestoreSetDoc(ref, data)).then(() => ref);
}

export function setDoc(...args) {
  return settle(firestoreSetDoc(...args));
}

export function updateDoc(...args) {
  return settle(firestoreUpdateDoc(...args));
}

export function deleteDoc(...args) {
  return settle(firestoreDeleteDoc(...args));
}

export function commitBatch(batch) {
  return settle(batch.commit());
}

/** Count on the server; in the desktop app fall back to the device cache when offline. */
export async function getCountFromServer(q) {
  if (!isDesktopApp()) return firestoreGetCountFromServer(q);
  if (navigator.onLine) {
    try {
      return await firestoreGetCountFromServer(q);
    } catch (error) {
      if (error?.code !== 'unavailable') throw error;
    }
  }
  const snap = await getDocsFromCache(q);
  return { data: () => ({ count: snap.size }) };
}
