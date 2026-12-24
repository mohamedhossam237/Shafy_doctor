// Unsaved visit work. Every change is kept on this device at once, then sent to the clinic's draft
// service (the same one the mobile app uses) so the visit can be continued from another device.
// The device copy exists only while it holds something the service does not have yet.
import { clearDraft, loadDraft, saveDraft } from '../session/draft.js';

/**
 * request(body) → { success, revision, data, message }; null for a report without an appointment (device only).
 * onStatus: 'saved' | 'restored' | 'device' (only on this device) | 'conflict' (another device saved too) | 'failed' | ''
 */
export function createVisitDraft({ request = null, storage, uid, visitId, onStatus = () => {}, delay = 1100 }) {
  const key = `note:${visitId}`;
  let revision = null; // null until the service has answered
  let known = null; // the service's revision this device's copy was written on top of
  let base = {}; // the service's last known draft: keeps fields only the mobile app uses
  let theirs = null; // { revision, data } while in conflict
  let pending = null; // the latest change the service does not have
  let onDevice = true;
  let timer = null;
  let queue = Promise.resolve();

  const enqueue = (job) => { queue = queue.then(job, job); return queue; };
  const conflict = (res) => { theirs = { revision: res.revision, data: res.data }; onStatus('conflict'); };
  const keep = () => { onDevice = saveDraft(storage, uid, key, { data: pending, revision: revision ?? known }); };
  /** Learns the service's revision after a start without internet. False when it cannot, or another device saved since. */
  const connect = async () => {
    if (revision !== null) return true;
    const res = await request({ action: 'read', appointmentId: visitId });
    if (!res.success) { onStatus(onDevice ? 'device' : 'failed'); return false; }
    if (res.data && res.revision !== known) { conflict(res); return false; }
    revision = res.revision;
    base = res.data || {};
    return true;
  };

  const send = async () => {
    clearTimeout(timer);
    if (!pending || theirs) return;
    if (!request) { onStatus(onDevice ? 'device' : 'failed'); return; }
    if (!await connect()) return;
    const sent = pending;
    if (!sent) return;
    const data = { ...base, ...sent };
    const res = await request({ action: 'save', appointmentId: visitId, revision, data });
    if (res.success) {
      revision = res.revision;
      base = data;
      if (pending === sent) { pending = null; clearDraft(storage, uid, key); onStatus('saved'); } else keep();
      return;
    }
    if (res.message === 'conflict') {
      const latest = await request({ action: 'read', appointmentId: visitId });
      if (latest.success && latest.data) { conflict(latest); return; }
      if (latest.success) revision = latest.revision;
    }
    onStatus(onDevice ? 'device' : 'failed');
  };

  return {
    /** This device's unsent copy, straight away, so typing starts on top of it. Call before load(). */
    peek: () => loadDraft(storage, uid, key)?.data || null,
    /** The draft to put on screen, or null. */
    async load() {
      const local = loadDraft(storage, uid, key);
      if (local?.data) { pending = local.data; known = local.revision ?? null; }
      const res = request ? await request({ action: 'read', appointmentId: visitId }) : null;
      if (res?.success) {
        // Typed here, and nobody saved elsewhere since: the copy on this device is the newest.
        const sameBase = !res.data || known === res.revision;
        if (pending && !sameBase) { conflict(res); return pending; }
        revision = res.revision;
        base = res.data || {};
        if (!pending) { if (res.data) onStatus('restored'); return res.data || null; }
      }
      if (!pending) return null;
      onStatus('restored');
      timer = setTimeout(() => enqueue(send), delay);
      return local?.data ? pending : null;
    },
    /** Keeps the latest state. Safe to call on every keystroke. */
    change(data) {
      pending = data;
      keep();
      clearTimeout(timer);
      if (!theirs) timer = setTimeout(() => enqueue(send), delay);
    },
    /** Sends what is waiting now, e.g. when the page is being left. */
    flush: () => (pending ? enqueue(send) : queue),
    /** After a conflict: 'theirs' returns the other device's draft, 'mine' replaces it with this one. */
    resolve(which) {
      if (!theirs) return null;
      revision = theirs.revision;
      base = theirs.data || {};
      theirs = null;
      if (which === 'mine') { enqueue(send); return null; }
      pending = null;
      clearDraft(storage, uid, key);
      onStatus('restored');
      return base;
    },
    /** The report was saved: the draft is no longer needed anywhere. */
    clear() {
      clearTimeout(timer);
      pending = null;
      theirs = null;
      clearDraft(storage, uid, key);
      onStatus('');
      return enqueue(async () => {
        if (!request || pending) return;
        if (revision === null) {
          const now = await request({ action: 'read', appointmentId: visitId });
          if (!now.success || now.revision !== known) return; // another device's work is not ours to remove
          revision = now.revision;
        }
        if (!revision) return;
        const res = await request({ action: 'discard', appointmentId: visitId, revision });
        if (res.success) { revision = 0; base = {}; }
      });
    },
    /** True when leaving now would lose work. */
    atRisk: () => Boolean(pending && !onDevice),
  };
}
