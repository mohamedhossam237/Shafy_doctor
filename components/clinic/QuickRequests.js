'use client';
import * as React from 'react';
import {
  Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  List, ListItemButton, ListItemText, Snackbar, Alert, TextField, IconButton, Stack,
} from '@mui/material';
import ScienceIcon from '@mui/icons-material/Science';
import PanToolIcon from '@mui/icons-material/PanTool';
import BlockIcon from '@mui/icons-material/Block';
import ChatIcon from '@mui/icons-material/Chat';
import SendIcon from '@mui/icons-material/Send';
import { sendClinicRequest, CLINIC_REQUESTS } from '@/lib/clinic/queue';

const ITEMS = [
  { type: 'labs', Icon: ScienceIcon, color: '#0891b2' },
  { type: 'need_someone', Icon: PanToolIcon, color: '#d97706' },
  { type: 'stop_booking', Icon: BlockIcon, color: '#dc2626' },
  { type: 'custom', Icon: ChatIcon, color: '#7c3aed' },
];

const PRESETS_AR = ['هات لي قهوة ☕', 'استنى شوية قبل ما تدخّل حد', 'كلّم المريض اللي جاي يأكد', 'خلّي المريض اللي برا يستنى ٥ دقايق'];
const PRESETS_EN = ['Bring me a coffee ☕', 'Wait a bit before sending anyone in', 'Call the next patient to confirm', 'Ask the patient outside to wait 5 minutes'];

/** One-click requests from the doctor to the assistant (queueCalls with a `type`). */
export default function QuickRequests({ doctorUid, clinicId = null, currentUid, patient = null, isArabic = true, sx }) {
  const [busy, setBusy] = React.useState(null);
  const [msgOpen, setMsgOpen] = React.useState(false);
  const [confirmStop, setConfirmStop] = React.useState(false);
  const [text, setText] = React.useState('');
  const [toast, setToast] = React.useState(null);

  const send = async (type, message = null) => {
    setBusy(type);
    try {
      await sendClinicRequest({ doctorUid, clinicId, currentUid, type, message, patient: type === 'labs' ? patient : null });
      const r = CLINIC_REQUESTS[type];
      setToast({ severity: 'success', text: `✓ ${isArabic ? r.sentAr : r.sentEn}` });
    } catch (e) {
      console.error('[QuickRequests]', e);
      setToast({ severity: 'error', text: isArabic ? 'ماقدرناش نبعت للمساعد. اتأكد من النت.' : 'Could not reach the assistant. Check your connection.' });
    } finally {
      setBusy(null);
    }
  };

  const onClick = (type) => {
    if (type === 'custom') return setMsgOpen(true);
    if (type === 'stop_booking') return setConfirmStop(true);
    return send(type);
  };

  const sendCustom = (m) => {
    const body = String(m || '').trim();
    if (!body) return;
    setMsgOpen(false);
    setText('');
    send('custom', body);
  };

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, ...sx }}>
      {ITEMS.map(({ type, Icon, color }) => (
        <Button
          key={type}
          onClick={() => onClick(type)}
          disabled={!!busy}
          variant="outlined"
          sx={{
            flexDirection: 'column', gap: 0.5, py: 1.2, borderRadius: 3, borderColor: '#e2e8f0',
            bgcolor: '#f8fafc', color, fontWeight: 800, fontSize: 12, minWidth: 0, textTransform: 'none',
          }}
        >
          {busy === type ? <CircularProgress size={18} sx={{ color }} /> : <Icon fontSize="small" />}
          {isArabic ? CLINIC_REQUESTS[type].ar : CLINIC_REQUESTS[type].en}
        </Button>
      ))}

      <Dialog open={msgOpen} onClose={() => setMsgOpen(false)} fullWidth maxWidth="xs" dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle sx={{ fontWeight: 900 }}>{isArabic ? 'رسالة للمساعد' : 'Message the assistant'}</DialogTitle>
        <DialogContent>
          <List dense>
            {(isArabic ? PRESETS_AR : PRESETS_EN).map((m) => (
              <ListItemButton key={m} onClick={() => sendCustom(m)} sx={{ borderRadius: 2 }}>
                <ListItemText primary={m} primaryTypographyProps={{ fontWeight: 700, textAlign: 'start' }} />
              </ListItemButton>
            ))}
          </List>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <TextField
              fullWidth size="small" autoFocus value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') sendCustom(text); }}
              placeholder={isArabic ? 'اكتب رسالتك…' : 'Type your message…'}
              inputProps={{ maxLength: 300 }}
            />
            <IconButton onClick={() => sendCustom(text)} sx={{ bgcolor: '#7c3aed', color: '#fff', '&:hover': { bgcolor: '#6d28d9' } }}>
              <SendIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />
            </IconButton>
          </Stack>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmStop} onClose={() => setConfirmStop(false)} dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle sx={{ fontWeight: 900 }}>{isArabic ? 'وقّف الحجز النهارده؟' : 'Stop booking for today?'}</DialogTitle>
        <DialogContent>
          {isArabic ? 'هيوصل للمساعد إنه مايحجزش مواعيد جديدة لليوم.' : 'The assistant will be told not to book any new appointments today.'}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmStop(false)}>{isArabic ? 'إلغاء' : 'Cancel'}</Button>
          <Button color="error" variant="contained" onClick={() => { setConfirmStop(false); send('stop_booking'); }}>
            {isArabic ? 'ابعت' : 'Send'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
