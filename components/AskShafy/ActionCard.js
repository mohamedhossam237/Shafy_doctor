'use client';
import * as React from 'react';
import Link from 'next/link';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import EventRepeatRoundedIcon from '@mui/icons-material/EventRepeatRounded';
import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import MedicationRoundedIcon from '@mui/icons-material/MedicationRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { PATIENT_FIELDS, checkArgs, nextFieldValue } from '@/lib/agent/tools';
import { dayName } from '@/lib/agent/values';
import { whatsappUrl } from '@/lib/agent/payloads';

export const ACTION_TITLES = {
  book_appointment: ['حجز ميعاد', 'Book appointment'],
  reschedule_appointment: ['تأجيل / نقل ميعاد', 'Move appointment'],
  cancel_appointment: ['إلغاء ميعاد', 'Cancel appointment'],
  set_appointment_status: ['حالة ميعاد', 'Appointment status'],
  add_patient: ['إضافة مريض', 'Add patient'],
  update_patient: ['تعديل بيانات مريض', 'Update patient'],
  draft_report: ['تقرير / روشتة', 'Report / prescription'],
  draft_whatsapp: ['رسالة واتساب', 'WhatsApp message'],
};
const ICONS = {
  book_appointment: EventAvailableRoundedIcon, reschedule_appointment: EventRepeatRoundedIcon, cancel_appointment: EventBusyRoundedIcon,
  set_appointment_status: HowToRegRoundedIcon, add_patient: PersonAddAltRoundedIcon, update_patient: EditNoteRoundedIcon,
  draft_report: MedicationRoundedIcon, draft_whatsapp: WhatsAppIcon,
};
const ERRORS = {
  slot_taken: ['الميعاد ده اتحجز. اختار وقت تاني.', 'This time was just booked. Choose another.'],
  closed: ['الميعاد ده خلص أو اتلغى بالفعل.', 'This appointment is already finished or cancelled.'],
  in_visit: ['المريض جوه الكشف دلوقتي.', 'The patient is in the visit now.'],
  changed: ['البيانات اتغيرت من وقت الاقتراح. اطلبها من شافي تاني.', 'This record changed since the proposal. Ask Shafy again.'],
  missing: ['السجل مش موجود أو مش تبعك.', 'The record was not found in your clinic.'],
  offline: ['مفيش نت. ماتنفذش حاجة.', 'You are offline. Nothing was saved.'],
  patient_exists: ['فيه مريض بنفس الاسم عندك.', 'A patient with this name already exists.'],
  phone_exists: ['التليفون ده مسجل لمريض تاني. لو قريبه، ضيفه من صفحة المرضى.', 'This phone belongs to another patient. Add relatives from the Patients page.'],
  past: ['الوقت ده فات.', 'That time has passed.'],
  bad_date: ['التاريخ مش صحيح.', 'Invalid date.'], bad_time: ['الوقت مش صحيح.', 'Invalid time.'],
  bad_phone: ['التليفون مش صحيح.', 'Invalid phone.'], bad_name: ['الاسم ناقص.', 'Name is missing.'], bad_age: ['السن مش صحيح.', 'Invalid age.'],
  bad_gender: ['اكتب ذكر أو أنثى.', 'Enter male or female.'], empty: ['مفيش محتوى يتحفظ.', 'Nothing to save.'],
};
const GENDER = { male: ['ذكر', 'Male'], female: ['أنثى', 'Female'] };

export function format12(time, isArabic) {
  const [h, m] = String(time || '').split(':').map(Number);
  if (!Number.isFinite(h)) return '';
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? (isArabic ? 'ص' : 'AM') : (isArabic ? 'م' : 'PM')}`;
}
const dayText = (date, isArabic) => (date ? `${isArabic ? `${dayName(date)} ` : ''}${date.split('-').reverse().join('/')}` : '');

/** One line describing a proposal, also used as the assistant's turn in the chat history. */
export function proposalSummary(p, isArabic = true) {
  const title = ACTION_TITLES[p.type]?.[isArabic ? 0 : 1] || p.type;
  const name = p.target?.patientName || p.args?.name || '';
  const when = p.args?.date ? `${p.args.date} ${p.args.time}` : '';
  const state = { done: ['تم', 'done'], cancelled: ['اتلغى الاقتراح', 'dismissed'], pending: ['في انتظار التأكيد', 'waiting for confirmation'] }[p.status || 'pending'];
  return [title, name, when, `(${state[isArabic ? 0 : 1]})`].filter(Boolean).join(' - ');
}

const Row = ({ label, children }) => (
  <Stack direction="row" gap={1.5} alignItems="baseline">
    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 84, flexShrink: 0 }}>{label}</Typography>
    <Typography variant="body2" fontWeight={700} sx={{ whiteSpace: 'pre-wrap', minWidth: 0, overflowWrap: 'anywhere' }}>{children}</Typography>
  </Stack>
);

/** The label sits above the field: MUI's floating label is not mirrored in Arabic. */
const Field = ({ label, ...props }) => (
  <Box component="label" sx={{ display: 'block', flex: 1, minWidth: 0 }}>
    <Typography component="span" variant="body2" color="text.secondary" fontWeight={700} sx={{ display: 'block', mb: 0.25 }}>{label}</Typography>
    <TextField size="small" fullWidth {...props} />
  </Box>
);

/** A change Shafy proposes. Nothing is saved until the doctor presses confirm; each card runs once. */
export default function ActionCard({ proposal, isArabic = true, onChange, execute, registerConfirm }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const pick = (pair) => (pair ? pair[isArabic ? 0 : 1] : '');
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(proposal.args);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const running = React.useRef(false);
  const { type, target = {}, args, status = 'pending', warning } = proposal;
  const explain = (code) => pick(ERRORS[code]) || t('ماقدرناش نحفظ. اتأكد من النت والصلاحيات وجرّب تاني.', 'Could not save. Check your connection and permissions, then try again.');

  const confirm = async () => {
    if (running.current || status !== 'pending') return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await execute(proposal);
      onChange({ ...proposal, status: 'done', link: result?.link || '' });
    } catch (e) {
      console.error('[Shafy action]', type, e?.code || e);
      setError(explain(e?.code));
      running.current = false;
    } finally {
      setBusy(false);
    }
  };
  // Lets the chat run several cards in a row. A card being edited waits for the doctor.
  React.useEffect(() => {
    registerConfirm?.(status === 'pending' && !editing ? confirm : null);
    return () => registerConfirm?.(null);
  });
  const saveEdit = () => {
    const checked = checkArgs(type, draft);
    if (checked.error) { setError(explain(checked.error)); return; }
    setError('');
    setEditing(false);
    onChange({ ...proposal, args: checked.args, warning: null });
  };

  const input = (key, label, props = {}) => (
    <Field key={key} label={label} value={draft[key] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))} {...props} />
  );
  const clinicName = target.clinics?.find((c) => c.id === args.clinicId)?.name;
  const fieldLabel = PATIENT_FIELDS[args.field]?.[isArabic ? 'ar' : 'en'];
  const shown = (v) => (args.field === 'gender' ? pick(GENDER[v]) || v : Array.isArray(v) ? v.join('، ') : String(v ?? ''));
  const canEdit = !['cancel_appointment', 'set_appointment_status'].includes(type);
  const Icon = ICONS[type];
  const waUrl = type === 'draft_whatsapp' ? whatsappUrl(target.phone, args.message) : '';

  const editor = {
    book_appointment: () => [
      input('date', t('التاريخ', 'Date'), { type: 'date' }), input('time', t('الوقت', 'Time'), { type: 'time' }),
      input('visitType', t('النوع', 'Type'), { select: true, children: [<MenuItem key="c" value="checkup">{t('كشف', 'Check-up')}</MenuItem>, <MenuItem key="f" value="followup">{t('إعادة', 'Follow-up')}</MenuItem>] }),
      target.clinics?.length > 1 ? input('clinicId', t('العيادة', 'Clinic'), { select: true, children: target.clinics.map((c) => <MenuItem key={c.id} value={c.id}>{c.name || c.id}</MenuItem>) }) : null,
    ],
    reschedule_appointment: () => [
      input('date', t('التاريخ', 'Date'), { type: 'date' }), input('time', t('الوقت', 'Time'), { type: 'time' }),
    ],
    add_patient: () => [
      input('name', t('الاسم', 'Name')), input('phone', t('التليفون', 'Phone'), { inputProps: { dir: 'ltr' } }), input('age', t('السن', 'Age')),
      input('gender', t('النوع', 'Gender'), { select: true, children: [<MenuItem key="n" value="">{t('مش محدد', 'Not set')}</MenuItem>, ...Object.keys(GENDER).map((g) => <MenuItem key={g} value={g}>{pick(GENDER[g])}</MenuItem>)] }),
    ],
    update_patient: () => [input('value', fieldLabel, { multiline: true })],
    draft_report: () => [
      ...[['complaint', t('الشكوى', 'Complaint')], ['findings', t('الفحص', 'Findings')], ['diagnosis', t('التشخيص', 'Diagnosis')], ['plan', t('الخطة', 'Plan')]].map(([k, l]) => input(k, l, { multiline: true })),
      ...(draft.medications || []).map((m, i) => (
        <Stack key={`m${i}`} direction={{ xs: 'column', sm: 'row' }} gap={0.75}>
          {[['name', t('الدواء', 'Drug')], ['dose', t('الجرعة', 'Dose')], ['frequency', t('التكرار', 'Frequency')], ['duration', t('المدة', 'Duration')]].map(([k, l]) => (
            <Field key={k} label={l} value={m[k] || ''} onChange={(e) => setDraft((d) => ({ ...d, medications: d.medications.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) }))} />
          ))}
        </Stack>
      )),
    ],
    draft_whatsapp: () => [input('message', t('الرسالة', 'Message'), { multiline: true, minRows: 3 })],
  };

  return (
    <Paper variant="outlined" dir={isArabic ? 'rtl' : 'ltr'} sx={{ p: 2, borderRadius: '16px', borderWidth: status === 'pending' ? 2 : 1, borderColor: status === 'pending' ? 'primary.main' : 'divider', textAlign: 'start' }}>
      <Stack direction="row" gap={1} alignItems="center" sx={{ mb: 1.25 }}>
        {Icon ? <Icon color={status === 'cancelled' ? 'disabled' : 'primary'} /> : null}
        <Typography fontWeight={900} sx={{ flex: 1 }}>{pick(ACTION_TITLES[type])}</Typography>
        <Chip size="small" color={status === 'done' ? 'success' : status === 'cancelled' ? 'default' : 'warning'}
          label={status === 'done' ? (waUrl ? t('اتفتح واتساب', 'WhatsApp opened') : t('تم الحفظ', 'Saved')) : status === 'cancelled' ? t('ماتنفذش', 'Not done') : t('محتاج تأكيدك', 'Needs your OK')} />
      </Stack>
      {editing ? (
        <Stack spacing={1.25}>{editor[type]?.()}</Stack>
      ) : (
        <Stack spacing={0.5}>
          {target.patientName ? <Row label={t('المريض', 'Patient')}>{target.patientName}{target.age != null && target.age !== '' ? `، ${target.age} ${t('سنة', 'y')}` : ''}{target.phone ? ` (\u2066…${target.phone.slice(-4)}\u2069)` : ''}</Row> : null}
          {target.from?.date ? <Row label={args.date ? t('من', 'From') : t('الميعاد', 'Appointment')}>{dayText(target.from.date, isArabic)}{t('، ', ', ')}{format12(target.from.time, isArabic)}</Row> : null}
          {args.date ? <Row label={target.from ? t('إلى', 'To') : t('الميعاد', 'When')}>{dayText(args.date, isArabic)}{t('، ', ', ')}{format12(args.time, isArabic)}</Row> : null}
          {args.visitType ? <Row label={t('النوع', 'Type')}>{args.visitType === 'followup' ? t('إعادة', 'Follow-up') : t('كشف', 'Check-up')}</Row> : null}
          {args.status ? <Row label={t('الحالة', 'Status')}>{args.status === 'no_show' ? t('ماجاش', 'Did not come') : t('متأكد', 'Confirmed')}</Row> : null}
          {clinicName ? <Row label={t('العيادة', 'Clinic')}>{clinicName}</Row> : null}
          {type === 'add_patient' ? (
            <>
              <Row label={t('الاسم', 'Name')}>{args.name}</Row>
              <Row label={t('التليفون', 'Phone')}><span dir="ltr">{args.phone}</span></Row>
              {args.age != null ? <Row label={t('السن', 'Age')}>{args.age}</Row> : null}
              {args.gender ? <Row label={t('النوع', 'Gender')}>{pick(GENDER[args.gender])}</Row> : null}
            </>
          ) : null}
          {type === 'update_patient' ? (
            <>
              <Row label={`${fieldLabel} (${t('قبل', 'before')})`}>{shown(target.before) || '—'}</Row>
              <Row label={`${fieldLabel} (${t('بعد', 'after')})`}>{shown(nextFieldValue(target.before, args))}</Row>
            </>
          ) : null}
          {type === 'draft_report' ? (
            <>
              {args.complaint ? <Row label={t('الشكوى', 'Complaint')}>{args.complaint}</Row> : null}
              {args.findings ? <Row label={t('الفحص', 'Findings')}>{args.findings}</Row> : null}
              {args.diagnosis ? <Row label={t('التشخيص', 'Diagnosis')}>{args.diagnosis}</Row> : null}
              {args.plan ? <Row label={t('الخطة', 'Plan')}>{args.plan}</Row> : null}
              {args.medications?.length ? <Row label={t('الأدوية', 'Drugs')}>{args.medications.map((m) => [m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' - ')).join('\n')}</Row> : null}
            </>
          ) : null}
          {type === 'draft_whatsapp' ? <Row label={t('الرسالة', 'Message')}>{args.message}</Row> : null}
        </Stack>
      )}
      {status === 'pending' && warning === 'outside_hours' ? <Alert severity="warning" sx={{ mt: 1 }}>{t('الوقت ده بره مواعيد العيادة المسجلة.', 'This is outside the clinic’s saved hours.')}</Alert> : null}
      {status === 'pending' && warning === 'has_upcoming' ? <Alert severity="warning" sx={{ mt: 1 }}>{t('المريض ده عنده ميعاد جاي بالفعل. ده هيبقى حجز إضافي.', 'This patient already has an upcoming appointment. This will be an extra booking.')}</Alert> : null}
      {status === 'pending' && warning === 'phone_used' ? <Alert severity="warning" sx={{ mt: 1 }}>{t('التليفون ده مسجل لمريض تاني.', 'This phone already belongs to another patient.')}</Alert> : null}
      {status === 'pending' && warning === 'check_medicine' ? <Alert severity="warning" sx={{ mt: 1 }}>{t('اسم دواء أو جرعة مكتوبين بشكل مختلف عن كلامك. راجعهم كويس.', 'A drug name or dose is written differently from your words. Please check them.')}</Alert> : null}
      {error ? <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert> : null}
      {status === 'pending' ? (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
          {editing ? (
            <>
              <Button variant="contained" onClick={saveEdit}>{t('راجع التعديل', 'Review changes')}</Button>
              <Button onClick={() => { setDraft(args); setEditing(false); setError(''); }}>{t('رجوع', 'Back')}</Button>
            </>
          ) : (
            <>
              {waUrl ? (
                <Button variant="contained" color="success" component="a" href={waUrl} target="_blank" rel="noopener noreferrer" onClick={() => onChange({ ...proposal, status: 'done' })}>{t('افتح واتساب', 'Open WhatsApp')}</Button>
              ) : (
                <Button variant="contained" color={type === 'cancel_appointment' ? 'error' : 'primary'} onClick={confirm} disabled={busy}>
                  {busy ? <CircularProgress size={18} color="inherit" /> : type === 'cancel_appointment' ? t('أكّد إلغاء الميعاد', 'Confirm cancellation') : t('تأكيد', 'Confirm')}
                </Button>
              )}
              {canEdit ? <Button disabled={busy} onClick={() => { setDraft(args); setEditing(true); }}>{t('تعديل', 'Edit')}</Button> : null}
              <Button color="inherit" disabled={busy} onClick={() => onChange({ ...proposal, status: 'cancelled' })}>{t('تجاهل', 'Dismiss')}</Button>
            </>
          )}
        </Stack>
      ) : null}
      {status === 'done' && proposal.link ? (
        <Box sx={{ mt: 1 }}><Button component={Link} href={`${proposal.link}?lang=${isArabic ? 'ar' : 'en'}`}>{t('افتح السجل', 'Open record')}</Button></Box>
      ) : null}
    </Paper>
  );
}
