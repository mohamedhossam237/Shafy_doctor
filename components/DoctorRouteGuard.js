'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/providers/AuthProvider';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, where, limit as qLimit } from 'firebase/firestore';
import { Box, CircularProgress, Typography } from '@mui/material';
import globalCache, { readSessionCache, writeSessionCache } from '@/lib/cache';
import { peekDoctorProfile, loadDoctorProfile, cacheDoctorProfile } from '@/lib/doctorProfile';

// Deduplicate concurrent auth guard checks for the same UID
const inFlightVerify = new Map();

async function verifyDoctorUid(uid, email) {
  // Already loaded by AuthProvider/dashboard/profile helpers?
  const cached = peekDoctorProfile(uid);
  if (cached) return { ok: true, profile: cached };

  if (inFlightVerify.has(uid)) return inFlightVerify.get(uid);

  const promise = (async () => {
    const profile = await loadDoctorProfile(uid);
    if (profile) return { ok: true, profile };

    if (email) {
      const snap = await getDocs(
        query(collection(db, 'doctors'), where('email', '==', email), qLimit(1))
      );
      if (!snap.empty) {
        return { ok: true, profile: cacheDoctorProfile(uid, snap.docs[0].data()) };
      }
    }

    return { ok: false, profile: null };
  })().finally(() => {
    inFlightVerify.delete(uid);
  });

  inFlightVerify.set(uid, promise);
  return promise;
}

export default function DoctorRouteGuard({ children }) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const routerRef = React.useRef(router);
  routerRef.current = router;

  // Synchronous instant authorization if already verified in memory or sessionStorage
  const isAlreadyVerified = React.useMemo(() => {
    if (!user?.uid) return false;
    if (globalCache.authorizedUid === user.uid) return true;
    const cachedProfile = peekDoctorProfile(user.uid);
    if (cachedProfile) {
      globalCache.authorizedUid = user.uid;
      return true;
    }
    const cachedAuth = readSessionCache(`auth_ok_${user.uid}`, 30 * 60 * 1000);
    if (cachedAuth?.ok) {
      globalCache.authorizedUid = user.uid;
      // Repopulate the profile cache if the guard is the first consumer.
      loadDoctorProfile(user.uid).catch(() => {});
      return true;
    }
    return false;
  }, [user?.uid]);

  const [authorized, setAuthorized] = React.useState(false);
  const [guardLoading, setGuardLoading] = React.useState(false);

  React.useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setAuthorized(false);
      setGuardLoading(false);
      const q = { ...routerRef.current.query, lang: routerRef.current.query?.lang || 'ar' };
      routerRef.current.replace({ pathname: '/login', query: q });
      return;
    }

    // Already verified for this session: zero network wait & zero loading flash!
    if (isAlreadyVerified || globalCache.authorizedUid === user.uid) {
      setAuthorized(true);
      setGuardLoading(false);
      return;
    }

    let cancelled = false;
    const run = async () => {
      setGuardLoading(true);
      const uid = user.uid;
      const email = (user.email || '').toLowerCase();

      try {
        const result = await verifyDoctorUid(uid, email);

        if (!cancelled) {
          if (result.ok) {
            globalCache.authorizedUid = uid;
            if (result.profile) cacheDoctorProfile(uid, result.profile);
            writeSessionCache(`auth_ok_${uid}`, { ok: true });
            setAuthorized(true);
          } else {
            globalCache.clear();
            await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
            const q = { ...routerRef.current.query, lang: routerRef.current.query?.lang || 'ar' };
            routerRef.current.replace({ pathname: '/login', query: q });
          }
        }
      } catch (e) {
        if (!cancelled) {
          console.error('Auth Guard Error', e);
          await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
          routerRef.current.replace('/login');
        }
      } finally {
        if (!cancelled) {
          setGuardLoading(false);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, user?.email, authLoading, isAlreadyVerified]);

  // Derive the first paint instead of waiting for an effect, so a cached
  // session never flashes the full-screen loader.
  const authorizedNow = authorized || isAlreadyVerified;

  if (authLoading || (user && guardLoading && !authorizedNow)) {
    return (
      <Box
        className="shafy-canvas"
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          gap: 2.5,
        }}
      >
        <Box
          sx={{
            width: 68,
            height: 68,
            borderRadius: '20px',
            background: '#ffffff',
            border: '1.5px solid #bfdbfe',
            boxShadow: '0 14px 32px -8px rgba(37, 99, 235, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <img src="/logo.png" alt="Shafy" style={{ width: '78%', height: '78%', objectFit: 'contain' }} />
        </Box>
        <CircularProgress size={32} thickness={4} sx={{ color: '#2563eb' }} />
        <Typography variant="body2" sx={{ color: '#475569', fontWeight: 700 }}>
          جارٍ تحميل بوابة الطبيب...
        </Typography>
      </Box>
    );
  }

  if (!authorizedNow) return null;

  return <>{children}</>;
}
