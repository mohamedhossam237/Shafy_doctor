'use client';
import { Button, Stack } from '@mui/material';
import { FINDINGS } from '@/lib/dental';

const STRUCTURAL = ['missing', 'implant', 'crown', 'bridge', 'sound'];

/**
 * One-tap findings for the selected tooth, shared by the visit panel, the case panel
 * and the chart's tooth panel so recording a finding looks and behaves the same
 * everywhere (structural findings drop the selected surfaces automatically).
 */
export default function DentalQuickFindings({ tooth, surfaces = [], isArabic = true, busy = false, onRecord, dense = false, sx = {} }) {
  if (!tooth || !onRecord) return null;
  const t = (ar, en) => (isArabic ? ar : en);
  return (
    <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" sx={sx} role="group" aria-label={t(`سجّل نتيجة على السن ${tooth}`, `Record a finding on tooth ${tooth}`)}>
      {Object.entries(FINDINGS).map(([key, finding]) => (
        <Button
          key={key}
          size="small"
          variant="outlined"
          disabled={busy}
          onClick={() => onRecord(key, STRUCTURAL.includes(key) ? [] : surfaces)}
          sx={{ borderColor: finding.color, color: finding.color, fontWeight: 700, borderRadius: 2, fontSize: dense ? '0.72rem' : undefined }}
        >
          {isArabic ? finding.label : key}
        </Button>
      ))}
    </Stack>
  );
}
