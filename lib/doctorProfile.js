// Shared doctor-profile loader.
//
// The same `doctors/{uid}` document is needed by AuthProvider, DoctorRouteGuard,
// AppLayout, the dashboard and several pages. Reading it once and sharing the
// result removes 2-3 sequential Firestore round-trips from the critical path
// and makes route transitions effectively instant.

import { db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import globalCache, { readSessionCache, writeSessionCache, removeSessionCache } from '@/lib/cache';

export const DOCTOR_PROFILE_MAX_AGE = 30 * 60 * 1000; // 30 minutes

const inflight = new Map();

/** Synchronous cache lookup (memory → sessionStorage). */
export function peekDoctorProfile(uid) {
  if (!uid) return null;

  const mem = globalCache.doctorProfile;
  if (mem && mem._uid === uid) return mem;

  const cached = readSessionCache(`doctor_${uid}`, DOCTOR_PROFILE_MAX_AGE);
  if (cached && cached._uid === uid) {
    globalCache.doctorProfile = cached;
    globalCache.authorizedUid = uid;
    return cached;
  }
  return null;
}

/** Write the profile to the shared memory + session cache. */
export function cacheDoctorProfile(uid, data) {
  if (!uid || !data || typeof data !== 'object') return null;
  const payload = { _uid: uid, ...data };
  globalCache.doctorProfile = payload;
  // Existence of the doctors/{uid} document is what the route guard verifies.
  globalCache.authorizedUid = uid;
  writeSessionCache(`doctor_${uid}`, payload);
  return payload;
}

/**
 * Load a doctor profile, deduplicating concurrent callers.
 * Returns the cached profile immediately when possible.
 */
export async function loadDoctorProfile(uid, { force = false } = {}) {
  if (!uid) return null;

  if (!force) {
    const cached = peekDoctorProfile(uid);
    if (cached) return cached;
  }

  if (inflight.has(uid)) return inflight.get(uid);

  const promise = getDoc(doc(db, 'doctors', uid))
    .then((snap) => (snap.exists() ? cacheDoctorProfile(uid, snap.data()) : null))
    .catch(() => null)
    .finally(() => inflight.delete(uid));

  inflight.set(uid, promise);
  return promise;
}

/** Drop the cached profile after a profile edit/save. */
export function invalidateDoctorProfile(uid) {
  if (globalCache.doctorProfile?._uid === uid) globalCache.doctorProfile = null;
  if (uid) removeSessionCache(`doctor_${uid}`);
}
