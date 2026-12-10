'use client';
import { Box, Button, Stack, Typography } from '@mui/material';
import { NOTE_TEMPLATES } from '@/lib/dental';

const LABELS_EN = {
  exam: 'Full exam',
  filling: 'Composite filling',
  extraction: 'Extraction',
  rct: 'Root canal',
  hygiene: 'Cleaning & polish',
  crown: 'Crown prep',
};

/**
 * Dental note templates shared by the visit screen and the report/prescription page,
 * so the same six starting points fill the same four fields everywhere.
 * `onApply(template)` receives { complaint, findings, diagnosis, plan } and owns the
 * overwrite confirmation.
 */
export default function DentalNoteTemplates({ isArabic = true, activeKey = '', onApply, dense = false }) {
  const t = (ar, en) => (isArabic ? ar : en);
  return (
    <Box>
      <Typography variant="body2" fontWeight={800} sx={{ mb: 1 }}>
        {t('قوالب تقارير الأسنان', 'Dental note templates')}
      </Typography>
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
        {NOTE_TEMPLATES.map((template) => (
          <Button
            key={template.key}
            size="small"
            variant={activeKey === template.key ? 'contained' : 'outlined'}
            onClick={() => onApply?.(template)}
            sx={{ borderRadius: 2.5, fontWeight: 700 }}
          >
            {isArabic ? template.label : LABELS_EN[template.key] || template.label}
          </Button>
        ))}
      </Stack>
      {!dense && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          {t('اختار قالب يملأ الشكوى والفحص والتشخيص والإجراء، وبعدها عدّل عليه.',
            'Pick a template to fill the complaint, findings, diagnosis and procedure, then edit it.')}
        </Typography>
      )}
    </Box>
  );
}
