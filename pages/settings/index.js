// /pages/settings/index.js
'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Alert, Box, Container, Paper, Stack, Typography, MenuItem, TextField, Switch, FormControlLabel, Divider, Button
} from '@mui/material';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import { doc, updateDoc } from 'firebase/firestore';

import AppLayout from '@/components/AppLayout';
import DentalToothIcon from '@/components/DentalToothIcon';
import Protected from '@/components/Protected';
import { db } from '@/lib/firebase';
import { useAuth } from '@/providers/AuthProvider';
import { SPECIALTIES, SPECIALTY_KEYS } from '@/lib/specialties';

export default function SettingsPage() {
  const router = useRouter();
  const { user, doctorUid, isDentist, specialtyKey, updateProfile } = useAuth();
  const practiceValue = isDentist ? 'dental' : (specialtyKey || 'general');
  const [savingPractice, setSavingPractice] = React.useState(false);
  const [practiceStatus, setPracticeStatus] = React.useState(null);
  const [isArabic, setIsArabic] = React.useState(true);
  React.useEffect(() => {
    const q = router?.query || {};
    if (q.lang) setIsArabic(String(q.lang).toLowerCase().startsWith('ar'));
    else if (q.ar) setIsArabic(q.ar === '1' || String(q.ar).toLowerCase() === 'true');
    else setIsArabic(true);
  }, [router?.query]);

  const label = React.useCallback((en, ar) => (isArabic ? ar : en), [isArabic]);
  const uid = doctorUid || user?.uid;

  async function savePracticeType(type) {
    const dental = type === 'dental';
    if (!uid || savingPractice) return;
    setSavingPractice(true);
    setPracticeStatus(null);
    const patch = { practiceType: type, isDentist: dental };
    try {
      await updateDoc(doc(db, 'doctors', uid), patch);
      updateProfile(patch);
      setPracticeStatus('success');
    } catch {
      setPracticeStatus('error');
    } finally {
      setSavingPractice(false);
    }
  }

  // local demos (wire to your theme/store if needed)
  const [emailNotifs, setEmailNotifs] = React.useState(true);
  const [pushNotifs, setPushNotifs] = React.useState(true);

  return (
    <Protected>
      <AppLayout>
        <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ textAlign: isArabic ? 'right' : 'left' }}>
          <Container maxWidth="md" sx={{ py: 2 }}>
            <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 3 }}>
              <Stack spacing={1}>
                <Typography variant="h6" component="h2">
                  {label('Practice type', 'نوع العيادة')}
                </Typography>
                <TextField
                  select
                  size="small"
                  value={practiceValue}
                  disabled={!uid || savingPractice}
                  onChange={(e) => savePracticeType(e.target.value)}
                  label={label('Specialty workspace', 'مساحة عمل التخصص')}
                >
                  <MenuItem value="general">{label('General practice', 'عيادة عامة')}</MenuItem>
                  <MenuItem value="dental">{label('Dental practice', 'عيادة أسنان')}</MenuItem>
                  {SPECIALTY_KEYS.map((key) => (
                    <MenuItem key={key} value={key}>{label(SPECIALTIES[key].en, SPECIALTIES[key].ar)}</MenuItem>
                  ))}
                </TextField>
                <Typography variant="body2" color="text.secondary">
                  {label('Tailors the visit screen, report templates, prescription presets and colours to your specialty.', 'يخصص شاشة الكشف وقوالب التقارير والروشتات الجاهزة والألوان حسب تخصصك.')}
                </Typography>
                {practiceStatus && (
                  <Alert severity={practiceStatus}>
                    {practiceStatus === 'success'
                      ? label('Practice type saved.', 'تم حفظ نوع العيادة.')
                      : label('Could not save the practice type. Try again.', 'تعذّر حفظ نوع العيادة. حاول مرة أخرى.')}
                  </Alert>
                )}
                {isDentist && (
                  <Box>
                    <Button
                      component={Link}
                      href={`/dental/procedures?lang=${isArabic ? 'ar' : 'en'}`}
                      startIcon={<DentalToothIcon />}
                      variant="outlined"
                    >
                      {label('Procedures & pricing', 'الإجراءات والأسعار')}
                    </Button>
                  </Box>
                )}
              </Stack>
            </Paper>
            <Paper sx={{ p: 2, borderRadius: 3 }}>
              <Stack spacing={1}>
                <Stack direction={isArabic ? 'row-reverse' : 'row'} alignItems="center" spacing={1}>
                  <SettingsRoundedIcon color="primary" />
                  <Typography variant="h5" fontWeight={900}>
                    {label('Settings', 'الإعدادات')}
                  </Typography>
                </Stack>

                <Divider sx={{ my: 1 }} />

                <FormControlLabel
                  control={<Switch checked={emailNotifs} onChange={e => setEmailNotifs(e.target.checked)} />}
                  label={label('Email notifications', 'إشعارات البريد')}
                />
                <FormControlLabel
                  control={<Switch checked={pushNotifs} onChange={e => setPushNotifs(e.target.checked)} />}
                  label={label('Push notifications', 'الإشعارات الفورية')}
                />

                <Divider sx={{ my: 1 }} />

                <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1}>
                  <Button variant="contained" sx={{ borderRadius: 2 }}>{label('Save changes', 'حفظ التغييرات')}</Button>
                  <Button variant="outlined" sx={{ borderRadius: 2 }}>{label('Reset', 'إعادة ضبط')}</Button>
                </Stack>
              </Stack>
            </Paper>
          </Container>
        </Box>
      </AppLayout>
    </Protected>
  );
}
