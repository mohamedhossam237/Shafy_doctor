import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, CircularProgress, Container, FormControlLabel,
  Paper, Stack, Switch, TextField, Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import AppLayout from '@/components/AppLayout';
import { DEFAULT_PROCEDURES, doctorProcedures } from '@/lib/dental';
import { db } from '@/lib/firebase';
import { useAuth } from '@/providers/AuthProvider';

const defaultLabels = new Map(DEFAULT_PROCEDURES.map(({ key, label }) => [key, label]));

function editableProcedures(profile) {
  const custom = Array.isArray(profile?.dentalProcedures) ? profile.dentalProcedures : [];
  const inactiveKeys = new Set(custom.filter((procedure) => procedure.active === false).map(({ key }) => key));
  const allProcedures = doctorProcedures({
    dentalProcedures: custom.map((procedure) => ({ ...procedure, active: true })),
  });
  return allProcedures.map((procedure) => ({
    ...procedure,
    label: String(procedure.label ?? ''),
    price: String(procedure.price ?? ''),
    duration: String(procedure.duration ?? ''),
    sessions: String(procedure.sessions ?? 1),
    active: !inactiveKeys.has(procedure.key),
  }));
}

export default function DentalProceduresPage() {
  const router = useRouter();
  const { doctorUid, user, isDentist, loading, updateProfile } = useAuth();
  const uid = doctorUid || user?.uid;
  const { ar, lang } = router.query;
  const isArabic = lang
    ? String(lang).toLowerCase().startsWith('ar')
    : !ar || ar === '1' || String(ar).toLowerCase() === 'true';
  const t = (en, arabic) => (isArabic ? arabic : en);
  const [rows, setRows] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!uid || !isDentist || loading) return;
    let cancelled = false;
    setRows(null);
    setLoadError(false);
    getDoc(doc(db, 'doctors', uid))
      .then((snapshot) => {
        if (cancelled) return;
        if (snapshot.exists()) setRows(editableProcedures(snapshot.data()));
        else setLoadError(true);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => { cancelled = true; };
  }, [uid, isDentist, loading, loadAttempt]);

  function changeRow(key, patch) {
    setStatus(null);
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addProcedure() {
    const key = `custom_${Date.now()}_${rows.length}`;
    setStatus(null);
    setRows((current) => [...current, { key, label: '', price: '', duration: '30', sessions: '1', active: true }]);
  }

  async function saveProcedures(event) {
    event.preventDefault();
    if (!uid || !isDentist || saving || !rows) return;
    setSaving(true);
    setStatus(null);
    const dentalProcedures = rows
      .filter((row) => row.label.trim() || defaultLabels.has(row.key))
      .map((row) => ({
        ...row,
        label: row.label.trim() || defaultLabels.get(row.key),
        price: Number(row.price || 0),
        duration: Number(row.duration || 30),
        sessions: Number(row.sessions || 1),
      }));
    try {
      await updateDoc(doc(db, 'doctors', uid), { dentalProcedures });
      updateProfile({ dentalProcedures });
      setRows(editableProcedures({ dentalProcedures }));
      setStatus('success');
    } catch {
      setStatus('error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppLayout showBackOnMobile>
      <Container maxWidth="lg" sx={{ py: 2 }}>
        {loading && <CircularProgress size={28} aria-label={t('Loading', 'جارٍ التحميل')} />}
        {!loading && !isDentist && (
          <Alert severity="info" action={
            <Button component={Link} href={`/settings?lang=${isArabic ? 'ar' : 'en'}`} color="inherit">
              {t('Practice settings', 'إعدادات العيادة')}
            </Button>
          }>
            {t('Enable Dental practice in settings to manage procedures and prices.', 'فعّل عيادة الأسنان في الإعدادات لإدارة الإجراءات والأسعار.')}
          </Alert>
        )}
        {isDentist && loadError && (
          <Alert severity="error" action={
            <Button color="inherit" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
              {t('Retry', 'إعادة المحاولة')}
            </Button>
          }>
            {t('Could not load the procedure catalog.', 'تعذّر تحميل قائمة الإجراءات.')}
          </Alert>
        )}
        {isDentist && !loading && !loadError && !rows && (
          <CircularProgress size={28} aria-label={t('Loading procedures', 'جارٍ تحميل الإجراءات')} />
        )}
        {isDentist && !loading && rows && (
          <Box component="form" onSubmit={saveProcedures}>
            <Stack gap={2}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={1}>
                  <Typography variant="body2" color="text.secondary">
                    {t('Set prices in EGP and turn off procedures you don’t offer.', 'حدّد الأسعار بالجنيه المصري وأوقف الإجراءات التي لا تقدّمها.')}
                  </Typography>
                  <Button type="submit" variant="contained" startIcon={<SaveRoundedIcon />} loading={saving}>
                    {t('Save procedures', 'حفظ الإجراءات')}
                  </Button>
                </Stack>
                {status && (
                  <Alert severity={status} sx={{ mt: 2 }}>
                    {status === 'success'
                      ? t('Procedure catalog saved.', 'تم حفظ قائمة الإجراءات.')
                      : t('Could not save the procedure catalog. Try again.', 'تعذّر حفظ قائمة الإجراءات. حاول مرة أخرى.')}
                  </Alert>
                )}
              </Paper>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 }}>
                {rows.map((row) => (
                  <Paper key={row.key} variant="outlined" sx={{ p: 2, bgcolor: row.active ? 'background.paper' : 'grey.50' }}>
                    <Stack gap={1.5}>
                      <TextField
                        label={t('Procedure name', 'اسم الإجراء')}
                        value={row.label}
                        onChange={(event) => changeRow(row.key, { label: event.target.value })}
                        disabled={saving}
                        size="small"
                        fullWidth
                      />
                      <Stack direction={{ sm: 'row' }} gap={1}>
                        {[
                          { field: 'price', label: t('Price (EGP)', 'السعر (ج.م.)'), min: 0, step: 0.01 },
                          { field: 'duration', label: t('Minutes', 'الدقائق'), min: 1, step: 1 },
                          { field: 'sessions', label: t('Sessions', 'الجلسات'), min: 1, step: 1 },
                        ].map(({ field, label, min, step }) => (
                          <TextField
                            key={field}
                            label={label}
                            value={row[field]}
                            onChange={(event) => changeRow(row.key, { [field]: event.target.value })}
                            disabled={saving}
                            type="number"
                            slotProps={{ htmlInput: { min, step } }}
                            size="small"
                            fullWidth
                          />
                        ))}
                      </Stack>
                      <FormControlLabel
                        control={<Switch checked={row.active} disabled={saving} onChange={(_, checked) => changeRow(row.key, { active: checked })} />}
                        label={t('Available for booking', 'متاح للحجز')}
                      />
                    </Stack>
                  </Paper>
                ))}
              </Box>
              <Button startIcon={<AddRoundedIcon />} variant="outlined" disabled={saving} onClick={addProcedure}>
                {t('Add procedure', 'إضافة إجراء')}
              </Button>
            </Stack>
          </Box>
        )}
      </Container>
    </AppLayout>
  );
}
