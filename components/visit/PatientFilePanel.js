'use client';
import * as React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Alert, Badge, Box, Button, CircularProgress, IconButton, Stack, Tab, Tabs, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ReplayIcon from '@mui/icons-material/Replay';
import AttachmentsGallery from '@/components/clinic/AttachmentsGallery';
import { subscribeAttachments } from '@/lib/clinic/attachments';
import { getAppointmentTypeInfo } from '@/lib/appointmentUtils';

const LabTrendAnalyzer = dynamic(() => import('@/components/ai/LabTrendAnalyzer'), { ssr: false });

const FOLLOWUP = {
  better: { ar: 'اتحسّن', en: 'Better', color: 'success.main' },
  unwell: { ar: 'لسه تعبان', en: 'Still unwell', color: 'error.main' },
  rebooked: { ar: 'حجز إعادة', en: 'Rebooked', color: 'text.secondary' },
  sent: { ar: 'اتبعتله سؤال المتابعة', en: 'Follow-up question sent', color: 'text.secondary' },
};
const PAGE = 6;
const bare = { p: 0, border: 'none', borderRadius: 0 };

/** One lab result from fetchPatientLabHistory. */
export function LabResult({ lab }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary"><bdi>{lab.date}</bdi></Typography>
      {lab.headline ? <Typography fontWeight={700}>{lab.headline}</Typography> : null}
      {lab.tests.map((x, i) => (
        <Stack key={i} direction="row" justifyContent="space-between" gap={2}>
          <Typography variant="body2"><bdi>{x.test || x.name}</bdi></Typography>
          <Typography variant="body2" fontWeight={700} dir="ltr" color={/^(h|l|high|low|critical)/i.test(x.flag || '') ? 'error.main' : 'text.primary'}>
            {[x.value, x.unit].filter(Boolean).join(' ')}
          </Typography>
        </Stack>
      ))}
      {!lab.tests.length && !lab.headline ? <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{lab.rawText}</Typography> : null}
    </Box>
  );
}

function Visit({ visit, isArabic, t }) {
  const follow = FOLLOWUP[visit.appointment?.followUpStatus];
  const note = !visit.diagnosis && visit.appointment?.doctorNote;
  return (
    <Box component="li" sx={{ py: 1.5, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      <Stack direction="row" justifyContent="space-between" gap={1}>
        <Typography variant="body2" color="text.secondary">
          <bdi>{visit.date}</bdi>{visit.appointment ? ` ${getAppointmentTypeInfo(visit.appointment, isArabic).label}` : ''}
        </Typography>
        {follow ? <Typography variant="body2" fontWeight={700} sx={{ color: follow.color }}>{t(follow.ar, follow.en)}</Typography> : null}
      </Stack>
      {visit.diagnosis ? <Typography fontWeight={700} sx={{ whiteSpace: 'pre-wrap' }}>{visit.diagnosis}</Typography> : null}
      {visit.meds.length ? (
        visit.meds.map((m, i) => (
          <Typography key={i} variant="body2"><bdi>{[m.name, m.dose].filter(Boolean).join(' ')}</bdi> {m.frequency}</Typography>
        ))
      ) : null}
      {note ? <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{note}</Typography> : null}
      {!visit.diagnosis && !visit.meds.length && !note ? (
        <Typography variant="body2" color="text.secondary">{t('مفيش تقرير للزيارة دي', 'No report for this visit')}</Typography>
      ) : null}
    </Box>
  );
}

/** The patient's file beside the report, so the doctor never leaves the visit to look something up. */
export default function PatientFilePanel({
  patientId, doctorUid, appointmentId, visits, labs = [], summary, onSummarize, onRepeat, onInsertLab, patientContext, fileHref,
  showLabTrend = true, isArabic = true, onClose,
}) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [tab, setTab] = React.useState('visits');
  const [files, setFiles] = React.useState([]);
  const [shown, setShown] = React.useState(PAGE);
  const [comparing, setComparing] = React.useState(false);

  React.useEffect(() => subscribeAttachments(patientId, setFiles), [patientId]);

  const labFiles = files.filter((f) => f.kind === 'lab');
  const otherFiles = files.filter((f) => f.kind !== 'lab');
  const unseen = (list) => list.filter((f) => !f.seenByDoctor).length;
  const treated = visits.find((v) => v.meds.length);
  const label = (text, list) => (
    <Badge color="error" badgeContent={unseen(list)} sx={{ '& .MuiBadge-badge': { position: 'static', transform: 'none', marginInlineStart: '6px', display: unseen(list) ? 'flex' : 'none' } }}>{text}</Badge>
  );

  return (
    <Box component="section" aria-label={t('ملف المريض', 'Patient file')} dir={isArabic ? 'rtl' : 'ltr'} sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', '& .MuiButton-startIcon': { marginInline: '0 6px' } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2, pt: 1.5 }}>
        <Typography component="h2" fontWeight={800} fontSize={16}>{t('ملف المريض', 'Patient file')}</Typography>
        <IconButton size="small" onClick={onClose} aria-label={t('اقفل ملف المريض', 'Close the patient file')}><CloseIcon fontSize="small" /></IconButton>
      </Stack>
      <Tabs
        value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth"
        sx={{ borderBottom: '1px solid', borderColor: 'divider', minHeight: 42, '& .MuiTab-root': { minHeight: 42, minWidth: 0, px: 0.5, fontSize: 13.5, whiteSpace: 'nowrap', fontWeight: 700, textTransform: 'none' } }}
      >
        <Tab value="visits" label={t('الزيارات', 'Visits')} />
        <Tab value="labs" label={label(t('التحاليل', 'Labs'), labFiles)} />
        <Tab value="scans" label={label(t('أشعة وملفات', 'X-rays & files'), otherFiles)} />
      </Tabs>

      <Box sx={{ p: 2, overflowY: 'auto', flex: 1, minHeight: 0 }}>
        {tab === 'visits' ? (
          <>
            {visits.length ? (
              <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: -1.5 }}>
                {visits.slice(0, shown).map((v) => <Visit key={v.id} visit={v} isArabic={isArabic} t={t} />)}
              </Box>
            ) : <Typography color="text.secondary">{t('مفيش زيارات قبل كده.', 'No previous visits.')}</Typography>}
            {visits.length > shown ? (
              <Button size="small" onClick={() => setShown((n) => n + PAGE)} sx={{ fontWeight: 700 }}>{t('زيارات أقدم', 'Older visits')}</Button>
            ) : null}
            {summary.text ? <Typography sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, mt: 1.5, p: 1.5, bgcolor: 'action.hover', borderRadius: '10px' }}>{summary.text}</Typography> : null}
            {summary.error ? <Alert severity="error" sx={{ mt: 1 }}>{summary.error}</Alert> : null}
            {visits.length ? (
              <Button
                size="small" color="inherit" onClick={onSummarize} disabled={summary.loading} sx={{ mt: 1, fontWeight: 700 }}
                startIcon={summary.loading ? <CircularProgress size={14} /> : <AutoAwesomeIcon fontSize="small" />}
              >
                {summary.text ? t('لخّص تاني', 'Summarize again') : t('لخّص الملف', 'Summarize the file')}
              </Button>
            ) : null}
          </>
        ) : null}

        {tab === 'labs' ? (
          <Stack spacing={2}>
            {labs.map((lab) => (
              <LabResult key={lab.id} lab={lab} />
            ))}
            {labFiles.length || !labs.length ? <AttachmentsGallery patientId={patientId} appointmentId={appointmentId} items={labFiles} title="" isArabic={isArabic} sx={bare} /> : null}
            {showLabTrend ? (comparing ? (
              <LabTrendAnalyzer patientId={patientId} doctorUid={doctorUid} isArabic={isArabic} patientContext={patientContext} onInsertSummary={onInsertLab} />
            ) : (
              <Button variant="outlined" onClick={() => setComparing(true)} sx={{ fontWeight: 700 }}>{t('صوّر تحليل وقارنه بالقديم', 'Scan a lab and compare it')}</Button>
            )) : null}
          </Stack>
        ) : null}

        {tab === 'scans' ? <AttachmentsGallery patientId={patientId} appointmentId={appointmentId} items={otherFiles} title="" isArabic={isArabic} sx={bare} /> : null}
      </Box>

      <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between" flexWrap="wrap" sx={{ px: 2, py: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
        {treated && onRepeat ? (
          <Button size="small" variant="outlined" startIcon={<ReplayIcon fontSize="small" />} onClick={() => onRepeat(treated)} sx={{ fontWeight: 700 }}>
            {treated === visits[0] ? t('كرّر علاج آخر زيارة', 'Repeat the last treatment') : t(`كرّر علاج زيارة ${treated.date}`, `Repeat the treatment of ${treated.date}`)}
          </Button>
        ) : <span />}
        <Button size="small" color="inherit" component={Link} href={fileHref} sx={{ fontWeight: 700 }}>{t('الملف كامل', 'Full file')}</Button>
      </Stack>
    </Box>
  );
}
