'use client';
import { Box, Button, Stack, Typography } from '@mui/material';
import { RX_PRESETS } from '@/lib/dental';

const LABELS_EN = {
  extraction: 'Post-extraction',
  abscess: 'Abscess / infection',
  pain: 'Nerve pain',
  allergy: 'Penicillin allergy',
  perio: 'Gum treatment',
  implant: 'Implant / surgery',
};

/**
 * Dental prescription presets shared by the visit screen and the prescription page.
 * `onApply(preset)` receives { label, meds } and owns the overwrite confirmation.
 */
export default function DentalRxPresets({ isArabic = true, onApply, dense = false }) {
  const t = (ar, en) => (isArabic ? ar : en);
  return (
    <Box>
      <Typography variant="body2" fontWeight={800} sx={{ mb: 1 }}>
        {t('روشتات الأسنان الجاهزة', 'Dental prescriptions')}
      </Typography>
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
        {RX_PRESETS.map((preset) => (
          <Button
            key={preset.key}
            size="small"
            variant="outlined"
            color="success"
            onClick={() => onApply?.(preset)}
            sx={{ borderRadius: 2.5, fontWeight: 700 }}
          >
            {isArabic ? preset.label : LABELS_EN[preset.key] || preset.label}
          </Button>
        ))}
      </Stack>
      {!dense && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          {t('اختار روشتة جاهزة تملأ الأدوية بالجرعات، وعدّل حسب الحالة.',
            'Pick a preset to fill the medications and doses, then adjust to the case.')}
        </Typography>
      )}
    </Box>
  );
}
