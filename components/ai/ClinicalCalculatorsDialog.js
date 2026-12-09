'use client';
import * as React from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Stack, Typography,
  Button, IconButton, Tabs, Tab, Paper, Grid, TextField, Switch, FormControlLabel,
  ToggleButtonGroup, ToggleButton, Chip, Divider,
} from '@mui/material';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import {
  derivePatientDefaults,
  calcCHA2DS2VASc,
  calcHASBLED,
  calcEGFR,
  calcBMI,
  calcMAP,
  getOrderedCalculators,
} from '@/lib/clinicalCalculators';

/**
 * Specialty-aware clinical calculators dialog (CHA2DS2-VASc, HAS-BLED, eGFR, BMI/BSA, MAP)
 * with patient auto-fill and 1-click insertion into the clinical report.
 */
export default function ClinicalCalculatorsDialog({
  open,
  onClose,
  patient = {},
  vitals = {},
  specialty = '',
  latestCreatinine = null,
  isArabic = true,
  onInsertToReport,
}) {
  const t = (en, ar) => (isArabic ? ar : en);
  const orderedTabs = React.useMemo(() => getOrderedCalculators(specialty), [specialty]);
  const [activeTab, setActiveTab] = React.useState(orderedTabs[0]?.id || 'cha2ds2vasc');
  const [copied, setCopied] = React.useState(false);

  // Inputs
  const [age, setAge] = React.useState('');
  const [isFemale, setIsFemale] = React.useState(false);
  const [weight, setWeight] = React.useState('');
  const [height, setHeight] = React.useState('');
  const [sbp, setSbp] = React.useState('');
  const [dbp, setDbp] = React.useState('');
  const [creatinine, setCreatinine] = React.useState('');

  // Flags
  const [chf, setChf] = React.useState(false);
  const [htn, setHtn] = React.useState(false);
  const [diabetes, setDiabetes] = React.useState(false);
  const [stroke, setStroke] = React.useState(false);
  const [vascular, setVascular] = React.useState(false);
  const [uncontrolledHTN, setUncontrolledHTN] = React.useState(false);
  const [renal, setRenal] = React.useState(false);
  const [liver, setLiver] = React.useState(false);
  const [bleeding, setBleeding] = React.useState(false);
  const [labileINR, setLabileINR] = React.useState(false);
  const [drugs, setDrugs] = React.useState(false);
  const [alcohol, setAlcohol] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const d = derivePatientDefaults({ patient, vitals, latestCreatinine });
    setAge(d.age);
    setIsFemale(d.isFemale);
    setWeight(d.weight);
    setHeight(d.height);
    setSbp(d.sbp);
    setDbp(d.dbp);
    setCreatinine(d.creatinine);
    setChf(d.hasCHF);
    setHtn(d.hasHTN);
    setDiabetes(d.hasDiabetes);
    setStroke(d.hasStroke);
    setVascular(d.hasVascular);
    setUncontrolledHTN(d.uncontrolledHTN);
    setRenal(d.hasRenal);
    setLiver(d.hasLiver);
    setDrugs(d.hasBleedingDrugs);
    setAlcohol(d.drinksAlcohol);
    setBleeding(false);
    setLabileINR(false);
    setCopied(false);
  }, [open, patient, vitals, latestCreatinine]);

  const result = React.useMemo(() => {
    if (activeTab === 'cha2ds2vasc') return calcCHA2DS2VASc({ age, isFemale, chf, htn, stroke, vascular, diabetes });
    if (activeTab === 'hasbled') return calcHASBLED({ uncontrolledHTN, renal, liver, stroke, bleeding, labileINR, age, drugs, alcohol });
    if (activeTab === 'egfr') return calcEGFR({ creatinine, age, isFemale });
    if (activeTab === 'bmi') return calcBMI({ weight, height });
    if (activeTab === 'map') return calcMAP({ sbp, dbp });
    return null;
  }, [
    activeTab, age, isFemale, chf, htn, stroke, vascular, diabetes,
    uncontrolledHTN, renal, liver, bleeding, labileINR, drugs, alcohol,
    creatinine, weight, height, sbp, dbp,
  ]);

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`${result.reportLine}\n${result.recommendation}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  const ToggleItem = ({ label, pts, checked, onChange }) => (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      sx={{ py: 0.5, borderBottom: '1px solid #f1f5f9' }}
    >
      <FormControlLabel
        control={<Switch checked={checked} onChange={(e) => onChange(e.target.checked)} size="small" />}
        label={<Typography variant="body2" fontWeight={700}>{label}</Typography>}
        sx={{ m: 0, flex: 1 }}
      />
      {pts && <Chip size="small" label={pts} sx={{ fontWeight: 800, bgcolor: '#eff6ff', color: '#2563eb' }} />}
    </Stack>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3, direction: isArabic ? 'rtl' : 'ltr' } }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '12px',
                bgcolor: '#eff6ff',
                color: '#2563eb',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <CalculateRoundedIcon />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={900}>
                {t('Smart Clinical Calculators', 'الحاسبات الطبية الذكية')}
              </Typography>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <AutoAwesomeRoundedIcon sx={{ fontSize: 13, color: '#2563eb' }} />
                <Typography variant="caption" color="primary.main" fontWeight={700}>
                  {t('Auto-filled from patient record', 'تم سحب بيانات المريض تلقائياً')}
                </Typography>
              </Stack>
            </Box>
          </Stack>
          <IconButton size="small" onClick={onClose}>
            <CloseRoundedIcon />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          variant="scrollable"
          scrollButtons="auto"
        >
          {orderedTabs.map((tab) => (
            <Tab
              key={tab.id}
              value={tab.id}
              label={tab.shortLabel}
              sx={{ fontWeight: 800, textTransform: 'none', minHeight: 44 }}
            />
          ))}
        </Tabs>
      </Box>

      <DialogContent sx={{ bgcolor: '#f8fafc', py: 2 }}>
        <Stack spacing={2}>
          {/* Live Result Banner */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: 2.5,
              borderWidth: 1.5,
              borderColor: result ? `${result.color}66` : 'divider',
              bgcolor: result ? `${result.color}0D` : '#fff',
            }}
          >
            {result ? (
              <Stack spacing={0.75}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                  <Box>
                    <Typography variant="caption" fontWeight={800} color="text.secondary">
                      {result.name}
                    </Typography>
                    <Typography variant="subtitle1" fontWeight={900} sx={{ color: result.color }}>
                      {result.levelAr}
                    </Typography>
                  </Box>
                  <Chip
                    label={result.scoreText}
                    sx={{
                      bgcolor: result.color,
                      color: '#fff',
                      fontWeight: 900,
                      fontSize: '0.95rem',
                      height: 34,
                      px: 1,
                    }}
                  />
                </Stack>
                {result.subMetric && (
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    {result.subMetric}
                  </Typography>
                )}
                {result.recommendation && (
                  <Typography variant="body2" fontWeight={600} color="text.primary" sx={{ pt: 0.5 }}>
                    {result.recommendation}
                  </Typography>
                )}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary" textAlign="center" fontWeight={700}>
                {t('Enter the required values below to calculate immediately.', 'أدخل القيم المطلوبة أدناه لحساب النتيجة فوراً.')}
              </Typography>
            )}
          </Paper>

          {/* Form per calculator */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5, bgcolor: '#fff' }}>
            {activeTab === 'cha2ds2vasc' && (
              <Stack spacing={1.25}>
                <Grid container spacing={1.5} alignItems="center">
                  <Grid item xs={6}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label={t('Age (years)', 'العمر (سنة)')}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={6}>
                    <ToggleButtonGroup
                      exclusive
                      fullWidth
                      size="small"
                      value={isFemale ? 'female' : 'male'}
                      onChange={(_, v) => v && setIsFemale(v === 'female')}
                    >
                      <ToggleButton value="male" sx={{ fontWeight: 800 }}>{t('Male', 'ذكر')}</ToggleButton>
                      <ToggleButton value="female" sx={{ fontWeight: 800 }}>{t('Female (+1)', 'أنثى (+1)')}</ToggleButton>
                    </ToggleButtonGroup>
                  </Grid>
                </Grid>
                <Divider />
                <ToggleItem label={t('CHF / LV dysfunction', 'قصور القلب (CHF / LVEF ≤ 40%)')} pts="+1" checked={chf} onChange={setChf} />
                <ToggleItem label={t('Hypertension', 'ارتفاع ضغط الدم (Hypertension)')} pts="+1" checked={htn} onChange={setHtn} />
                <ToggleItem label={t('Diabetes Mellitus', 'السكري (Diabetes)')} pts="+1" checked={diabetes} onChange={setDiabetes} />
                <ToggleItem label={t('Prior Stroke / TIA', 'جلطة مخية أو TIA سابقة')} pts="+2" checked={stroke} onChange={setStroke} />
                <ToggleItem label={t('Vascular disease (MI / PAD)', 'مرض وعائي (جلطة قلب / شرايين)')} pts="+1" checked={vascular} onChange={setVascular} />
              </Stack>
            )}

            {activeTab === 'hasbled' && (
              <Stack spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label={t('Age (> 65 = +1)', 'العمر (أكبر من 65 = +1)')}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  sx={{ mb: 1 }}
                />
                <ToggleItem label={t('Uncontrolled HTN (SBP > 160)', 'ضغط غير منضبط (انقباضي > 160)')} pts="+1" checked={uncontrolledHTN} onChange={setUncontrolledHTN} />
                <ToggleItem label={t('Abnormal renal function', 'قصور كلوي (كرياتينين > 2.26 / غسيل)')} pts="+1" checked={renal} onChange={setRenal} />
                <ToggleItem label={t('Abnormal liver function', 'قصور كبدي (تليف / إنزيمات مرتفعة)')} pts="+1" checked={liver} onChange={setLiver} />
                <ToggleItem label={t('Stroke history', 'تاريخ جلطة مخية')} pts="+1" checked={stroke} onChange={setStroke} />
                <ToggleItem label={t('Bleeding history / predisposition', 'تاريخ نزيف سابق أو قابلية للنزيف')} pts="+1" checked={bleeding} onChange={setBleeding} />
                <ToggleItem label={t('Labile INR', 'عدم استقرار INR')} pts="+1" checked={labileINR} onChange={setLabileINR} />
                <ToggleItem label={t('Antiplatelets / NSAIDs', 'أدوية مسيّلة أو مسكنات (Aspirin / NSAIDs)')} pts="+1" checked={drugs} onChange={setDrugs} />
                <ToggleItem label={t('Alcohol usage', 'تناول الكحول')} pts="+1" checked={alcohol} onChange={setAlcohol} />
              </Stack>
            )}

            {activeTab === 'egfr' && (
              <Stack spacing={1.5}>
                <Grid container spacing={1.5}>
                  <Grid item xs={6}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      inputProps={{ step: '0.1' }}
                      label={t('Serum Creatinine (mg/dL)', 'الكرياتينين (mg/dL)')}
                      value={creatinine}
                      onChange={(e) => setCreatinine(e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={6}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label={t('Age (≥ 18)', 'العمر (≥ 18)')}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                  </Grid>
                </Grid>
                <ToggleButtonGroup
                  exclusive
                  fullWidth
                  size="small"
                  value={isFemale ? 'female' : 'male'}
                  onChange={(_, v) => v && setIsFemale(v === 'female')}
                >
                  <ToggleButton value="male" sx={{ fontWeight: 800 }}>{t('Male', 'ذكر')}</ToggleButton>
                  <ToggleButton value="female" sx={{ fontWeight: 800 }}>{t('Female', 'أنثى')}</ToggleButton>
                </ToggleButtonGroup>
                <Typography variant="caption" color="text.secondary">
                  {t('CKD-EPI 2021 race-free equation — ideal for renal dose adjustment.', 'معادلة CKD-EPI 2021 المعتمدة (بدون معامل العرق) — لضبط جرعات الأدوية الكلوية.')}
                </Typography>
              </Stack>
            )}

            {activeTab === 'bmi' && (
              <Grid container spacing={1.5}>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={t('Weight (kg)', 'الوزن (كجم)')}
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={t('Height (cm)', 'الطول (سم)')}
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                  />
                </Grid>
              </Grid>
            )}

            {activeTab === 'map' && (
              <Grid container spacing={1.5}>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={t('Systolic BP (mmHg)', 'الضغط الانقباضي (SBP)')}
                    value={sbp}
                    onChange={(e) => setSbp(e.target.value)}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label={t('Diastolic BP (mmHg)', 'الضغط الانبساطي (DBP)')}
                    value={dbp}
                    onChange={(e) => setDbp(e.target.value)}
                  />
                </Grid>
              </Grid>
            )}
          </Paper>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, justifyContent: 'space-between' }}>
        <Button
          size="small"
          disabled={!result}
          startIcon={<ContentCopyRoundedIcon fontSize="small" />}
          onClick={handleCopy}
          sx={{ fontWeight: 800, textTransform: 'none' }}
        >
          {copied ? t('Copied ✓', 'تم النسخ ✓') : t('Copy', 'نسخ')}
        </Button>

        <Stack direction="row" spacing={1}>
          <Button onClick={onClose} sx={{ fontWeight: 800 }}>{t('Close', 'إغلاق')}</Button>
          {onInsertToReport && (
            <Button
              variant="contained"
              disabled={!result}
              startIcon={<CheckCircleRoundedIcon />}
              onClick={() => {
                onInsertToReport(result);
                onClose?.();
              }}
              sx={{ borderRadius: '11px', fontWeight: 900, textTransform: 'none' }}
            >
              {t('Save & Insert in Report', 'حفظ وإدراج في التقرير')}
            </Button>
          )}
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
