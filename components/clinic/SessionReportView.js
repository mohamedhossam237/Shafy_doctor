'use client';
import * as React from 'react';
import { Alert, Box, Chip, Collapse, Button, Stack, Typography } from '@mui/material';

export const SPEAKER_INFO = {
  doctor: { ar: 'دكتور', en: 'Doctor', color: '#1d4ed8', bg: '#dbeafe' },
  patient: { ar: 'مريض', en: 'Patient', color: '#047857', bg: '#d1fae5' },
  companion: { ar: 'مرافق', en: 'Companion', color: '#7c3aed', bg: '#ede9fe' },
  unclear: { ar: 'مش محدد', en: 'Unclear', color: '#b45309', bg: '#fef3c7' },
};

const SECTIONS = [
  ['symptoms', 'الأعراض', 'Symptoms'],
  ['history', 'التاريخ المرضي والعادات', 'History and habits'],
  ['medications', 'أدوية بياخدها', 'Current medications'],
  ['allergies', 'الحساسية', 'Allergies'],
];

function Item({ item, t }) {
  return (
    <Box component="li" sx={{ mb: 1 }}>
      <Typography fontWeight={800} component="span">{item.text}</Typography>
      {item.onset ? <Typography component="span" color="text.secondary"> · {item.onset}</Typography> : null}
      {(item.quotes || []).map((q) => (
        <Typography key={q.line} variant="body2" sx={{ color: '#475569' }}>
          {q.speaker === 'companion' ? `${t('المرافق', 'Companion')}: ` : ''}
          {q.question ? `(${q.question}) ` : ''}«{q.text}»
        </Typography>
      ))}
    </Box>
  );
}

/** The patient's own words, organised. Every item shows the sentence it came from. */
export default function SessionReportView({ report, phrases, isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [open, setOpen] = React.useState(false);
  if (!report) return null;
  const heading = (text) => <Typography fontWeight={900} sx={{ mt: 1.5, mb: 0.5 }}>{text}</Typography>;
  const flags = report.redFlags || [];
  const questions = report.missingQuestions || [];
  const unused = report.unusedLines || [];
  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ textAlign: 'start' }}>
      {report.chiefComplaint ? (
        <>
          {heading(t('الشكوى بكلام المريض', "Complaint in the patient's words"))}
          <Box component="ul" sx={{ m: 0, ps: 0, paddingInlineStart: '20px' }}><Item item={report.chiefComplaint} t={t} /></Box>
        </>
      ) : null}
      {SECTIONS.map(([key, ar, en]) => (
        <React.Fragment key={key}>
          {heading(t(ar, en))}
          {report[key]?.length ? (
            <Box component="ul" sx={{ m: 0, paddingInlineStart: '20px' }}>{report[key].map((x, i) => <Item key={i} item={x} t={t} />)}</Box>
          ) : <Typography variant="body2" color="text.secondary">{t('ما اتذكرش في الجلسة', 'Not mentioned in the session')}</Typography>}
        </React.Fragment>
      ))}
      <Alert severity={flags.length ? 'warning' : 'info'} icon={false} sx={{ mt: 2, borderRadius: 2.5 }}>
        <Typography fontWeight={900}>{t('علامات محتاجة انتباه (اقتراح من شافي)', 'Points that may need attention (suggested by Shafy)')}</Typography>
        {flags.length
          ? <Box component="ul" sx={{ m: 0, paddingInlineStart: '20px' }}>{flags.map((x, i) => <Item key={i} item={x} t={t} />)}</Box>
          : <Typography variant="body2">{t('شافي مالقطش حاجة، وده مش معناه إنها مش موجودة. راجع الكلام بنفسك.', 'Shafy did not pick any up. That does not mean there are none; please review the transcript.')}</Typography>}
      </Alert>
      {unused.length ? (
        <>
          {heading(t('كلام للمريض ما دخلش في الأقسام فوق', 'Patient lines not used above'))}
          <Box component="ul" sx={{ m: 0, paddingInlineStart: '20px' }}>{unused.map((q) => <li key={q.line}><Typography variant="body2">«{q.text}»</Typography></li>)}</Box>
        </>
      ) : null}
      {questions.length ? (
        <>
          {heading(t('أسئلة ممكن تكون ناقصة (اقتراح من شافي)', 'Questions that may be missing (suggested by Shafy)'))}
          <Box component="ul" sx={{ m: 0, paddingInlineStart: '20px' }}>{questions.map((q) => <li key={q}><Typography variant="body2">{q}</Typography></li>)}</Box>
        </>
      ) : null}
      {phrases?.length ? (
        <>
          <Button size="small" onClick={() => setOpen((v) => !v)} aria-expanded={open} sx={{ mt: 1.5, fontWeight: 800 }}>
            {open ? t('إخفاء نص الجلسة', 'Hide the transcript') : t('عرض نص الجلسة كامل', 'Show the full transcript')}
          </Button>
          <Collapse in={open} unmountOnExit>
            <Stack spacing={0.75} sx={{ mt: 1 }}>
              {phrases.map((p, i) => {
                const info = SPEAKER_INFO[p.speaker] || SPEAKER_INFO.unclear;
                return (
                  <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
                    <Chip size="small" label={t(info.ar, info.en)} sx={{ bgcolor: info.bg, color: info.color, fontWeight: 800, minWidth: 72 }} />
                    <Typography variant="body2" sx={{ pt: 0.25 }}>{p.text}</Typography>
                  </Stack>
                );
              })}
            </Stack>
          </Collapse>
        </>
      ) : null}
    </Box>
  );
}

/** A saved session inside a report page. */
export function SavedSession({ record, isArabic = true }) {
  if (!record?.report) return null;
  const minutes = Math.max(1, Math.round((record.durationSec || 0) / 60));
  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ p: 2, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
      <Typography variant="subtitle1" fontWeight={900}>{isArabic ? 'تقرير كلام المريض من الجلسة' : 'What the patient said in the session'}</Typography>
      <Typography variant="caption" color="text.secondary">
        {isArabic ? `مدة الجلسة حوالي ${minutes} دقيقة · بموافقة المريض` : `About ${minutes} min · recorded with the patient's consent`}
      </Typography>
      <SessionReportView report={record.report} phrases={record.phrases} isArabic={isArabic} />
    </Box>
  );
}
