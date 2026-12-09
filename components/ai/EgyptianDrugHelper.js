'use client';
import * as React from 'react';
import {
  Box, Stack, Typography, Chip, Button, Dialog, DialogTitle, DialogContent,
  DialogActions, Paper, CircularProgress, Alert, IconButton, Divider,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import MedicationRoundedIcon from '@mui/icons-material/MedicationRounded';
import { searchEgyptianDrugs, findEgyptianDrug } from '@/lib/egyptianDrugs';
import { getEgyptianDrugAlternativesWeb } from '@/lib/proactiveAI';

/**
 * Inline Egyptian Drug Helper bar rendered inside each medication card:
 * - Instant offline Arabic/English autocomplete chips
 * - One-click common strength/dose chips
 * - Clinical pearl hint
 * - Trigger for Egyptian bioequivalents & AI therapeutic alternatives dialog
 */
export function EgyptianDrugHelperStrip({
  med,
  isArabic = true,
  onSelectDrug,
  onPickDose,
  onOpenAlternatives,
}) {
  const t = (en, ar) => (isArabic ? ar : en);
  const name = String(med?.name || '').trim();
  const matched = React.useMemo(() => findEgyptianDrug(name), [name]);
  const suggestions = React.useMemo(() => {
    if (name.length < 2) return [];
    if (matched && matched.brand.toLowerCase() === name.toLowerCase()) return [];
    return searchEgyptianDrugs(name, 5);
  }, [name, matched]);

  if (name.length < 2) return null;

  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      {suggestions.length > 0 && (
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
          {suggestions.map((d) => (
            <Chip
              key={d.brand}
              size="small"
              clickable
              onClick={() => onSelectDrug?.(d)}
              label={`${d.brand} (${d.generic}) • ${d.defaultDose}`}
              sx={{
                fontWeight: 700,
                bgcolor: '#eef2ff',
                color: '#3730a3',
                border: '1px solid #c7d2fe',
                '&:hover': { bgcolor: '#e0e7ff' },
              }}
            />
          ))}
        </Stack>
      )}

      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
        <Button
          size="small"
          variant="outlined"
          startIcon={<SwapHorizRoundedIcon fontSize="small" />}
          onClick={() => onOpenAlternatives?.(name, matched)}
          sx={{
            borderRadius: '10px',
            fontWeight: 800,
            fontSize: '0.75rem',
            py: 0.35,
            px: 1.25,
            borderColor: '#c7d2fe',
            bgcolor: '#eef2ff',
            color: '#4338ca',
            textTransform: 'none',
            '&:hover': { bgcolor: '#e0e7ff', borderColor: '#6366f1' },
          }}
        >
          {matched
            ? t(`Egyptian Alternatives (${matched.alternatives.length})`, `بدائل مصرية (${matched.alternatives.length})`)
            : t('Egyptian Alternatives (AI)', 'بدائل مصرية بالـ AI')}
        </Button>

        {matched?.doses?.length > 0 &&
          matched.doses.map((dose) => {
            const active = String(med?.dose || '').trim().toLowerCase() === dose.toLowerCase();
            return (
              <Chip
                key={dose}
                size="small"
                clickable
                label={dose}
                onClick={() => onPickDose?.(dose, matched)}
                color={active ? 'primary' : 'default'}
                variant={active ? 'filled' : 'outlined'}
                sx={{ fontWeight: 700, fontSize: '0.74rem' }}
              />
            );
          })}
      </Stack>

      {matched?.hint && (
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          sx={{
            bgcolor: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            px: 1.25,
            py: 0.6,
          }}
        >
          <InfoOutlinedIcon sx={{ fontSize: 16, color: '#b45309', flexShrink: 0 }} />
          <Typography variant="caption" sx={{ color: '#92400e', fontWeight: 700 }}>
            {matched.hint}
          </Typography>
        </Stack>
      )}
    </Stack>
  );
}

/**
 * Dialog displaying instant offline Egyptian bioequivalents + AI-suggested
 * therapeutic alternatives when a drug is out of stock or has interactions/allergies.
 */
export function EgyptianDrugAlternativesDialog({
  open,
  onClose,
  drugName,
  matchedDrug,
  patientContext = '',
  currentMeds = '',
  isArabic = true,
  onReplace,
}) {
  const t = (en, ar) => (isArabic ? ar : en);
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState('');
  const [aiData, setAiData] = React.useState(null);
  const [lastQuery, setLastQuery] = React.useState('');

  React.useEffect(() => {
    if (open && drugName && drugName !== lastQuery) {
      setAiData(null);
      setAiError('');
      setLastQuery(drugName);
    }
  }, [open, drugName, lastQuery]);

  const runAI = async () => {
    if (!drugName) return;
    setAiLoading(true);
    setAiError('');
    const res = await getEgyptianDrugAlternativesWeb({
      drugName,
      reason: 'drug shortage in Egyptian pharmacies or interaction/allergy check',
      patientContext,
      currentMeds,
      language: isArabic ? 'ar' : 'en',
    });
    setAiLoading(false);
    if (res.success && res.data) setAiData(res.data);
    else setAiError(res.error || t('Could not fetch alternatives.', 'تعذر جلب البدائل حالياً.'));
  };

  const applyReplacement = (brand, dose, frequency) => {
    onReplace?.({
      name: brand,
      dose: dose || undefined,
      frequency: frequency || undefined,
    });
    onClose?.();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3, direction: isArabic ? 'rtl' : 'ltr' } }}
    >
      <DialogTitle sx={{ pb: 1.5 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '12px',
                bgcolor: '#eef2ff',
                color: '#4f46e5',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <MedicationRoundedIcon />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={900}>
                {t('Egyptian Drug & Alternatives Helper', 'دليل الأدوية والبدائل المصرية')}
              </Typography>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>
                {drugName}
                {matchedDrug ? ` • ${matchedDrug.generic}` : aiData?.generic ? ` • ${aiData.generic}` : ''}
              </Typography>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <CloseRoundedIcon />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ bgcolor: '#f8fafc' }}>
        <Stack spacing={2}>
          {matchedDrug && (
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
              <Typography variant="subtitle2" fontWeight={900} color="text.primary">
                {t(`Instant Egyptian Bioequivalents (${matchedDrug.generic})`, `مثائل مصرية فورية (نفس المادة الفعالة: ${matchedDrug.generic})`)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
                {t('Typical dose', 'الجرعة الشائعة')}: {matchedDrug.defaultDose} — {matchedDrug.defaultFrequency}
              </Typography>
              <Stack divider={<Divider flexItem />} spacing={1}>
                {matchedDrug.alternatives.map((alt) => (
                  <Stack key={alt} direction="row" alignItems="center" justifyContent="space-between" sx={{ pt: 0.75 }}>
                    <Box>
                      <Typography variant="body2" fontWeight={800}>{alt}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {matchedDrug.generic} • {t('Egyptian market', 'السوق المصري')}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<CheckRoundedIcon fontSize="small" />}
                      onClick={() => applyReplacement(alt, matchedDrug.defaultDose, matchedDrug.defaultFrequency)}
                      sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 800, bgcolor: '#4f46e5' }}
                    >
                      {t('Replace', 'استبدال')}
                    </Button>
                  </Stack>
                ))}
              </Stack>
            </Paper>
          )}

          {/* AI Search Card */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2.5,
              bgcolor: alpha('#4f46e5', 0.05),
              borderColor: alpha('#4f46e5', 0.25),
            }}
          >
            <Typography variant="subtitle2" fontWeight={900} color="#312e81">
              {t('Patient-Aware AI Alternatives', 'بحث ذكي بالـ AI حسب حالة المريض')}
            </Typography>
            <Typography variant="caption" color="#4338ca" sx={{ display: 'block', mt: 0.5, mb: 1.5 }}>
              {t(
                'Suggests additional Egyptian bioequivalents and safer therapeutic alternatives for shortages, allergies, or interactions.',
                'يقترح مثائل مصرية إضافية وبدائل علاجية آمنة لو الدواء ناقص في السوق أو فيه تداخل أو حساسية.'
              )}
            </Typography>
            <Button
              fullWidth
              variant="contained"
              onClick={runAI}
              disabled={aiLoading}
              startIcon={aiLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeRoundedIcon />}
              sx={{
                borderRadius: '12px',
                fontWeight: 800,
                textTransform: 'none',
                bgcolor: '#4f46e5',
                '&:hover': { bgcolor: '#4338ca' },
              }}
            >
              {aiLoading
                ? t('Searching Egyptian alternatives...', 'جارٍ البحث عن البدائل الآمنة...')
                : t('Suggest Safe Egyptian Alternatives (AI)', 'اقتراح مثائل وبدائل آمنة بالـ AI')}
            </Button>
            {aiError && <Alert severity="error" sx={{ mt: 1.5, borderRadius: 2 }}>{aiError}</Alert>}
          </Paper>

          {aiData && (
            <Stack spacing={1.5}>
              {aiData.suggestedFrequency && (
                <Alert severity="info" sx={{ borderRadius: 2 }}>
                  <strong>{t('Standard dosing', 'الجرعات الشائعة')}:</strong>{' '}
                  {(aiData.commonDoses || []).join(' / ') || '—'} • {aiData.suggestedFrequency}
                </Alert>
              )}

              {Array.isArray(aiData.bioequivalents) && aiData.bioequivalents.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1 }}>
                    {t('Egyptian Bioequivalents (Same Active Ingredient)', 'مثائل مصرية (نفس المادة الفعالة)')}
                  </Typography>
                  <Stack divider={<Divider flexItem />} spacing={1}>
                    {aiData.bioequivalents.map((b, idx) => (
                      <Stack key={`${b.brand}_${idx}`} direction="row" alignItems="center" justifyContent="space-between" sx={{ pt: 0.75 }}>
                        <Box>
                          <Typography variant="body2" fontWeight={800}>{b.brand}</Typography>
                          {b.note && <Typography variant="caption" color="text.secondary">{b.note}</Typography>}
                        </Box>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<CheckRoundedIcon fontSize="small" />}
                          onClick={() => applyReplacement(b.brand, aiData.commonDoses?.[0], aiData.suggestedFrequency)}
                          sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 800, bgcolor: '#4f46e5' }}
                        >
                          {t('Replace', 'استبدال')}
                        </Button>
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
              )}

              {Array.isArray(aiData.therapeuticAlternatives) && aiData.therapeuticAlternatives.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1 }}>
                    {t('Therapeutic Alternatives (Safe Replacement)', 'بدائل علاجية آمنة (عند النقص أو التداخل)')}
                  </Typography>
                  <Stack divider={<Divider flexItem />} spacing={1}>
                    {aiData.therapeuticAlternatives.map((alt, idx) => (
                      <Stack key={`${alt.brand}_${idx}`} direction="row" alignItems="center" justifyContent="space-between" sx={{ pt: 0.75 }}>
                        <Box>
                          <Typography variant="body2" fontWeight={800}>
                            {alt.brand}{alt.generic ? ` (${alt.generic})` : ''}{alt.dose ? ` • ${alt.dose}` : ''}
                          </Typography>
                          {alt.reason && <Typography variant="caption" color="text.secondary">{alt.reason}</Typography>}
                        </Box>
                        <Button
                          size="small"
                          variant="contained"
                          color="success"
                          startIcon={<CheckRoundedIcon fontSize="small" />}
                          onClick={() => applyReplacement(alt.brand || alt.generic, alt.dose, aiData.suggestedFrequency)}
                          sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 800 }}
                        >
                          {t('Replace', 'استبدال')}
                        </Button>
                      </Stack>
                    ))}
                  </Stack>
                </Paper>
              )}

              {Array.isArray(aiData.cautions) && aiData.cautions.length > 0 && (
                <Alert severity="warning" sx={{ borderRadius: 2 }}>
                  <Typography variant="caption" fontWeight={900} sx={{ display: 'block', mb: 0.5 }}>
                    {t('Clinical Cautions', 'تنبيهات إكلينيكية')}:
                  </Typography>
                  {aiData.cautions.map((c, i) => (
                    <Typography key={i} variant="caption" sx={{ display: 'block' }}>• {c}</Typography>
                  ))}
                </Alert>
              )}
            </Stack>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5 }}>
        <Button onClick={onClose} sx={{ fontWeight: 800 }}>{t('Close', 'إغلاق')}</Button>
      </DialogActions>
    </Dialog>
  );
}
