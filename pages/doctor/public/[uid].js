// /pages/doctor/public/[uid].js
//
// Public, read-only doctor profile. The share link/QR on /profile points here.
// Firestore rules must allow public reads on `doctors/{uid}` for this route to
// work for logged-out visitors; when it is not allowed we fail soft.
'use client';

import * as React from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { Box, Button, Container, IconButton, Paper, Skeleton, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PhoneIcon from '@mui/icons-material/Phone';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicProfileView from '@/components/Profile/PublicProfileView';

export default function PublicDoctorProfilePage() {
  const router = useRouter();
  const { uid } = router.query;
  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    if (q.ar) return q.ar === '1' || String(q.ar).toLowerCase() === 'true';
    return true;
  }, [router.query]);
  const t = React.useCallback((en, ar) => (isArabic ? ar : en), [isArabic]);

  const [doctor, setDoctor] = React.useState(null);
  const [state, setState] = React.useState('loading');

  React.useEffect(() => {
    if (!uid) return undefined;
    let active = true;
    setState('loading');
    getDoc(doc(db, 'doctors', String(uid)))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setDoctor(snap.data());
          setState('ready');
        } else {
          setState('missing');
        }
      })
      .catch(() => { if (active) setState('missing'); });
    return () => { active = false; };
  }, [uid]);

  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ minHeight: '100vh', bgcolor: 'background.default', py: { xs: 1.5, md: 3 } }}>
      <Container maxWidth="sm" sx={{ pb: 12 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
          <IconButton component={Link} href={`/${isArabic ? '?lang=ar' : '?lang=en'}`} size="small">
            <ArrowBackIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />
          </IconButton>
          <Typography variant="subtitle2" color="text.secondary" fontWeight={700}>
            {t('Public profile', 'الملف العام')}
          </Typography>
        </Stack>

        {state === 'loading' && (
          <Stack spacing={1.5}>
            <Skeleton variant="rounded" height={210} sx={{ borderRadius: 4 }} />
            <Skeleton variant="rounded" height={120} sx={{ borderRadius: 4 }} />
            <Skeleton variant="rounded" height={120} sx={{ borderRadius: 4 }} />
          </Stack>
        )}

        {state === 'ready' && <PublicProfileView doctor={doctor || {}} isArabic={isArabic} t={t} />}
        {state === 'ready' && (() => {
          const phone = doctor?.phone || doctor?.clinics?.[0]?.phone || '';
          const wa = String(phone).replace(/\D/g, '').replace(/^0/, '20');
          return (
            <Paper
              elevation={8}
              sx={{
                position: 'fixed',
                bottom: 0,
                left: 0,
                right: 0,
                zIndex: 50,
                p: 1.25,
                px: 2,
                borderRadius: 0,
                borderTop: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                backdropFilter: 'blur(14px)',
              }}
            >
              <Stack direction="row" spacing={1}>
                <Button fullWidth variant="contained" startIcon={<CalendarMonthIcon />} href={`/appointments/new${isArabic ? '?lang=ar' : '?lang=en'}`} sx={{ borderRadius: 999, fontWeight: 800 }}>
                  {t('Book now', 'احجز الآن')}
                </Button>
                {wa && (
                  <Button variant="outlined" color="success" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" sx={{ borderRadius: 999, minWidth: 0, px: 1.5 }}>
                    <WhatsAppIcon />
                  </Button>
                )}
                {phone && (
                  <Button variant="outlined" href={`tel:${phone}`} sx={{ borderRadius: 999, minWidth: 0, px: 1.5 }}>
                    <PhoneIcon />
                  </Button>
                )}
              </Stack>
            </Paper>
          );
        })()}

        {state === 'missing' && (
          <Paper elevation={0} sx={{ p: 4, borderRadius: 4, border: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>
              {t('Profile not available', 'الملف غير متاح')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('This profile is private or the link is incorrect.', 'هذا الملف خاص أو اللينك غير صحيح.')}
            </Typography>
          </Paper>
        )}
      </Container>
    </Box>
  );
}
