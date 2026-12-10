// /providers/AuthProvider.jsx
'use client';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { auth, googleProvider } from '@/lib/firebase';
import globalCache from '@/lib/cache';
import { startDesktopFirestoreBackup } from '@/lib/desktopFirestoreBackup';
import { isDentistProfile } from '@/lib/dental';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const AuthCtx = createContext({
  user: null,
  profile: null,
  doctorUid: null,
  isDentist: false,
  loading: true,
  emailLogin: async (_e, _p) => {},
  googleLogin: async () => {},
  signOut: async () => {},
  updateProfile: () => {},
});

export const useAuth = () => useContext(AuthCtx);

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [doctorUid, setDoctorUid] = useState(null);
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
      setLoading(true);
      try {
        const doctorRef = doc(db, 'doctors', u.uid);
        const doctorSnap = await getDoc(doctorRef);
        if (doctorSnap.exists()) {
          setProfile(doctorSnap.data());
          setDoctorUid(u.uid);
        } else {
          setProfile(null);
          setDoctorUid(u.uid);
        }
      } catch (e) {
        console.error('Error loading doctor profile:', e);
        setProfile(null);
        setDoctorUid(u.uid);
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    const backup = window.electronAPI?.firestoreBackup;
    if (uid && backup) return startDesktopFirestoreBackup(uid, backup);
  }, [uid]);

  const isDentist = useMemo(() => isDentistProfile(profile), [profile]);

  const value = useMemo(
    () => ({
      user,
      profile,
      doctorUid,
      isDentist,
      loading,
      emailLogin: (email, pass) => signInWithEmailAndPassword(auth, email, pass),
      googleLogin: () => signInWithPopup(auth, googleProvider),
      signOut: () => fbSignOut(auth),
      updateProfile: (patch) => setProfile((p) => ({ ...(p || {}), ...patch })),
    }),
    [user, profile, doctorUid, isDentist, loading]
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
