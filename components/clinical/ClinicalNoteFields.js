'use client';
import { Grid, TextField } from '@mui/material';

const LABELS = {
  complaint: { ar: 'الشكوى', en: 'Chief complaint', dentalAr: 'الشكوى', dentalEn: 'Chief complaint' },
  findings: { ar: 'الفحص', en: 'Examination', dentalAr: 'الفحص ونتائج المخطط', dentalEn: 'Examination & chart findings' },
  diagnosis: { ar: 'التشخيص', en: 'Diagnosis', dentalAr: 'التشخيص السني', dentalEn: 'Dental diagnosis' },
  procedure: { ar: 'التعليمات والخطة', en: 'Instructions & plan', dentalAr: 'الإجراء / العلاج المنفذ', dentalEn: 'Performed procedure' },
};

const FIELDS = ['complaint', 'findings', 'diagnosis', 'procedure'];

/**
 * The one clinical note editor used by the visit screen and the report/prescription page.
 * Same four fields, same dental/general wording, same counters and same AI-suggestion slots,
 * so the doctor never learns two different note forms.
 */
export default function ClinicalNoteFields({
  value = {},
  onChange,
  isArabic = true,
  isDental = false,
  config = {},
  helper = null,
  fieldExtra = null,
  before = null,
  after = null,
  columnProps = { xs: 12, md: 6 },
  fieldSx = undefined,
}) {
  return (
    <Grid container spacing={2}>
      {before}
      {FIELDS.map((key) => {
        const labels = LABELS[key];
        const field = config[key] || {};
        const fieldValue = String(value[key] ?? '');
        const label = isArabic
          ? (isDental ? labels.dentalAr : labels.ar)
          : (isDental ? labels.dentalEn : labels.en);
        return (
          <Grid key={key} size={columnProps}>
            {fieldExtra?.(key)}
            <TextField
              id={field.id}
              label={label}
              fullWidth
              sx={fieldSx}
              multiline={field.multiline !== false}
              minRows={field.minRows || 2}
              value={fieldValue}
              onChange={(event) => onChange?.(key, event.target.value)}
              onFocus={field.onFocus}
              inputProps={field.maxLength ? { maxLength: field.maxLength } : undefined}
              helperText={helper?.(key, fieldValue) || (field.maxLength ? `${fieldValue.length}/${field.maxLength}` : undefined)}
            />
          </Grid>
        );
      })}
      {after}
    </Grid>
  );
}
