'use client';
import * as React from 'react';
import { Chip, Paper, Stack, Typography } from '@mui/material';
import ProblemsEditor from '@/components/specialty/ProblemsEditor';
import { MODEL_BY_SPECIALTY } from '@/components/specialty/problemModels';

const noop = async () => {};

/** Read-only 3D model + problem lists as they were when the report was saved (report.specialtySnapshot). */
export default function SpecialtyReportSection({ snapshot, isArabic = true }) {
  const model = MODEL_BY_SPECIALTY[snapshot?.key];
  const store = React.useMemo(() => {
    const rows = [
      ...(snapshot?.active || []).map((p, i) => ({ ...p, id: `a${i}`, status: 'active' })),
      ...(snapshot?.resolvedThisVisit || []).map((p, i) => ({ ...p, id: `r${i}`, status: 'resolved' })),
    ];
    return { rows, add: noop, resolve: noop, reopen: noop, remove: noop };
  }, [snapshot]);
  if (!model || !store.rows.length) return null;
  const t = (ar, en) => (isArabic ? ar : en);
  return (
    <Paper sx={{ p: { xs: 1.75, md: 2.25 }, borderRadius: 3, mt: 2 }}>
      <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1.25 }}>
        <Typography variant="h6" fontWeight={900}>{t('المشاكل على المجسم', 'Problems on the 3D model')}</Typography>
        <Chip size="small" label={t('كما وقت حفظ التقرير', 'As of this report')} />
      </Stack>
      <ProblemsEditor cfg={model} store={store} readOnly isArabic={isArabic} viewerHeight={340} />
    </Paper>
  );
}
