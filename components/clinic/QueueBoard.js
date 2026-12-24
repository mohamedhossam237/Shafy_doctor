'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Alert, Box, Button, Chip, CircularProgress, Collapse, Dialog, DialogActions, DialogContent, DialogTitle,
  Paper, Snackbar, Stack, Typography,
} from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import {
  partitionQueue, callNextPatient, subscribeLatestQueueCall, minutesSince, isPaid, setQueueStatus,
  CLINIC_REQUESTS, format12h, nameWithRelation,
} from '@/lib/clinic/queue';
import { getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import QuickRequests from './QuickRequests';
import DoctorDelayDialog from './DoctorDelayDialog';

const CALL_FRESH_MS = 3 * 60 * 60 * 1000;

const withLang = (path, isArabic) => `${path}${path.includes('?') ? '&' : '?'}lang=${isArabic ? 'ar' : 'en'}`;

/**
 * Live waiting room for today: who is inside, who is waiting, who hasn't arrived.
 * "اللي بعده" closes the current patient and pings the assistant (queueCalls).
 */
export default function QueueBoard({ appointments = [], doctorUid, clinicId = null, currentUid, isArabic = true, unseenByPatient = {} }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [lastCall, setLastCall] = React.useState(null);
  const [showNotArrived, setShowNotArrived] = React.useState(false);
  const [delayOpen, setDelayOpen] = React.useState(false);
  const [picked, setPicked] = React.useState(null);
  const [confirmEmpty, setConfirmEmpty] = React.useState(false);
  const [toast, setToast] = React.useState(null);
  const [, tick] = React.useState(0);
  const t = (ar, en) => (isArabic ? ar : en);

  const { inRoom, waiting, notArrived, done } = React.useMemo(() => partitionQueue(appointments), [appointments]);

  React.useEffect(() => subscribeLatestQueueCall(doctorUid, setLastCall), [doctorUid]);

  // Refresh the "waiting for N min" labels.
  React.useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const go = (path) => router.push(withLang(path, isArabic));
  const fail = (text) => setToast({ severity: 'error', text });

  const send = async (target = null) => {
    setBusy(true);
    try {
      await callNextPatient({ doctorUid, clinicId, currentUid, inRoom, target });
    } catch (e) {
      console.error('[QueueBoard] call next failed', e);
      fail(t('ماقدرناش نبعت للمساعد. اتأكد من النت وجرب تاني.', 'Could not reach the assistant. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const onCallNext = () => (waiting.length === 0 ? setConfirmEmpty(true) : send());

  const admitDirect = async (a) => {
    setPicked(null);
    try {
      await Promise.all(inRoom.map((x) => setQueueStatus(x, 'done')));
      await setQueueStatus(a, 'in_room');
      go(`/appointments/${a.id}`);
    } catch (e) {
      fail(t('تعذر تحديث حالة المريض', 'Could not update the patient'));
    }
  };

  const callMillis = lastCall?.createdAt?.toMillis?.() || 0;
  const callFresh = lastCall && callMillis && Date.now() - callMillis < CALL_FRESH_MS;
  const nextUp = waiting[0];

  const receiptText = () => {
    if (!lastCall) return '';
    const req = lastCall.type && lastCall.type !== 'next' ? CLINIC_REQUESTS[lastCall.type] : null;
    if (req) {
      const sent = isArabic ? req.sentAr : req.sentEn;
      return `${sent}${lastCall.handled ? t(' • المساعد استلم ✓', ' • assistant got it ✓') : t('… مستني يستلم', '… waiting for the assistant')}`;
    }
    const who = lastCall.patientName ? ` (${lastCall.patientName})` : '';
    return lastCall.handled
      ? t(`المساعد استلم الطلب${who}`, `The assistant got it${who}`)
      : t(`اتبعت للمساعد${who}… مستني يستلم`, `Sent to the assistant${who}… waiting`);
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider' }} dir={isArabic ? 'rtl' : 'ltr'}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h6" fontWeight={900}>{t('العيادة دلوقتي', 'Clinic right now')}</Typography>
        <Stack direction="row" spacing={2}>
          <Counter label={t('في الانتظار', 'Waiting')} value={waiting.length} color="#d97706" />
          <Counter label={t('لسه موصلوش', 'Not here yet')} value={notArrived.length} color="#64748b" />
          <Counter label={t('خلص', 'Done')} value={done.length} color="#059669" />
        </Stack>
      </Stack>

      {/* With the doctor */}
      {inRoom.length > 0 ? inRoom.map((a) => (
        <Box
          key={a.id}
          onClick={() => go(`/appointments/${a.id}`)}
          sx={{
            display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: '#2563eb', color: '#fff',
            borderRadius: 3, p: 2, mb: 1.5, cursor: 'pointer', '&:hover': { bgcolor: '#1d4ed8' },
          }}
        >
          <Box sx={{ width: 44, height: 44, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.2)', display: 'grid', placeItems: 'center' }}>
            <MeetingRoomIcon />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="caption" sx={{ opacity: 0.8, fontWeight: 800 }}>{t('عندك دلوقتي', 'With you now')}</Typography>
            <Typography variant="h6" fontWeight={900} noWrap>{nameWithRelation(a, isArabic)}</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9, fontWeight: 700 }}>
              {minutesSince(a.enteredAt) != null
                ? t(`جوه من ${minutesSince(a.enteredAt)} د`, `In for ${minutesSince(a.enteredAt)} min`)
                : t('دخل دلوقتي', 'Just went in')} • {getAppointmentTypeInfo(a, isArabic).label}
            </Typography>
            <Typography variant="body2" fontWeight={900} sx={{ mt: 0.5, textDecoration: 'underline' }}>
              {t('افتح شاشة الكشف ←', 'Open the visit screen →')}
            </Typography>
          </Box>
          {unseenByPatient[a.patientId] ? <FilesBadge n={unseenByPatient[a.patientId]} light /> : null}
        </Box>
      )) : (
        <Box sx={{ border: '1px dashed #cbd5e1', borderRadius: 3, p: 2, textAlign: 'center', mb: 1.5 }}>
          <Typography color="text.secondary" fontWeight={800}>{t('مفيش حد عندك دلوقتي', 'Nobody is with you right now')}</Typography>
        </Box>
      )}

      {/* Call next */}
      <Button
        fullWidth variant="contained" onClick={onCallNext} disabled={busy}
        sx={{
          bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, borderRadius: 3, py: 1.5, minHeight: 64,
          flexDirection: 'column', textTransform: 'none',
        }}
      >
        {busy ? <CircularProgress size={24} color="inherit" /> : (
          <>
            <Stack direction="row" spacing={1} alignItems="center">
              <NotificationsActiveIcon />
              <Typography fontWeight={900} fontSize={20}>{t('اللي بعده', 'Next patient')}</Typography>
            </Stack>
            {nextUp ? (
              <Typography variant="body2" sx={{ opacity: 0.9, fontWeight: 700 }} noWrap>
                {t('عليه الدور:', 'Up next:')} {nextUp.patientName}
              </Typography>
            ) : null}
          </>
        )}
      </Button>

      <QuickRequests
        doctorUid={doctorUid} clinicId={clinicId} currentUid={currentUid}
        patient={inRoom[0] || null} isArabic={isArabic} sx={{ mt: 1.5 }}
      />

      {(waiting.length > 0 || notArrived.length > 0) && (
        <Button
          fullWidth onClick={() => setDelayOpen(true)} startIcon={<AccessTimeIcon />}
          sx={{ mt: 1.5, borderRadius: 3, border: '1px solid #fde68a', bgcolor: '#fffbeb', color: '#b45309', fontWeight: 800, textTransform: 'none' }}
        >
          {t('هتتأخر؟ أخّر باقي المواعيد وبلّغ المرضى', 'Running late? Push back the rest and tell patients')}
        </Button>
      )}

      {callFresh ? (
        <Stack
          direction="row" spacing={1} alignItems="center"
          sx={{ mt: 1.5, px: 1.5, py: 1, borderRadius: 2, bgcolor: lastCall.handled ? '#ecfdf5' : '#fffbeb' }}
        >
          {lastCall.handled ? <DoneAllIcon fontSize="small" sx={{ color: '#059669' }} /> : <HourglassTopIcon fontSize="small" sx={{ color: '#d97706' }} />}
          <Typography variant="body2" fontWeight={800} sx={{ color: lastCall.handled ? '#059669' : '#b45309' }}>
            {receiptText()}
          </Typography>
        </Stack>
      ) : null}

      {/* Waiting room */}
      {waiting.length > 0 && (
        <>
          <Typography fontWeight={900} sx={{ mt: 2.5, mb: 1 }}>{t(`في الانتظار (${waiting.length})`, `Waiting (${waiting.length})`)}</Typography>
          {waiting.map((a, i) => (
            <Row
              key={a.id} a={a} index={i + 1} isArabic={isArabic} files={unseenByPatient[a.patientId]}
              onClick={() => setPicked(a)}
              extra={minutesSince(a.arrivedAt) != null ? t(`مستني ${minutesSince(a.arrivedAt)} د`, `Waiting ${minutesSince(a.arrivedAt)} min`) : null}
            />
          ))}
          <Typography variant="caption" color="text.secondary">{t('دوس على أي مريض عشان تنادي عليه بالاسم', 'Click a patient to call them by name')}</Typography>
        </>
      )}

      {/* Not arrived yet */}
      {notArrived.length > 0 && (
        <>
          <Button
            onClick={() => setShowNotArrived((v) => !v)} color="inherit"
            endIcon={showNotArrived ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            sx={{ mt: 2, fontWeight: 900, textTransform: 'none', px: 0 }}
          >
            {t(`لسه موصلوش (${notArrived.length})`, `Not here yet (${notArrived.length})`)}
          </Button>
          <Collapse in={showNotArrived}>
            {notArrived.map((a) => (
              <Row key={a.id} a={a} muted isArabic={isArabic} files={unseenByPatient[a.patientId]} onClick={() => go(`/appointments/${a.id}`)} />
            ))}
          </Collapse>
        </>
      )}

      <DoctorDelayDialog open={delayOpen} onClose={() => setDelayOpen(false)} appointments={appointments} isArabic={isArabic} />

      <Dialog open={!!picked} onClose={() => setPicked(null)} dir={isArabic ? 'rtl' : 'ltr'} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 900 }}>{picked?.patientName || t('مريض', 'Patient')}</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary">{t('تعمل إيه مع المريض ده؟', 'What would you like to do?')}</Typography>
        </DialogContent>
        <DialogActions sx={{ flexDirection: 'column', alignItems: 'stretch', gap: 1, px: 3, pb: 2 }}>
          <Button variant="contained" color="success" onClick={() => { const a = picked; setPicked(null); send(a); }}>
            {t('نادي عليه بالاسم', 'Call them by name')}
          </Button>
          <Button variant="outlined" onClick={() => admitDirect(picked)}>{t('دخّله أنا', "I'll take them in")}</Button>
          <Button onClick={() => { const a = picked; setPicked(null); go(`/appointments/${a.id}`); }}>
            {t('تفاصيل الموعد', 'Appointment details')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmEmpty} onClose={() => setConfirmEmpty(false)} dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle sx={{ fontWeight: 900 }}>{t('مفيش حد في الانتظار', 'Nobody is waiting')}</DialogTitle>
        <DialogContent>{t('تبعت للمساعد برضه يدخّل اللي بعده؟', 'Ask the assistant to send in the next patient anyway?')}</DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmEmpty(false)}>{t('لأ', 'No')}</Button>
          <Button variant="contained" onClick={() => { setConfirmEmpty(false); send(); }}>{t('ابعت', 'Send')}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </Paper>
  );
}

function Counter({ label, value, color }) {
  return (
    <Box sx={{ textAlign: 'center' }}>
      <Typography fontWeight={900} sx={{ color, lineHeight: 1.2 }}>{value}</Typography>
      <Typography variant="caption" fontWeight={700} color="text.secondary">{label}</Typography>
    </Box>
  );
}

export function FilesBadge({ n, light, isArabic = true, withText = false }) {
  return (
    <Stack
      direction="row" alignItems="center" spacing={0.3}
      sx={{ bgcolor: light ? 'rgba(255,255,255,0.25)' : '#cffafe', color: light ? '#fff' : '#0891b2', borderRadius: 1.5, px: 0.8, py: 0.2 }}
    >
      <AttachFileIcon sx={{ fontSize: 14 }} />
      <Typography variant="caption" fontWeight={900}>{withText ? (isArabic ? `${n} جديد` : `${n} new`) : n}</Typography>
    </Stack>
  );
}

function Row({ a, index, onClick, muted, extra, files, isArabic }) {
  const type = getAppointmentTypeInfo(a, isArabic);
  return (
    <Stack
      direction="row" alignItems="center" spacing={1.5} onClick={onClick}
      sx={{ py: 1.2, px: 0.5, borderBottom: '1px solid #f1f5f9', cursor: 'pointer', opacity: muted ? 0.75 : 1, '&:hover': { bgcolor: '#f8fafc' } }}
    >
      <Box sx={{ width: 30, height: 30, borderRadius: 1.5, bgcolor: index ? '#fef3c7' : '#f1f5f9', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
        <Typography fontWeight={900} sx={{ color: index ? '#b45309' : '#94a3b8', fontSize: 14 }}>{index || '•'}</Typography>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography fontWeight={800} noWrap>{nameWithRelation(a, isArabic)}</Typography>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.3 }}>
          <AccessTimeIcon sx={{ fontSize: 13, color: '#94a3b8' }} />
          <Typography variant="caption" fontWeight={700} color="text.secondary">{format12h(a.time, isArabic) || '—'}</Typography>
          <Chip size="small" label={type.label} sx={{ height: 20, fontSize: 11, fontWeight: 800, bgcolor: type.bgcolor }} />
          {extra ? <Typography variant="caption" fontWeight={800} sx={{ color: '#d97706' }}>{extra}</Typography> : null}
        </Stack>
      </Box>
      <Stack spacing={0.5} alignItems="flex-end">
        {isPaid(a) ? <Chip size="small" label={isArabic ? 'مدفوع' : 'Paid'} sx={{ height: 20, fontSize: 11, fontWeight: 900, bgcolor: '#d1fae5', color: '#059669' }} /> : null}
        {files ? <FilesBadge n={files} /> : null}
      </Stack>
    </Stack>
  );
}
