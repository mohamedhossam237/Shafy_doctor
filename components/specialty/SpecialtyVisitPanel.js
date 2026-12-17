'use client';
import * as React from 'react';
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { describeSection, sectionHasValues, trendOf } from '@/lib/specialties';
import { printGlassesRx } from '@/components/specialty/glassesRx';
import { describeHeartProblems } from '@/lib/heart';
import CardiacHeartSection from '@/components/specialty/CardiacHeartSection';
import InternalOrgansSection from '@/components/specialty/InternalOrgansSection';
import { describeOrganProblems } from '@/lib/organs';

const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: '#f8fafc' } };

/**
 * Structured exam panel for a specialty workspace (cardiology / ophthalmology / internal medicine).
 * Fully driven by the config in lib/specialties.js. Values are kept in local state, saved on the
 * appointment through `onSave(values)`, and pushed into the report with `onInsert(field, text)`.
 */
export default function SpecialtyVisitPanel({ spec, initialValues, previous, patientName = '', doctorName = '', isArabic = true, weight, onSave, onInsert }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [values, setValues] = React.useState(initialValues || {});
  const [saved, setSaved] = React.useState(true);

  const setValue = (key, value) => { setValues((v) => ({ ...v, [key]: value })); setSaved(false); };
  const heartProblems = Array.isArray(values.heartProblems) ? values.heartProblems : [];
  const organProblems = Array.isArray(values.organProblems) ? values.organProblems : [];
  const flags = React.useMemo(() => spec.flags(values, isArabic, { weight }), [spec, values, isArabic, weight]);

  const insertSection = (section) => {
    const body = describeSection(section, values, isArabic);
    if (!body) return;
    const title = isArabic ? section.ar : section.en;
    if (section.target === 'tests') {
      onInsert?.('tests', (values[section.fields[0].key] || []).join('، '));
    } else {
      onInsert?.('findings', `${title} — ${body}`);
    }
  };

  const insertAll = () => {
    if (organProblems.length) onInsert?.('findings', `${isArabic ? 'مشاكل الأعضاء' : 'Organ problems'} — ${describeOrganProblems(organProblems, isArabic)}`);
    if (heartProblems.length) onInsert?.('findings', `${isArabic ? 'مشاكل القلب' : 'Cardiac problems'} — ${describeHeartProblems(heartProblems, isArabic)}`);
    spec.sections.filter((s) => s.target !== 'tests' && sectionHasValues(s, values)).forEach(insertSection);
    const labsSection = spec.sections.find((s) => s.target === 'tests');
    if (labsSection && sectionHasValues(labsSection, values)) insertSection(labsSection);
  };

  const save = async () => {
    await onSave?.(values);
    setSaved(true);
  };

  const filled = heartProblems.length > 0 || organProblems.length > 0 || spec.sections.some((s) => sectionHasValues(s, values));

  const renderField = (field) => {
    const label = isArabic ? field.ar : field.en;
    const value = values[field.key] ?? (field.type === 'multi' ? [] : '');
    if (field.type === 'multi') {
      return (
        <Box key={field.key} sx={{ gridColumn: '1 / -1' }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>{label}</Typography>
          <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }}>
            {field.options.map((o) => {
              const on = value.includes(o.value);
              return (
                <Chip
                  key={o.value} size="small" clickable
                  label={isArabic ? o.ar : o.en}
                  color={on ? 'primary' : 'default'}
                  variant={on ? 'filled' : 'outlined'}
                  onClick={() => setValue(field.key, on ? value.filter((x) => x !== o.value) : [...value, o.value])}
                  sx={{ fontWeight: 700 }}
                />
              );
            })}
          </Stack>
        </Box>
      );
    }
    const isNumber = field.type === 'number';
    const prevRaw = previous?.values?.[field.key];
    const prevText = prevRaw !== undefined && prevRaw !== '' && (isNumber || field.type === 'select')
      ? `${t('السابق', 'Prev')}: ${field.type === 'select' ? (field.options.find((o) => o.value === prevRaw)?.[isArabic ? 'ar' : 'en'] || prevRaw) : prevRaw}${field.unit ? ` ${field.unit}` : ''}`
      : '';
    const trend = isNumber ? trendOf(value, prevRaw) : null;
    const arrow = trend === 'up' ? ' ↑' : trend === 'down' ? ' ↓' : trend === 'same' ? ' =' : '';
    return (
      <TextField
        key={field.key} size="small" fullWidth label={label}
        select={field.type === 'select'}
        type={isNumber ? 'number' : 'text'}
        value={value}
        placeholder={field.placeholder}
        helperText={prevText ? `${prevText}${arrow}${previous?.date ? ` (${previous.date})` : ''}` : undefined}
        onChange={(e) => setValue(field.key, e.target.value)}
        sx={fieldSx}
        InputProps={field.unit ? { endAdornment: <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>{field.unit}</Typography> } : undefined}
        inputProps={{ ...(isNumber ? { step: field.step || 'any', min: 0 } : {}), ...(field.ltr || isNumber ? { dir: 'ltr' } : {}) }}
      >
        {field.type === 'select' && [
          <MenuItem key="" value=""><em>—</em></MenuItem>,
          ...field.options.map((o) => <MenuItem key={o.value} value={o.value}>{isArabic ? o.ar : o.en}</MenuItem>),
        ]}
      </TextField>
    );
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
        <Typography fontWeight={900} fontSize={16} sx={{ color: spec.color }}>
          {isArabic ? spec.panelAr : spec.panelEn}
        </Typography>
        <Stack direction="row" gap={1}>
          <Button size="small" variant="outlined" onClick={save} disabled={saved || !filled} sx={{ borderRadius: 2.5, fontWeight: 800 }}>
            {saved ? t('محفوظ', 'Saved') : t('حفظ', 'Save')}
          </Button>
          <Button size="small" variant="contained" onClick={insertAll} disabled={!filled} sx={{ borderRadius: 2.5, fontWeight: 800, bgcolor: spec.color, '&:hover': { bgcolor: spec.color, filter: 'brightness(0.92)' } }}>
            {t('إدراج الكل بالتقرير', 'Insert all into report')}
          </Button>
        </Stack>
      </Stack>

      {flags.length > 0 && (
        <Stack spacing={0.75} sx={{ mb: 2 }}>
          {flags.map((f) => <Alert key={f.text} severity={f.level} sx={{ borderRadius: 2.5, py: 0 }}>{f.text}</Alert>)}
        </Stack>
      )}

      {spec.key === 'cardiology' && (
        <Box sx={{ mb: 2.5 }}>
          <CardiacHeartSection
            values={values}
            problems={heartProblems}
            setProblems={(list) => setValue('heartProblems', list)}
            applyFields={(patch) => { setValues((v) => ({ ...v, ...patch })); setSaved(false); }}
            isArabic={isArabic}
            onInsert={onInsert}
          />
        </Box>
      )}

      {spec.key === 'internal' && (
        <Box sx={{ mb: 2.5 }}>
          <InternalOrgansSection values={values} problems={organProblems} setProblems={(list) => setValue('organProblems', list)} isArabic={isArabic} />
        </Box>
      )}

      <Stack spacing={2.5}>
        {spec.sections.map((section) => (
          <Box key={section.key}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
              <Typography fontWeight={800} variant="body2">{isArabic ? section.ar : section.en}</Typography>
              <Button size="small" disabled={!sectionHasValues(section, values)} onClick={() => insertSection(section)} sx={{ fontWeight: 700 }}>
                {section.target === 'tests' ? t('إضافة للتحاليل', 'Add to tests') : t('إدراج', 'Insert')}
              </Button>
            </Stack>
            {section.target === 'tests' && spec.labPanels && (
              <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
                {spec.labPanels.map((panel) => (
                  <Chip key={panel.key} size="small" clickable color="secondary" variant="outlined" label={`+ ${isArabic ? panel.ar : panel.en}`}
                    onClick={() => setValue('labs', [...new Set([...(values.labs || []), ...panel.items])])} sx={{ fontWeight: 800 }} />
                ))}
              </Stack>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 1.2 }}>
              {section.fields.map(renderField)}
            </Box>
            {section.key === 'refraction' && spec.key === 'ophthalmology' && (
              <Button size="small" sx={{ mt: 1, fontWeight: 800 }} disabled={!values.refOD && !values.refOS}
                onClick={() => printGlassesRx({ values, patientName, doctorName, isArabic })}>
                {t('طباعة وصفة النظارة', 'Print spectacle prescription')}
              </Button>
            )}
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
