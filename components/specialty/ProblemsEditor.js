'use client';
import * as React from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  MenuItem, Stack, Switch, TextField, Tooltip, Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ReplayIcon from '@mui/icons-material/Replay';
import { isResolved } from '@/lib/patientProblems';

/**
 * Shared editor behind the 3D heart and 3D body: a persistent problem list for the patient.
 * `cfg` describes the model (regions, problem types, severities, label helpers, the viewer component).
 * `store` = { rows, add(problem), resolve(row, note), reopen(row), remove(row), error }.
 * Rows are Firestore documents: { id, region, type, severity, note, status, openedDate, resolvedDate, resolvedNote }.
 */
export default function ProblemsEditor({ cfg, store, values, extraSuggestions = [], readOnly = false, isArabic = true, viewerHeight }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const lang = isArabic ? 'ar' : 'en';
  const { Viewer, regions, typesOf, types, severities, key } = cfg;
  const [selected, setSelected] = React.useState('');
  const [showResolved, setShowResolved] = React.useState(true);
  const firstRegion = Object.keys(regions)[0];
  const [draft, setDraft] = React.useState({ region: cfg.defaultRegion || firstRegion, type: cfg.defaultType, severity: 'moderate', note: '' });
  const [resolving, setResolving] = React.useState(null); // row being marked treated
  const [resolveNote, setResolveNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');

  const active = store.rows.filter((r) => !isResolved(r));
  const resolved = store.rows.filter(isResolved);
  const model = (r) => ({ ...r, [key]: r.region });           // row → shape the viewer/label helpers expect
  const viewProblems = [...active.map(model), ...(showResolved ? resolved.map((r) => ({ ...model(r), severity: 'resolved', resolved: true })) : [])];
  const allowed = typesOf(draft.region);

  const run = async (fn) => {
    setBusy(true); setErr('');
    try { await fn(); } catch { setErr(t('تعذر الحفظ. تأكد من الاتصال وصلاحيات القاعدة.', 'Could not save. Check your connection and database rules.')); } finally { setBusy(false); }
  };

  const pick = (region) => {
    setSelected(region);
    if (!region) return;
    const ok = typesOf(region);
    setDraft((d) => ({ ...d, region, type: ok.includes(d.type) ? d.type : ok[0] }));
  };

  const suggestions = [...cfg.suggest(values || {}, active.map(model)), ...extraSuggestions]
    .map((s) => ({ region: s[key] ?? s.region, type: s.type, severity: s.severity, note: s.note || '' }))
    .filter((s) => !active.some((p) => p.region === s.region && p.type === s.type));

  const when = (r) => (r.openedDate ? `${t('منذ', 'since')} ${r.openedDate}` : '');

  return (
    <Box>
      <Viewer problems={viewProblems} selected={selected} onSelect={pick} isArabic={isArabic} height={viewerHeight} />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{cfg.disclaimer(isArabic)}</Typography>

      {!readOnly && (
        <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mt: 1.25 }}>
          <TextField select size="small" label={t('المنطقة', 'Region')} value={draft.region} onChange={(e) => pick(e.target.value)} sx={{ minWidth: 180 }}>
            {Object.entries(regions).map(([k, r]) => <MenuItem key={k} value={k}>{r[lang]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label={t('المشكلة', 'Problem')} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })} sx={{ minWidth: 150 }}>
            {allowed.map((k) => <MenuItem key={k} value={k}>{types[k][lang]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label={t('الشدة', 'Severity')} value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value })} sx={{ minWidth: 110 }}>
            {Object.entries(severities).map(([k, s]) => <MenuItem key={k} value={k}>{s[lang]}</MenuItem>)}
          </TextField>
          <TextField size="small" label={t('ملاحظة', 'Note')} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} sx={{ flex: 1, minWidth: 140 }} />
          <Button variant="contained" size="small" disabled={busy || !draft.type} sx={{ fontWeight: 800 }}
            onClick={() => run(async () => { await store.add({ ...draft, note: draft.note.trim() }); setDraft((d) => ({ ...d, note: '' })); })}>
            {t('إضافة للملف', 'Add to record')}
          </Button>
        </Stack>
      )}
      {(err || store.error) && <Alert severity="warning" sx={{ mt: 1, py: 0 }}>{err || t('تعذر تحميل قائمة المشاكل.', 'Could not load the problem list.')}</Alert>}

      {!readOnly && suggestions.length > 0 && (
        <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
          <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>{t('مقترح:', 'Suggested:')}</Typography>
          {suggestions.map((s) => (
            <Chip key={`${s.region}-${s.type}`} size="small" clickable variant="outlined" color="secondary" disabled={busy}
              label={`+ ${cfg.label({ ...s, [key]: s.region }, isArabic)}`} onClick={() => run(() => store.add(s))} sx={{ fontWeight: 700 }} />
          ))}
        </Stack>
      )}

      <Typography fontWeight={800} variant="body2" sx={{ mt: 2, mb: 0.75 }}>
        {t(`مشاكل نشطة (${active.length})`, `Active problems (${active.length})`)}
      </Typography>
      {active.length === 0 && <Typography variant="body2" color="text.secondary">{t('لا توجد مشاكل نشطة مسجلة.', 'No active problems recorded.')}</Typography>}
      <Stack spacing={0.75}>
        {active.map((r) => (
          <Stack key={r.id} direction="row" alignItems="center" gap={1} sx={{ p: 0.75, borderRadius: 2.5, border: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: severities[r.severity]?.color || '#dc2626', flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => setSelected(r.region)}>
              <Typography variant="body2" fontWeight={700}>{cfg.label(model(r), isArabic)}</Typography>
              <Typography variant="caption" color="text.secondary">{when(r)}</Typography>
            </Box>
            {!readOnly && (
              <>
                <Tooltip title={t('تم العلاج', 'Mark as treated')}>
                  <span><IconButton size="small" color="success" disabled={busy} onClick={() => { setResolving(r); setResolveNote(''); }}><CheckCircleOutlineIcon fontSize="small" /></IconButton></span>
                </Tooltip>
                <Tooltip title={t('حذف (إدخال خاطئ)', 'Delete (entered by mistake)')}>
                  <span><IconButton size="small" color="error" disabled={busy} onClick={() => { if (window.confirm(t('حذف هذه المشكلة نهائياً؟', 'Delete this problem permanently?'))) run(() => store.remove(r)); }}><DeleteOutlineIcon fontSize="small" /></IconButton></span>
                </Tooltip>
              </>
            )}
          </Stack>
        ))}
      </Stack>

      {resolved.length > 0 && (
        <>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2 }}>
            <Typography fontWeight={800} variant="body2">{t(`مشاكل تم علاجها (${resolved.length})`, `Treated problems (${resolved.length})`)}</Typography>
            <FormControlLabel sx={{ m: 0 }} control={<Switch size="small" checked={showResolved} onChange={(_, v) => setShowResolved(v)} />}
              label={<Typography variant="caption">{t('عرضها على المجسم', 'Show on model')}</Typography>} />
          </Stack>
          <Stack spacing={0.75} sx={{ mt: 0.75 }}>
            {resolved.map((r) => (
              <Stack key={r.id} direction="row" alignItems="center" gap={1} sx={{ p: 0.75, borderRadius: 2.5, border: '1px solid', borderColor: 'divider', bgcolor: '#f0fdf4' }}>
                <CheckCircleOutlineIcon fontSize="small" sx={{ color: '#16a34a' }} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={700} sx={{ textDecoration: 'line-through', textDecorationColor: '#16a34a' }}>{cfg.label(model(r), isArabic)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[r.openedDate, r.resolvedDate].filter(Boolean).join(' → ')}{r.resolvedNote ? ` — ${r.resolvedNote}` : ''}
                  </Typography>
                </Box>
                {!readOnly && (
                  <Tooltip title={t('إعادة فتح المشكلة', 'Reopen')}>
                    <span><IconButton size="small" disabled={busy} onClick={() => run(() => store.reopen(r))}><ReplayIcon fontSize="small" /></IconButton></span>
                  </Tooltip>
                )}
              </Stack>
            ))}
          </Stack>
        </>
      )}

      <Dialog open={Boolean(resolving)} onClose={() => setResolving(null)} fullWidth maxWidth="xs" dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle>{t('تسجيل أن المشكلة اتعالجت', 'Mark problem as treated')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>{resolving ? cfg.label(model(resolving), isArabic) : ''}</Typography>
          <TextField autoFocus fullWidth size="small" label={t('ملاحظة العلاج (اختياري)', 'Treatment note (optional)')} value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResolving(null)}>{t('إلغاء', 'Cancel')}</Button>
          <Button variant="contained" color="success" disabled={busy} onClick={() => { const r = resolving; setResolving(null); run(() => store.resolve(r, resolveNote.trim())); }}>
            {t('تأكيد: تم العلاج', 'Confirm: treated')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
