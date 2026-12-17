'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { Box, Button, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { ORGANS, ORGAN_PROBLEMS, ORGAN_SEVERITY, PROBLEMS_BY_ORGAN, organLabel, suggestOrganProblems } from '@/lib/organs';

const Organs3DViewer = dynamic(() => import('@/components/specialty/Organs3DViewer'), { ssr: false });

/** Internal-medicine extra: place organ problems on the 3D body. Stored in the exam values as `organProblems`. */
export default function InternalOrgansSection({ values, problems, setProblems, isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const lang = isArabic ? 'ar' : 'en';
  const [selected, setSelected] = React.useState('');
  const [draft, setDraft] = React.useState({ organ: 'liver', type: 'enlargement', severity: 'mild', note: '' });
  const allowed = PROBLEMS_BY_ORGAN[draft.organ];
  const suggestions = suggestOrganProblems(values, problems);

  const pick = (organ) => {
    setSelected(organ);
    if (!organ) return;
    setDraft((d) => ({ ...d, organ, type: PROBLEMS_BY_ORGAN[organ].includes(d.type) ? d.type : PROBLEMS_BY_ORGAN[organ][0] }));
  };

  return (
    <Box>
      <Typography fontWeight={800} variant="body2" sx={{ mb: 1 }}>{t('مجسم الجسم والمشاكل', '3D body & problems')}</Typography>
      <Organs3DViewer problems={problems} selected={selected} onSelect={pick} isArabic={isArabic} />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
        {t('نموذج تشريحي توضيحي لشخص بالغ (BodyParts3D, CC BY 4.0) — للتوضيح والتوثيق فقط، وليس للتشخيص أو القياس. الطحال والغدة الدرقية أشكال تقريبية.',
          'Illustrative adult anatomical model (BodyParts3D, CC BY 4.0) — for explanation and documentation only, not for diagnosis or measurement. Spleen and thyroid are approximate shapes.')}
      </Typography>
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.25 }}>
        <TextField select size="small" label={t('العضو', 'Organ')} value={draft.organ} onChange={(e) => pick(e.target.value)} sx={{ minWidth: 170 }}>
          {Object.entries(ORGANS).map(([k, o]) => <MenuItem key={k} value={k}>{o[lang]}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={t('المشكلة', 'Problem')} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} sx={{ minWidth: 150 }}>
          {allowed.map((k) => <MenuItem key={k} value={k}>{ORGAN_PROBLEMS[k][lang]}</MenuItem>)}
        </TextField>
        <TextField select size="small" label={t('الشدة', 'Severity')} value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value })} sx={{ minWidth: 110 }}>
          {Object.entries(ORGAN_SEVERITY).map(([k, s]) => <MenuItem key={k} value={k}>{s[lang]}</MenuItem>)}
        </TextField>
        <TextField size="small" label={t('ملاحظة', 'Note')} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} sx={{ flex: 1, minWidth: 140 }} />
        <Button variant="contained" size="small" onClick={() => { setProblems([...problems, { ...draft, note: draft.note.trim() }]); setDraft((d) => ({ ...d, note: '' })); }} sx={{ fontWeight: 800 }}>
          {t('إضافة على المجسم', 'Add to model')}
        </Button>
      </Stack>

      {suggestions.length > 0 && (
        <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
          <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>{t('مقترح:', 'Suggested:')}</Typography>
          {suggestions.map((s) => (
            <Chip key={`${s.organ}-${s.type}`} size="small" clickable variant="outlined" color="secondary" label={`+ ${organLabel(s, isArabic)}`} onClick={() => setProblems([...problems, s])} sx={{ fontWeight: 700 }} />
          ))}
        </Stack>
      )}
      {problems.length > 0 && (
        <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
          {problems.map((p, i) => (
            <Chip key={`${p.organ}-${p.type}-${i}`} size="small" label={organLabel(p, isArabic)}
              onClick={() => setSelected(p.organ)} onDelete={() => setProblems(problems.filter((_, j) => j !== i))}
              sx={{ fontWeight: 700, color: '#fff', bgcolor: ORGAN_SEVERITY[p.severity]?.color || '#dc2626', '& .MuiChip-deleteIcon': { color: 'rgba(255,255,255,.8)' } }} />
          ))}
        </Stack>
      )}
    </Box>
  );
}
