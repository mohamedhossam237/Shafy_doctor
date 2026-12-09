'use client';
import * as React from 'react';
import {
  Box, Stack, Typography, Paper, Button, TextField, Chip, CircularProgress, Alert,
} from '@mui/material';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import { extractLabFromFileWeb, analyzeLabTrendWeb } from '@/lib/proactiveAI';
import { fetchPatientLabHistory, saveLabSnapshot, getTodayStr } from '@/lib/labTrends';

const DIR_META = {
  improved: { ar: 'تحسّن', en: 'Improved', color: '#15803d', bg: '#dcfce7', Icon: TrendingDownRoundedIcon },
  worsened: { ar: 'ارتفع / تراجع', en: 'Worsened', color: '#b91c1c', bg: '#fee2e2', Icon: TrendingUpRoundedIcon },
  stable: { ar: 'مستقر', en: 'Stable', color: '#475569', bg: '#f1f5f9', Icon: RemoveRoundedIcon },
  new: { ar: 'جديد', en: 'New', color: '#0369a1', bg: '#e0f2fe', Icon: AutoAwesomeRoundedIcon },
};

/**
 * Web AI Lab Trend Analyzer:
 * - Capture lab sheet via camera or upload image/PDF -> OCR via /api/intake-medical-file
 * - Or paste/type lab values manually
 * - Compares against previous saved snapshots (patients/{id}/labRecords) & reports
 * - Outputs a 1-sentence Arabic/English trend headline + per-test comparison cards + save to timeline
 */
export default function LabTrendAnalyzer({
  patientId,
  doctorUid,
  patientContext = '',
  isArabic = true,
  onInsertSummary,
  onSaved,
}) {
  const t = (en, ar) => (isArabic ? ar : en);
  const [labText, setLabText] = React.useState('');
  const [previewUrl, setPreviewUrl] = React.useState('');
  const [scanning, setScanning] = React.useState(false);
  const [analyzing, setAnalyzing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [savedOnce, setSavedOnce] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [history, setHistory] = React.useState([]);
  const [trend, setTrend] = React.useState(null);

  const loadHistory = React.useCallback(async () => {
    if (!patientId) return;
    const rows = await fetchPatientLabHistory({ patientId, doctorUid });
    setHistory(rows);
  }, [patientId, doctorUid]);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  React.useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const runAnalysis = async (textOverride, sourceTag = 'web_manual') => {
    const input = String(textOverride ?? labText).trim();
    if (!input) {
      setErr(t('Scan a lab image or enter lab values first (e.g. HbA1c 7.4%, Creatinine 1.5).', 'صوّر ورقة التحليل أو اكتب القيم أولاً (مثل: HbA1c 7.4%, Creatinine 1.5).'));
      return;
    }
    setErr('');
    setAnalyzing(true);
    setSavedOnce(false);
    const res = await analyzeLabTrendWeb({
      currentLabText: input,
      currentDate: getTodayStr(),
      historicalLabs: history,
      patientContext,
      language: isArabic ? 'ar' : 'en',
    });
    setAnalyzing(false);
    if (res.success && res.data) {
      setTrend({ ...res.data, _source: sourceTag });
    } else {
      setErr(res.error || t('Failed to analyze lab trend.', 'تعذر تحليل ومقارنة النتائج.'));
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErr('');
    setTrend(null);
    setSavedOnce(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file.type?.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl('');
    }

    setScanning(true);
    const ocr = await extractLabFromFileWeb({ file, patientId: patientId || 'temp' });
    setScanning(false);

    if (!ocr.success) {
      setErr(ocr.error || t('Could not read lab values from file.', 'تعذر قراءة أرقام التحليل من الصورة.'));
      return;
    }
    setLabText(ocr.text);
    await runAnalysis(ocr.text, 'web_ocr');
  };

  const handleSave = async () => {
    if (!patientId || !trend) return;
    setSaving(true);
    setErr('');
    try {
      await saveLabSnapshot({
        patientId,
        doctorUid,
        dateStr: getTodayStr(),
        rawText: labText,
        parsedTests: trend.parsedCurrent || [],
        headline: trend.headline || '',
        source: trend._source || 'web',
      });
      setSavedOnce(true);
      await loadHistory();
      onSaved?.();
    } catch (e) {
      setErr(e?.message || t('Failed to save lab snapshot.', 'تعذر حفظ التحليل في السجل.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Paper
      elevation={0}
      className="glass-panel"
      sx={{
        p: { xs: 2.25, sm: 3 },
        borderTop: '4px solid #0284c7',
        background: 'linear-gradient(180deg, #f0f9ff 0%, #ffffff 120px)',
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1.25} sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="center" spacing={1.25}>
          <Box
            sx={{
              width: 42,
              height: 42,
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 6px 16px -4px rgba(2, 132, 199, 0.38)',
            }}
          >
            <ScienceRoundedIcon />
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={900} sx={{ lineHeight: 1.2, color: '#0c4a6e' }}>
              {t('AI Lab Trend & Paper Scanner', 'مقارنة التحاليل عبر الزمن (AI Lab Trend)')}
            </Typography>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              {t(
                'Scan or upload a lab report — Shafy AI extracts values and compares them against past labs in one sentence.',
                'صوّر أو ارفع ورقة التحليل — شافي AI يقرأ القيم ويقارنها بالتحاليل القديمة في جملة واحدة.'
              )}
            </Typography>
          </Box>
        </Stack>

        <Chip
          size="small"
          icon={<HistoryRoundedIcon sx={{ fontSize: 15 }} />}
          label={
            history.length > 0
              ? t(`${history.length} past lab(s) available`, `${history.length} تحليل سابق للمقارنة`)
              : t('First lab record', 'أول تحليل مسجّل')
          }
          sx={{ fontWeight: 800, bgcolor: '#e0f2fe', color: '#0369a1' }}
        />
      </Stack>

      {/* Upload / Camera buttons */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mb: 1.5 }}>
        <Button
          component="label"
          variant="contained"
          disabled={scanning || analyzing}
          startIcon={<PhotoCameraRoundedIcon />}
          sx={{
            flex: 1,
            borderRadius: '12px',
            fontWeight: 800,
            textTransform: 'none',
            bgcolor: '#0284c7',
            '&:hover': { bgcolor: '#0369a1' },
          }}
        >
          {t('Scan with Camera', 'تصوير ورقة التحليل بالكاميرا')}
          <input type="file" hidden accept="image/*" capture="environment" onChange={handleFileChange} />
        </Button>

        <Button
          component="label"
          variant="outlined"
          disabled={scanning || analyzing}
          startIcon={<UploadFileRoundedIcon />}
          sx={{
            flex: 1,
            borderRadius: '12px',
            fontWeight: 800,
            textTransform: 'none',
            borderColor: '#7dd3fc',
            color: '#0369a1',
            bgcolor: '#fff',
          }}
        >
          {t('Upload Lab Image / PDF', 'رفع صورة أو PDF للتحليل')}
          <input type="file" hidden accept="image/*,.pdf" onChange={handleFileChange} />
        </Button>
      </Stack>

      {(previewUrl || scanning) && (
        <Stack
          direction="row"
          spacing={1.5}
          alignItems="center"
          sx={{ p: 1.25, mb: 1.5, borderRadius: 2, bgcolor: '#fff', border: '1px solid #bae6fd' }}
        >
          {previewUrl && (
            <Box
              component="img"
              src={previewUrl}
              alt="Lab preview"
              sx={{ width: 52, height: 52, borderRadius: 1.5, objectFit: 'cover', flexShrink: 0 }}
            />
          )}
          <Stack direction="row" spacing={1} alignItems="center">
            {scanning && <CircularProgress size={18} />}
            <Typography variant="body2" fontWeight={700} color="#0369a1">
              {scanning
                ? t('Reading lab values from file and comparing with history...', 'جارٍ استخراج أرقام التحليل من الصورة ومقارنتها بالسجل...')
                : t('Lab image scanned ✓', 'تمت قراءة صورة التحليل ✓')}
            </Typography>
          </Stack>
        </Stack>
      )}

      <TextField
        fullWidth
        multiline
        minRows={2}
        maxRows={5}
        value={labText}
        onChange={(e) => setLabText(e.target.value)}
        placeholder={t('Example: HbA1c 7.4%, Creatinine 1.5 mg/dL, LDL 110', 'مثال: HbA1c 7.4%, Creatinine 1.5 mg/dL, LDL 110')}
        sx={{ bgcolor: '#fff', borderRadius: 2, mb: 1.5 }}
      />

      <Button
        fullWidth
        variant="contained"
        onClick={() => runAnalysis()}
        disabled={analyzing || scanning}
        startIcon={analyzing ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeRoundedIcon />}
        sx={{
          borderRadius: '12px',
          py: 1.15,
          fontWeight: 900,
          textTransform: 'none',
          background: 'linear-gradient(135deg, #0369a1 0%, #2563eb 100%)',
        }}
      >
        {analyzing
          ? t('Comparing with previous labs...', 'جارٍ التحليل والمقارنة بالقديم...')
          : t('Analyze & Compare Lab Trend (AI)', 'تحليل ومقارنة بالتحاليل القديمة (AI Lab Trend)')}
      </Button>

      {err && <Alert severity="error" sx={{ mt: 1.5, borderRadius: 2 }}>{err}</Alert>}

      {trend && (
        <Stack spacing={1.5} sx={{ mt: 2 }}>
          {trend.headline && (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2.5,
                bgcolor: '#fff',
                borderWidth: 2,
                borderColor: '#38bdf8',
              }}
            >
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.5 }}>
                <AutoAwesomeRoundedIcon sx={{ fontSize: 18, color: '#0284c7' }} />
                <Typography variant="caption" fontWeight={900} color="#0369a1">
                  {t('AI Trend Summary', 'ملخص التغيّر (AI Lab Trend)')}
                </Typography>
              </Stack>
              <Typography variant="subtitle1" fontWeight={900} color="#0f172a" sx={{ lineHeight: 1.6 }}>
                {trend.headline}
              </Typography>
            </Paper>
          )}

          {Array.isArray(trend.comparisons) && trend.comparisons.length > 0 && (
            <Stack spacing={1}>
              {trend.comparisons.map((c, idx) => {
                const meta = DIR_META[c.direction] || DIR_META.new;
                const DirIcon = meta.Icon;
                return (
                  <Paper
                    key={`${c.test}_${idx}`}
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 2, bgcolor: '#fff' }}
                  >
                    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} flexWrap="wrap">
                      <Box>
                        <Typography variant="subtitle2" fontWeight={900} color="#0f172a">
                          {c.test}
                        </Typography>
                        <Typography variant="body2" fontWeight={700} color="#334155">
                          {c.previousValue
                            ? `${c.previousValue}${c.previousDate ? ` (${c.previousDate})` : ''}  →  ${c.currentValue} ${c.unit || ''}`
                            : `${c.currentValue} ${c.unit || ''}`}
                        </Typography>
                        {c.note && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                            {c.note}
                          </Typography>
                        )}
                      </Box>
                      <Chip
                        size="small"
                        icon={<DirIcon sx={{ fontSize: 15, color: `${meta.color} !important` }} />}
                        label={t(meta.en, meta.ar)}
                        sx={{ bgcolor: meta.bg, color: meta.color, fontWeight: 800 }}
                      />
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}

          {Array.isArray(trend.recommendations) && trend.recommendations.length > 0 && (
            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2, bgcolor: '#f8fafc' }}>
              <Typography variant="caption" fontWeight={900} color="#0369a1" sx={{ display: 'block', mb: 0.5 }}>
                {t('Suggested Next Steps', 'الخطوات المقترحة')}:
              </Typography>
              {trend.recommendations.map((r, i) => (
                <Typography key={i} variant="body2" sx={{ color: '#334155', fontWeight: 600, mt: 0.25 }}>
                  • {r}
                </Typography>
              ))}
            </Paper>
          )}

          <Stack direction="row" spacing={1.25} flexWrap="wrap">
            {patientId && (
              <Button
                variant={savedOnce ? 'outlined' : 'contained'}
                color="success"
                disabled={saving || savedOnce}
                onClick={handleSave}
                startIcon={
                  saving ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : savedOnce ? (
                    <CheckCircleRoundedIcon />
                  ) : (
                    <SaveRoundedIcon />
                  )
                }
                sx={{ borderRadius: '11px', fontWeight: 800, textTransform: 'none' }}
              >
                {savedOnce
                  ? t('Saved to Patient Lab Timeline', 'محفوظ في سجل تحاليل المريض')
                  : t('Save to Lab Timeline', 'حفظ في سجل التحاليل للمقارنات القادمة')}
              </Button>
            )}
            {onInsertSummary && (
              <Button
                variant="outlined"
                onClick={() => onInsertSummary(trend.headline || labText)}
                sx={{ borderRadius: '11px', fontWeight: 800, textTransform: 'none' }}
              >
                {t('Insert into Report', 'إدراج في التقرير')}
              </Button>
            )}
          </Stack>
        </Stack>
      )}
    </Paper>
  );
}
