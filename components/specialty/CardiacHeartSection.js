'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { auth } from '@/lib/firebase';
import { HEART_REGIONS, PROBLEM_TYPES, SEVERITY, TYPES_BY_GROUP, problemLabel, suggestHeartProblems } from '@/lib/heart';

const Heart3DViewer = dynamic(() => import('@/components/specialty/Heart3DViewer'), { ssr: false });

// Shrink a photo/screenshot before upload: OCR does not need more than ~1600px.
function downscale(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

/**
 * Cardiology extras: ECG/Echo image reading with Shafy AI + the interactive 3D heart where the
 * doctor (or the AI suggestions) place problems. `problems` live in the exam values as `heartProblems`.
 */
export default function CardiacHeartSection({ values, problems, setProblems, applyFields, isArabic = true, onInsert }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const lang = isArabic ? 'ar' : 'en';
  const [selected, setSelected] = React.useState('');
  const [draft, setDraft] = React.useState({ region: 'lv', type: 'dysfunction', severity: 'moderate', note: '' });
  const [studies, setStudies] = React.useState({}); // kind -> { preview, busy, error, result }
  const [aiSuggestions, setAiSuggestions] = React.useState([]);

  const group = HEART_REGIONS[draft.region]?.group || 'chamber';
  const allowed = TYPES_BY_GROUP[group];
  const suggestions = [...suggestHeartProblems(values, problems), ...aiSuggestions]
    .filter((s) => !problems.some((p) => p.region === s.region && p.type === s.type));

  const pickRegion = (region) => {
    setSelected(region);
    if (!region) return;
    const g = HEART_REGIONS[region].group;
    setDraft((d) => ({ ...d, region, type: TYPES_BY_GROUP[g].includes(d.type) ? d.type : TYPES_BY_GROUP[g][0] }));
  };
  const addProblem = (p) => setProblems([...problems, p]);

  const analyze = async (kind, file) => {
    if (!file) return;
    setStudies((s) => ({ ...s, [kind]: { busy: true } }));
    try {
      const image = await downscale(file);
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/cardiac-report-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ kind, image, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const msg = data.error === 'no_text' ? t('مفيش نص واضح في الصورة — جرّب صورة أوضح.', 'No clear text found — try a sharper image.') : t('تعذر تحليل الصورة. حاول مرة أخرى.', 'Could not analyze the image. Try again.');
        setStudies((s) => ({ ...s, [kind]: { preview: image, error: msg } }));
        return;
      }
      const filled = Object.fromEntries(Object.entries(data.fields).filter(([, v]) => v !== null && v !== ''));
      applyFields(Object.fromEntries(Object.entries(filled).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v])));
      setAiSuggestions((prev) => [...prev, ...(data.problems || [])]);
      setStudies((s) => ({ ...s, [kind]: { preview: image, result: { ...data, filledKeys: Object.keys(filled) } } }));
    } catch {
      setStudies((s) => ({ ...s, [kind]: { error: t('تعذر قراءة الصورة.', 'Could not read the image.') } }));
    }
  };

  const StudyBox = ({ kind, title }) => {
    const st = studies[kind] || {};
    return (
      <Box sx={{ p: 1.5, borderRadius: 3, border: '1px dashed', borderColor: 'divider', flex: 1, minWidth: 220 }}>
        <Typography fontWeight={800} variant="body2" sx={{ mb: 1 }}>{title}</Typography>
        <Button component="label" size="small" variant="outlined" disabled={st.busy} sx={{ fontWeight: 800 }}>
          {st.busy ? <CircularProgress size={16} /> : t('رفع صورة وتحليل بالذكاء الاصطناعي', 'Upload image & analyze with AI')}
          <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { analyze(kind, e.target.files?.[0]); e.target.value = ''; }} />
        </Button>
        {st.preview && <Box component="img" src={st.preview} alt="" sx={{ display: 'block', mt: 1, maxWidth: '100%', maxHeight: 140, borderRadius: 2, border: '1px solid', borderColor: 'divider' }} />}
        {st.error && <Alert severity="warning" sx={{ mt: 1, py: 0 }}>{st.error}</Alert>}
        {st.result && (
          <Stack spacing={0.75} sx={{ mt: 1 }}>
            <Alert severity="success" sx={{ py: 0 }}>
              {st.result.filledKeys.length
                ? t(`تم ملء ${st.result.filledKeys.length} خانة في الأعلى — راجعها`, `Filled ${st.result.filledKeys.length} fields above — please review`)
                : t('لم أجد قيم قابلة للملء', 'No fillable values found')}
            </Alert>
            {st.result.summary && (
              <>
                <Typography variant="body2" sx={{ bgcolor: '#fff1f2', borderRadius: 2, p: 1 }}>{st.result.summary}</Typography>
                <Button size="small" onClick={() => onInsert?.('findings', `${kind === 'echo' ? 'Echo' : 'ECG'} — ${st.result.summary}`)} sx={{ alignSelf: 'flex-start', fontWeight: 800 }}>
                  {t('إدراج الملخص بالتقرير', 'Insert summary into report')}
                </Button>
              </>
            )}
          </Stack>
        )}
      </Box>
    );
  };

  return (
    <Stack spacing={2}>
      <Box>
        <Typography fontWeight={800} variant="body2" sx={{ mb: 1 }}>{t('صور رسم القلب والإيكو (قراءة بالذكاء الاصطناعي)', 'ECG & echo images (AI reading)')}</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={1.5}>
          <StudyBox kind="ecg" title={t('رسم القلب ECG', 'ECG')} />
          <StudyBox kind="echo" title={t('الإيكو (التقرير)', 'Echo report')} />
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          {t('الذكاء الاصطناعي بيقرأ الأرقام والنصوص المطبوعة على الصورة فقط، ولا يفسّر شكل الموجات. راجع كل شيء قبل الاعتماد. الصورة لا تُحفظ.',
            'AI reads the printed numbers and text only; it does not interpret waveforms. Review everything before relying on it. The image is not stored.')}
        </Typography>
      </Box>

      <Box>
        <Typography fontWeight={800} variant="body2" sx={{ mb: 1 }}>{t('مجسم القلب والمشاكل', '3D heart & problems')}</Typography>
        <Heart3DViewer problems={problems} selected={selected} onSelect={pickRegion} isArabic={isArabic} />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {t('نموذج تشريحي توضيحي لشخص بالغ (BodyParts3D, CC BY 4.0) — للتوضيح والتوثيق فقط، وليس للتشخيص أو القياس. الحاجز بين البطينين شكل تقريبي.',
            'Illustrative adult anatomical model (BodyParts3D, CC BY 4.0) — for explanation and documentation only, not for diagnosis or measurement. The septum is approximate.')}
        </Typography>
        <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.25 }}>
          <TextField select size="small" label={t('المنطقة', 'Region')} value={draft.region} onChange={(e) => pickRegion(e.target.value)} sx={{ minWidth: 190 }}>
            {Object.entries(HEART_REGIONS).map(([k, r]) => <MenuItem key={k} value={k}>{r[lang]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label={t('المشكلة', 'Problem')} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} sx={{ minWidth: 150 }}>
            {allowed.map((k) => <MenuItem key={k} value={k}>{PROBLEM_TYPES[k][lang]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label={t('الشدة', 'Severity')} value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value })} sx={{ minWidth: 110 }}>
            {Object.entries(SEVERITY).map(([k, s]) => <MenuItem key={k} value={k}>{s[lang]}</MenuItem>)}
          </TextField>
          <TextField size="small" label={t('ملاحظة', 'Note')} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} sx={{ flex: 1, minWidth: 140 }} />
          <Button variant="contained" size="small" onClick={() => { addProblem({ ...draft, note: draft.note.trim() }); setDraft((d) => ({ ...d, note: '' })); }} sx={{ fontWeight: 800 }}>
            {t('إضافة على المجسم', 'Add to model')}
          </Button>
        </Stack>

        {suggestions.length > 0 && (
          <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
            <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>{t('مقترح:', 'Suggested:')}</Typography>
            {suggestions.map((s) => (
              <Chip key={`${s.region}-${s.type}`} size="small" clickable variant="outlined" color="secondary" label={`+ ${problemLabel(s, isArabic)}`} onClick={() => addProblem(s)} sx={{ fontWeight: 700 }} />
            ))}
          </Stack>
        )}
        {problems.length > 0 && (
          <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
            {problems.map((p, i) => (
              <Chip key={`${p.region}-${p.type}-${i}`} size="small" label={problemLabel(p, isArabic)}
                onClick={() => setSelected(p.region)} onDelete={() => setProblems(problems.filter((_, j) => j !== i))}
                sx={{ fontWeight: 700, color: '#fff', bgcolor: SEVERITY[p.severity]?.color || '#dc2626', '& .MuiChip-deleteIcon': { color: 'rgba(255,255,255,.8)' } }} />
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
