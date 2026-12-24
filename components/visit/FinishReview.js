'use client';
import * as React from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { format12h } from '@/lib/clinic/queue';
import { dayLabel } from '@/lib/clinic/booking';

function Row({ ok, title, value, action, children }) {
  return (
    <Box sx={{ py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" gap={1.25} alignItems="flex-start">
        {ok ? <CheckCircleIcon sx={{ color: 'success.main', mt: 0.25 }} fontSize="small" /> : <ErrorOutlineIcon sx={{ color: 'warning.main', mt: 0.25 }} fontSize="small" />}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={800}>{title}</Typography>
          <Typography variant="body2" sx={{ color: ok ? 'text.secondary' : 'warning.dark', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{value}</Typography>
        </Box>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

/** The one look before the visit closes: what was written, what is missing, and what happens next. */
export default function FinishReview({
  open, onClose, onEdit, onFinish, busy, empty, diagnosis, meds, isArabic = true,
  periods, days, onDays, slots, slotsLoading, slot, onSlot, booked, notNeeded, onNotNeeded,
  sendRx, onSendRx, phone, alreadySent,
}) {
  const t = (ar, en) => (isArabic ? ar : en);
  const when = (s) => `${dayLabel(s.date, isArabic)} ${format12h(s.time, isArabic)}`;
  const edit = (target) => <Button size="small" onClick={() => onEdit(target)} disabled={busy} sx={{ fontWeight: 700, minWidth: 0 }}>{t('تعديل', 'Edit')}</Button>;
  const follow = booked ? t(`اتحجزت ${when(booked)}`, `Booked ${when(booked)}`)
    : slot ? t(`هتتحجز ${when(slot)} لما تخلص`, `Will be booked for ${when(slot)} when you finish`)
      : notNeeded ? t('مش محتاج إعادة', 'No follow-up needed')
        : days ? t('اختار الميعاد', 'Pick a time') : t('لسه ما حددتش', 'Not decided yet');

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" dir={isArabic ? 'rtl' : 'ltr'} PaperProps={{ sx: { borderRadius: '16px', m: 2 } }}>
      <DialogTitle sx={{ fontWeight: 800, pb: 0.5 }}>{t('مراجعة قبل ما تخلص', 'Review before you finish')}</DialogTitle>
      <DialogContent>
        {empty ? <Alert severity="warning" sx={{ my: 1, borderRadius: '10px' }}>{t('التقرير فاضي. لو خلصت دلوقتي مش هيتسجل حاجة للزيارة دي.', 'The report is empty. Finishing now records nothing for this visit.')}</Alert> : null}
        <Row ok={!!diagnosis} title={t('التشخيص', 'Diagnosis')} value={diagnosis || t('مش مكتوب', 'Not written')} action={edit('diagnosis')} />
        <Row
          ok={meds.length > 0} title={meds.length ? t(`الأدوية (${meds.length})`, `Medications (${meds.length})`) : t('الأدوية', 'Medications')}
          value={meds.length ? meds.map((m) => [m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' ')).join('\n') : t('مفيش أدوية', 'No medications')}
          action={edit('meds')}
        />
        <Row ok={!!(booked || slot || notNeeded)} title={t('الإعادة', 'Follow-up')} value={follow}>
          {booked ? null : (
            <Box sx={{ mt: 1, paddingInlineStart: '30px' }}>
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {periods.map((p) => (
                  <Chip
                    key={p.days} label={t(p.ar, p.en)} onClick={() => onDays(p.days)} disabled={busy} sx={{ fontWeight: 700 }}
                    color={!notNeeded && days === p.days ? 'primary' : 'default'} variant={!notNeeded && days === p.days ? 'filled' : 'outlined'}
                  />
                ))}
                <Chip label={t('مش محتاج', 'Not needed')} onClick={onNotNeeded} disabled={busy} sx={{ fontWeight: 700 }} color={notNeeded ? 'primary' : 'default'} variant={notNeeded ? 'filled' : 'outlined'} />
              </Stack>
              {slotsLoading ? <CircularProgress size={20} sx={{ mt: 1.5 }} /> : null}
              {!notNeeded && !slotsLoading && slots ? (slots.length ? (
                <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1.5 }}>
                  {slots.map((s) => {
                    const on = slot?.date === s.date && slot?.time === s.time;
                    return <Chip key={`${s.date}_${s.time}`} label={when(s)} onClick={() => onSlot(on ? null : s)} disabled={busy} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} />;
                  })}
                </Stack>
              ) : <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{t('مفيش مواعيد فاضية في الفترة دي. جرّب مدة تانية.', 'No free slots in that window. Try another period.')}</Typography>) : null}
            </Box>
          )}
        </Row>
        {meds.length ? (
          <FormControlLabel
            sx={{ mt: 1, alignItems: 'flex-start' }}
            control={<Checkbox checked={!!phone && sendRx} disabled={!phone || busy} onChange={(e) => onSendRx(e.target.checked)} />}
            label={(
              <Box sx={{ pt: 1 }}>
                <Typography fontWeight={700}>{t('ابعت الروشتة على واتساب', 'Send the prescription on WhatsApp')}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {!phone ? t('المريض مالوش رقم متسجل', 'The patient has no phone number')
                    : alreadySent ? t('اتفتحت في واتساب قبل كده في الكشف ده', 'Already opened in WhatsApp during this visit')
                      : t('بتفتح جاهزة وانت اللي بتدوس إرسال', 'It opens ready, and you press send')}
                </Typography>
              </Box>
            )}
          />
        ) : null}
      </DialogContent>
      <DialogActions disableSpacing sx={{ px: 3, pb: 2.5, gap: 1, flexDirection: { xs: 'column-reverse', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' } }}>
        <Button color="inherit" onClick={onClose} disabled={busy} sx={{ fontWeight: 700 }}>{t('ارجع للتقرير', 'Back to the report')}</Button>
        <Box sx={{ flex: 1, display: { xs: 'none', sm: 'block' } }} />
        <Button color="inherit" onClick={() => onFinish(false)} disabled={busy} sx={{ fontWeight: 700 }}>{t('خلص من غير ما تنادي', 'Finish without calling')}</Button>
        <Button variant="contained" onClick={() => onFinish(true)} disabled={busy} sx={{ fontWeight: 800, minWidth: 170 }}>
          {busy ? <CircularProgress size={22} color="inherit" /> : t('خلص ونادي اللي بعده', 'Finish and call the next')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
