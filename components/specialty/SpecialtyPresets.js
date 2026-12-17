'use client';
import { Box, Button, Stack, Typography } from '@mui/material';

/**
 * Note templates and prescription presets for a specialty (config from lib/specialties.js).
 * `kind` is 'templates' | 'rx'. `onApply(item)` owns the overwrite confirmation.
 */
export default function SpecialtyPresets({ spec, kind = 'templates', isArabic = true, activeKey = '', onApply, dense = false }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const items = kind === 'rx' ? spec.rx : spec.templates;
  const title = kind === 'rx'
    ? t('روشتات جاهزة', 'Prescription presets')
    : t(`قوالب ${spec.panelAr}`, `${spec.panelEn} templates`);
  return (
    <Box>
      <Typography variant="body2" fontWeight={800} sx={{ mb: 1 }}>{title}</Typography>
      <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
        {items.map((item) => (
          <Button
            key={item.key}
            size="small"
            variant={activeKey === item.key ? 'contained' : 'outlined'}
            color={kind === 'rx' ? 'success' : 'primary'}
            onClick={() => onApply?.(item)}
            sx={{ borderRadius: 2.5, fontWeight: 700 }}
          >
            {isArabic ? item.ar : item.en}
          </Button>
        ))}
      </Stack>
      {!dense && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
          {kind === 'rx'
            ? t('نقطة بداية قابلة للتعديل — راجع الجرعات حسب حالة المريض.', 'An editable starting point — check doses against the patient.')
            : t('اختار قالب يملأ الشكوى والفحص والتشخيص والخطة، وبعدها عدّل عليه.', 'Pick a template to fill the report fields, then edit it.')}
        </Typography>
      )}
    </Box>
  );
}
