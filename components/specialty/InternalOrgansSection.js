'use client';
import { Box, Typography } from '@mui/material';
import ProblemsEditor from '@/components/specialty/ProblemsEditor';
import { BODY_MODEL } from '@/components/specialty/problemModels';

/** Internal-medicine extra: persistent organ problems placed on the 3D body. */
export default function InternalOrgansSection({ values, store, isArabic = true }) {
  return (
    <Box>
      <Typography fontWeight={800} variant="body2" sx={{ mb: 1 }}>{isArabic ? 'مجسم الجسم ومشاكل المريض' : '3D body & patient problems'}</Typography>
      <ProblemsEditor cfg={BODY_MODEL} store={store} values={values} isArabic={isArabic} />
    </Box>
  );
}
