'use client';
import * as React from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Stack, Switch, TextField, Typography,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { format12h, isInactiveStatus } from '@/lib/clinic/queue';
import { delayToday } from '@/lib/clinic/server';

const PRESETS = [15, 30, 45, 60, 90];

const shift = (hhmm, add) => {
  const [h = 0, m = 0] = String(hhmm || '').split(':').map((n) => parseInt(n, 10) || 0);
  const t = Math.min(h * 60 + m + add, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

/** "هتتأخر؟": shifts today's remaining bookings (server side) and tells the patients on WhatsApp. */
export default function DoctorDelayDialog({ open, onClose, appointments = [], isArabic = true }) {
  const [minutes, setMinutes] = React.useState(30);
  const [custom, setCustom] = React.useState('');
  const [notify, setNotify] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [result, setResult] = React.useState(null);

  const mins = custom ? parseInt(custom.replace(/[^\d]/g, ''), 10) || 0 : minutes;
  const valid = mins >= 5 && mins <= 240;

  // Same rule as the server: everyone not with the doctor / not finished moves.
  const affected = React.useMemo(() => appointments
    .filter((a) => {
      const st = String(a.status || 'pending').toLowerCase();
      return !isInactiveStatus(st) && st !== 'completed' && !['in_room', 'done'].includes(a.queueStatus) && a.time;
    })
    .sort((a, b) => String(a.time).localeCompare(String(b.time))), [appointments]);
  const toNotify = affected.filter((a) => a.queueStatus !== 'waiting').length;

  const close = () => {
    if (busy) return;
    setConfirming(false);
    setResult(null);
    onClose();
  };

  const run = async () => {
    setBusy(true);
    const r = await delayToday(mins, notify);
    setBusy(false);
    setConfirming(false);
    if (!r.success) {
      const notLinked = r.message === 'not a clinic account' || r.message === 'no doctor linked to this account';
      setResult({
        severity: 'error',
        text: notLinked
          ? (isArabic ? 'الحساب ده مش مربوط بعيادة.' : 'This account is not linked to a clinic.')
          : `${isArabic ? 'ماقدرناش نأخر المواعيد.' : 'Could not delay the appointments.'} ${r.message || ''}`,
      });
      return;
    }
    const failed = r.failed?.length ? ` ${isArabic ? 'ما وصلتش لـ:' : 'Not delivered to:'} ${r.failed.join(isArabic ? '، ' : ', ')}` : '';
    setResult({
      severity: 'success',
      text: isArabic
        ? `اتأخر ${r.shifted} موعد، واتبعت لـ ${r.notified} مريض.${failed}`
        : `${r.shifted} appointments moved, ${r.notified} patients notified.${failed}`,
    });
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" dir={isArabic ? 'rtl' : 'ltr'}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 900 }}>
        <AccessTimeIcon sx={{ color: '#d97706' }} />
        {isArabic ? 'هتتأخر النهارده؟' : 'Running late today?'}
      </DialogTitle>
      <DialogContent>
        {result ? (
          <Alert severity={result.severity} sx={{ mb: 2 }}>{result.text}</Alert>
        ) : null}

        <Typography variant="body2" fontWeight={800} color="text.secondary" sx={{ mb: 1 }}>
          {isArabic ? 'هتتأخر قد إيه؟' : 'How late?'}
        </Typography>
        <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }} alignItems="center">
          {PRESETS.map((p) => (
            <Chip
              key={p}
              label={isArabic ? `${p} د` : `${p} min`}
              onClick={() => { setMinutes(p); setCustom(''); }}
              color={!custom && minutes === p ? 'warning' : 'default'}
              variant={!custom && minutes === p ? 'filled' : 'outlined'}
              sx={{ fontWeight: 800 }}
            />
          ))}
          <TextField
            size="small" value={custom} onChange={(e) => setCustom(e.target.value)}
            placeholder={isArabic ? 'غير كده' : 'Other'} sx={{ width: 100 }}
            inputProps={{ inputMode: 'numeric', maxLength: 3 }}
          />
        </Stack>

        <FormControlLabel
          control={<Switch checked={notify} onChange={(e) => setNotify(e.target.checked)} />}
          label={isArabic ? 'ابعت للمرضى الميعاد الجديد على واتساب' : 'WhatsApp patients their new time'}
          sx={{ mb: 1 }}
        />

        <Typography variant="body2" fontWeight={800} color="text.secondary" sx={{ mt: 1, mb: 1 }}>
          {isArabic ? `هيتأخروا (${affected.length})` : `Will move (${affected.length})`}
        </Typography>
        <Box sx={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #f1f5f9', borderRadius: 2 }}>
          {affected.length === 0 ? (
            <Typography sx={{ p: 2, textAlign: 'center' }} color="text.secondary">
              {isArabic ? 'مفيش مواعيد باقية النهارده.' : 'No remaining appointments today.'}
            </Typography>
          ) : affected.map((a) => (
            <Stack key={a.id} direction="row" alignItems="center" gap={1} sx={{ px: 2, py: 1, borderBottom: '1px solid #f1f5f9' }}>
              <Typography sx={{ flex: 1, fontWeight: 700 }} noWrap>{a.patientName}</Typography>
              {a.queueStatus === 'waiting' ? <Chip size="small" label={isArabic ? 'وصل' : 'Here'} color="success" variant="outlined" /> : null}
              <Typography sx={{ fontWeight: 800, color: '#d97706' }} dir="ltr">
                {format12h(a.time, isArabic)} → {format12h(shift(a.time, valid ? mins : 0), isArabic)}
              </Typography>
            </Stack>
          ))}
        </Box>

        {confirming && !busy ? (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {isArabic
              ? `${affected.length} موعد هيتأخروا ${mins} دقيقة.${notify ? ` و ${toNotify} مريض هيوصلهم رسالة واتساب بالميعاد الجديد.` : ''}`
              : `${affected.length} appointments will move by ${mins} minutes.${notify ? ` ${toNotify} patients will get a WhatsApp with their new time.` : ''}`}
          </Alert>
        ) : null}
        {busy && notify ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
            {isArabic ? 'بنبعت الرسايل… حوالي ثانية لكل مريض.' : 'Sending messages… about a second per patient.'}
          </Typography>
        ) : null}
        {!valid ? (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            {isArabic ? 'اكتب من 5 لـ 240 دقيقة.' : 'Enter 5 to 240 minutes.'}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>{isArabic ? 'قفل' : 'Close'}</Button>
        {!result || result.severity === 'error' ? (
          <Button
            variant="contained" color="warning"
            disabled={busy || !affected.length || !valid}
            onClick={() => (confirming ? run() : setConfirming(true))}
          >
            {busy ? <CircularProgress size={20} color="inherit" /> : confirming
              ? (isArabic ? 'أكّد التأخير' : 'Confirm delay')
              : (isArabic ? `أخّر المواعيد ${mins} دقيقة` : `Delay by ${mins} min`)}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
