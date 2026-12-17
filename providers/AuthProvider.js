// /providers/AuthProvider.jsx
'use client';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { auth, googleProvider } from '@/lib/firebase';
import globalCache from '@/lib/cache';
import { peekDoctorProfile, loadDoctorProfile } from '@/lib/doctorProfile';
import { isDentistProfile } from '@/lib/dental';
import { detectSpecialty } from '@/lib/specialties';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';

const AuthCtx = createContext({
  user: null,
  profile: null,
  doctorUid: null,
  isDentist: false,
  specialtyKey: null,
  loading: true,
  emailLogin: async (_e, _p) => {},
  googleLogin: async () => {},
  signOut: async () => {},
  updateProfile: () => {},
});

export const useAuth = () => useContext(AuthCtx);

export default function AuthProvider({ children }) {
  // Hydrate synchronously from the shared cache so a refresh paints with the
  // doctor identity already available instead of waiting on Firestore.
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(() => globalCache.doctorProfile || null);
  const [doctorUid, setDoctorUid] = useState(() => globalCache.doctorProfile?._uid || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u || null);
      if (!u) {
        setProfile(null);
        setDoctorUid(null);
        setLoading(false);
        globalCache.clear();
        return;
      }

      // Instant path: cached profile from memory or sessionStorage.
      const cached = peekDoctorProfile(u.uid);
      if (cached) {
        setProfile(cached);
        setDoctorUid(u.uid);
        setLoading(false);
        return;
      }

      // Do not block the UI on the profile read: the route guard already gates
      // access and will pick the same in-flight request up.
      setDoctorUid(u.uid);
      setLoading(false);

      const loaded = await loadDoctorProfile(u.uid);
      if (loaded) setProfile(loaded);
    });
    return () => unsub();
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    const backup = window.electronAPI?.firestoreBackup;
    if (!uid || !backup) return undefined;
    let cancelled = false;
    let stop;
    import('@/lib/desktopFirestoreBackup')
      .then(({ startDesktopFirestoreBackup }) => {
        if (cancelled) return;
        stop = startDesktopFirestoreBackup(uid, backup);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      try { stop?.(); } catch {}
    };
  }, [uid]);

  const isDentist = useMemo(() => isDentistProfile(profile), [profile]);
  const specialtyKey = useMemo(() => (isDentist ? null : detectSpecialty(profile)), [profile, isDentist]);

  const value = useMemo(
    () => ({
      user,
      profile,
      doctorUid,
      isDentist,
      specialtyKey,
      loading,
      emailLogin: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
      googleLogin: () => signInWithPopup(auth, googleProvider),
      signOut: () => fbSignOut(auth),
      updateProfile: (patch) => setProfile((p) => ({ ...(p || {}), ...patch })),
    }),
    [user, profile, doctorUid, isDentist, specialtyKey, loading]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
