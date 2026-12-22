// The visit session kept on this device until it is saved in the report (24 hours at most).
const PREFIX = 'shafy-visit-session:';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const keyOf = (uid, appointmentId) => `${PREFIX}${uid}:${appointmentId}`;

export function saveDraft(storage, uid, appointmentId, draft, now = Date.now()) {
  try {
    storage.setItem(keyOf(uid, appointmentId), JSON.stringify({ ...draft, savedAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage, uid, appointmentId) {
  try { storage.removeItem(keyOf(uid, appointmentId)); } catch { /* storage unavailable */ }
}

/** The draft of this visit, or null. Also removes every expired draft on the device. */
export function loadDraft(storage, uid, appointmentId, now = Date.now()) {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k) => k?.startsWith(PREFIX));
    for (const k of keys) {
      let savedAt = 0;
      try { savedAt = JSON.parse(storage.getItem(k))?.savedAt || 0; } catch { /* unreadable: remove */ }
      if (now - savedAt > MAX_AGE_MS) storage.removeItem(k);
    }
    return JSON.parse(storage.getItem(keyOf(uid, appointmentId)) || 'null');
  } catch {
    return null;
  }
}
