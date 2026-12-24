'use client';
import * as React from 'react';
import { Alert, Box, Button, Divider, Snackbar, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditCalendarIcon from '@mui/icons-material/EditCalendar';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { arrayUnion, doc, increment, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { updateDoc } from '@/lib/offlineFirestore';
import { apptTotal, format12h } from '@/lib/clinic/queue';
import { dentalBookingLabel, getAppointmentTypeInfo } from '@/lib/appointmentUtils';
import { medicalRep } from '@/lib/visit/target';
import UpdateAppointmentDialog from '@/components/reports/UpdateAppointmentDialog';
import ExtraFeeDialog from '@/components/reports/ExtraFeeDialog';
import WhatsAppNotifyDialog from '@/components/reports/WhatsAppNotifyDialog';

const toWaDigits = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  return digits.startsWith('20') ? digits : `20${digits}`;
};
const feeAmount = (fee) => Number(fee?.amount ?? fee?.price) || 0;

/** "الخميس، 24 ديسمبر 2026" from the booking's own date. */
export function longDate(ymd, isArabic) {
  const [y, m, d] = String(ymd || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Intl.DateTimeFormat(isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(y, m - 1, d));
}

const statusMessage = (appt, clinic, isArabic) => {
  const when = [longDate(appt.date, isArabic), format12h(appt.time, isArabic)].filter(Boolean).join(isArabic ? '، ' : ', ');
  const dr = (isArabic ? appt.doctorName_ar || appt.doctorName_en : appt.doctorName_en || appt.doctorName_ar) || '';
  const name = appt.patientName || '';
  const at = clinic ? (isArabic ? ` في ${clinic}` : ` at ${clinic}`) : '';
  const map = isArabic ? {
    confirmed: `مرحبًا ${name}، تم تأكيد موعدك مع ${dr}${at} بتاريخ ${when}.`,
    completed: `شكرًا ${name}! تم إنهاء موعدك مع ${dr}.`,
    cancelled: `مرحبًا ${name}، تم إلغاء موعدك مع ${dr}.`,
    pending: `طلب الموعد قيد المراجعة لزيارة ${dr}.`,
  } : {
    confirmed: `Hi ${name}, your appointment with ${dr}${at} on ${when} is confirmed.`,
    completed: `Thank you ${name}! Your appointment with ${dr} is completed.`,
    cancelled: `Hi ${name}, your appointment with ${dr} has been cancelled.`,
    pending: `Hi ${name}, your appointment request with ${dr} is pending review.`,
  };
  return map[appt.status] || map.pending;
};

function Row({ label, children }) {
  return (
    <Stack direction="row" justifyContent="space-between" gap={2} sx={{ py: 0.75 }}>
      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" fontWeight={700} component="div" sx={{ textAlign: 'end' }}>{children}</Typography>
    </Stack>
  );
}

/** The booking itself: when, where, contact and money, with the actions that change it. */
export default function AppointmentInfo({ appointment: a, doctor, isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [updating, setUpdating] = React.useState(false);
  const [addingFee, setAddingFee] = React.useState(false);
  const [message, setMessage] = React.useState(null);
  const [toast, setToast] = React.useState(null);

  const clinicRow = (doctor?.clinics || []).find((c) => c.id === (a.clinicId || a.clinicID));
  const clinic = clinicRow ? (isArabic ? clinicRow.name_ar || clinicRow.name_en : clinicRow.name_en || clinicRow.name_ar) : '';
  const fees = Array.isArray(a.extraFees) ? a.extraFees : [];
  const total = apptTotal(a);
  const egp = (n) => `${Number(n || 0).toLocaleString('en-US')} ${t('ج.م', 'EGP')}`;
  const queueNo = a.queueNumber || a.serialNumber;

  const addFee = async (fee) => {
    try {
      const next = total + fee.amount;
      await updateDoc(doc(db, 'appointments', a.id), {
        extraFees: arrayUnion({ name: fee.title, name_ar: fee.title, name_en: fee.title, amount: fee.amount, price: fee.amount, ...(fee.note ? { note: fee.note } : {}) }),
        additionalFees: increment(fee.amount), totalAmount: next, totalCost: next, updatedAt: serverTimestamp(),
      });
      setAddingFee(false);
      setToast({ severity: 'success', text: t('التكلفة اتضافت', 'Fee added') });
    } catch (e) {
      console.error('[Appointment] fee', e);
      setToast({ severity: 'error', text: t('ماقدرناش نضيف التكلفة. اتأكد من النت.', 'Could not add the fee. Check your connection.') });
    }
  };

  return (
    <Box>
      <Row label={t('نوع الزيارة', 'Visit type')}>{medicalRep(a) ? t('مندوب', 'Medical rep') : dentalBookingLabel(a, isArabic) || getAppointmentTypeInfo(a, isArabic).label}</Row>
      <Row label={t('التاريخ والوقت', 'Date & time')}>{[longDate(a.date, isArabic), format12h(a.time, isArabic)].filter(Boolean).join(t('، ', ', ')) || '—'}</Row>
      {clinic ? <Row label={t('العيادة', 'Clinic')}>{clinic}</Row> : null}
      {queueNo ? <Row label={t('الرقم التسلسلي', 'Serial number')}>#{queueNo}</Row> : null}
      {a.patientPhone ? <Row label={t('الموبايل', 'Phone')}><Box component="a" href={`tel:${a.patientPhone}`} dir="ltr" sx={{ color: 'primary.main' }}>{a.patientPhone}</Box></Row> : null}

      {!medicalRep(a) ? (
        <>
          <Divider sx={{ my: 1 }} />
          <Row label={t('رسوم الكشف', 'Checkup fee')}>{egp(a.doctorPrice)}</Row>
          {fees.map((fee, i) => <Row key={i} label={fee.name || fee.title || fee.description || t('تكلفة إضافية', 'Extra fee')}>{egp(feeAmount(fee))}</Row>)}
          <Row label={t('الإجمالي', 'Total')}>{egp(total)}</Row>
        </>
      ) : null}

      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.5 }}>
        <Button size="small" variant="outlined" startIcon={<EditCalendarIcon />} onClick={() => setUpdating(true)}>{t('عدّل الموعد', 'Edit appointment')}</Button>
        {!medicalRep(a) ? <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setAddingFee(true)}>{t('أضف تكلفة', 'Add fee')}</Button> : null}
        {a.patientPhone ? (
          <Button size="small" variant="outlined" color="success" startIcon={<WhatsAppIcon />} onClick={() => setMessage(statusMessage(a, clinic, isArabic))}>{t('واتساب', 'WhatsApp')}</Button>
        ) : null}
      </Stack>

      <UpdateAppointmentDialog
        open={updating} onClose={() => setUpdating(false)} appointment={a} isAr={isArabic}
        onSaved={(changes) => setMessage(statusMessage({ ...a, ...changes }, clinic, isArabic))}
      />
      <ExtraFeeDialog open={addingFee} onClose={() => setAddingFee(false)} onSave={addFee} isAr={isArabic} />
      <WhatsAppNotifyDialog open={message !== null} onClose={() => setMessage(null)} isAr={isArabic} message={message || ''} phoneDigits={toWaDigits(a.patientPhone)} />
      <Snackbar open={!!toast} autoHideDuration={4000} onClose={() => setToast(null)}>
        {toast ? <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
}
