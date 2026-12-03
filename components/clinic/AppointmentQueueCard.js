'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Snackbar, Stack, Typography,
} from '@mui/material';
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EventSeatIcon from '@mui/icons-material/EventSeat';
import PersonOffIcon from '@mui/icons-material/PersonOff';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import UndoIcon from '@mui/icons-material/Undo';
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import {
  QUEUE_INFO, queueOf, isPaid, apptTotal, setQueueStatus, setNoShow, setPaid, clockOf,
} from '@/lib/clinic/queue';

/**
 * "المريض في العيادة": arrival → in room → done timeline, paid / no-show toggles,
 * and the button into the visit screen. Shared live with the assistant app.
 */
export default function AppointmentQueueCard({ appointment, isArabic = true }) {
  const router = useRouter();
  const [toast, setToast] = React.useState(null);
  const [confirmNoShow, setConfirmNoShow] = React.useState(false);
  const t = (ar, en) => (isArabic ? ar : en);

  const a = appointment;
  if (!a || a.clinicId === 'online_consultation' || a.isOnline === true) return null;

  const queue = queueOf(a);
  const queueInfo = queue ? QUEUE_INFO[queue] : null;
  const isNoShow = a.status === 'no_show';
  const isClosed = isNoShow || a.status === 'cancelled' || queue === 'done' || a.status === 'completed';
  const paid = isPaid(a);
  const isRep = a.bookingType === 'medical_rep';

  const run = async (fn, err = t('تعذر تحديث حالة المريض', 'Could not update the patient')) => {
    try {
      await fn();
      return true;
    } catch (e) {
      console.error(e);
      setToast(err);
      return false;
    }
  };

  const openVisit = async () => {
    if (queue !== 'in_room' && !(await run(() => setQueueStatus(a, 'in_room')))) return;
    router.push(`/visit/${a.id}?lang=${isArabic ? 'ar' : 'en'}`);
  };

  const steps = [
    { label: t('وصل', 'Arrived'), at: clockOf(a.arrivedAt, isArabic) },
    { label: t('دخل', 'Went in'), at: clockOf(a.enteredAt, isArabic) },
    { label: t('خرج', 'Left'), at: clockOf(a.finishedAt, isArabic) },
  ];

  const qBtn = (bg) => ({ flex: 1, minWidth: 140, bgcolor: bg, '&:hover': { bgcolor: bg, filter: 'brightness(0.92)' }, borderRadius: 3, fontWeight: 800, textTransform: 'none' });

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider' }} dir={isArabic ? 'rtl' : 'ltr'}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Typography fontWeight={900} fontSize={16}>{t('المريض في العيادة', 'Patient in clinic')}</Typography>
        {queueInfo ? (
          <Chip size="small" label={isArabic ? queueInfo.ar : queueInfo.en} sx={{ bgcolor: queueInfo.bg, color: queueInfo.color, fontWeight: 900 }} />
        ) : (
          <Chip size="small" label={isNoShow ? t('ما جاش', 'No-show') : t('لسه موصلش', 'Not here yet')} sx={{ bgcolor: '#f1f5f9', color: '#64748b', fontWeight: 900 }} />
        )}
      </Stack>

      <Stack direction="row" justifyContent="space-between" sx={{ mb: 2 }}>
        {steps.map((s) => (
          <Box key={s.label} sx={{ flex: 1, textAlign: 'center' }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: s.at ? '#2563eb' : '#e2e8f0', mx: 'auto', mb: 0.8 }} />
            <Typography variant="caption" fontWeight={700} color="text.secondary">{s.label}</Typography>
            <Typography fontWeight={800} fontSize={13}>{s.at || '—'}</Typography>
          </Box>
        ))}
      </Stack>

      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
        {!isRep && (
          <Chip
            size="small"
            label={paid ? t(`مدفوع ${a.paidAmount || apptTotal(a)} ج.م`, `Paid ${a.paidAmount || apptTotal(a)} EGP`) : t('لسه مدفعش', 'Not paid yet')}
            sx={{ bgcolor: paid ? '#d1fae5' : '#fef3c7', color: paid ? '#059669' : '#b45309', fontWeight: 800 }}
          />
        )}
        {a.reminderSentAt ? (
          <Chip size="small" label={a.reminderAuto ? t('اتبعتله تذكير أوتوماتيك', 'Auto reminder sent') : t('اتبعتله تذكير', 'Reminder sent')} sx={{ bgcolor: '#eff6ff', color: '#2563eb', fontWeight: 800 }} />
        ) : null}
      </Stack>

      {!isClosed && (
        <Stack direction="row" flexWrap="wrap" gap={1.2}>
          {queue !== 'in_room' && (
            <Button variant="contained" startIcon={<MeetingRoomIcon />} sx={qBtn('#2563eb')} onClick={() => run(() => setQueueStatus(a, 'in_room'))}>
              {t('دخّله', 'Send in')}
            </Button>
          )}
          {queue === 'in_room' && (
            <Button variant="contained" startIcon={<CheckCircleIcon />} sx={qBtn('#059669')} onClick={() => run(() => setQueueStatus(a, 'done'))}>
              {t('خلص الكشف', 'Finish visit')}
            </Button>
          )}
          {!queue && (
            <Button variant="contained" startIcon={<EventSeatIcon />} sx={qBtn('#d97706')} onClick={() => run(() => setQueueStatus(a, 'waiting'))}>
              {t('وصل', 'Arrived')}
            </Button>
          )}
          {!queue && (
            <Button variant="contained" startIcon={<PersonOffIcon />} sx={qBtn('#78716c')} onClick={() => setConfirmNoShow(true)}>
              {t('ما جاش', 'No-show')}
            </Button>
          )}
        </Stack>
      )}

      <Stack direction="row" flexWrap="wrap" gap={1.2} sx={{ mt: 1.2 }}>
        {!isRep && !isNoShow && (
          <Button
            variant="outlined" startIcon={<AccountBalanceWalletIcon />}
            color={paid ? 'error' : 'success'}
            sx={{ flex: 1, minWidth: 140, borderRadius: 3, fontWeight: 800, textTransform: 'none' }}
            onClick={() => run(() => setPaid(a, !paid), t('تعذر تحديث الدفع', 'Could not update payment'))}
          >
            {paid ? t('إلغاء الدفع', 'Mark unpaid') : t(`اتدفع (${apptTotal(a)} ج.م)`, `Mark paid (${apptTotal(a)} EGP)`)}
          </Button>
        )}
        {(queue || isNoShow) && (
          <Button
            variant="outlined" color="inherit" startIcon={<UndoIcon />}
            sx={{ flex: 1, minWidth: 140, borderRadius: 3, fontWeight: 800, textTransform: 'none', color: '#64748b' }}
            onClick={() => run(() => (isNoShow ? setNoShow(a, false) : setQueueStatus(a, null)))}
          >
            {isNoShow ? t('رجّعه للمواعيد', 'Back to appointments') : t('تراجع', 'Undo')}
          </Button>
        )}
      </Stack>

      {!isClosed && (
        <Button
          fullWidth variant="contained" startIcon={<MedicalServicesIcon />} onClick={openVisit}
          sx={{ mt: 2, py: 1.5, borderRadius: 3, bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, fontWeight: 900, fontSize: 16, textTransform: 'none' }}
        >
          {queue === 'in_room' ? t('افتح شاشة الكشف', 'Open the visit screen') : t('دخّله وابدأ الكشف', 'Send in and start the visit')}
        </Button>
      )}

      <Dialog open={confirmNoShow} onClose={() => setConfirmNoShow(false)} dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle sx={{ fontWeight: 900 }}>{t('المريض ما جاش؟', 'Patient did not come?')}</DialogTitle>
        <DialogContent>{t('الميعاد هيتفضى ومش هيتحسب في الفلوس.', 'The slot is freed and not counted in revenue.')}</DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmNoShow(false)}>{t('إلغاء', 'Cancel')}</Button>
          <Button color="error" variant="contained" onClick={() => { setConfirmNoShow(false); run(() => setNoShow(a, true)); }}>
            {t('ما جاش', 'No-show')}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)}>
        {toast ? <Alert severity="error" variant="filled" onClose={() => setToast(null)}>{toast}</Alert> : undefined}
      </Snackbar>
    </Paper>
  );
}
