'use client';

import * as React from 'react';
import { Box, Button, LinearProgress, Stack, Typography, alpha } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

/**
 * Profile completeness meter. Each missing item carries the exact percentage
 * it adds and the action that fixes it, so the number is never a dead end.
 */
export default function CompletionCard({ percent = 0, missing = [], t }) {
  const done = percent >= 100;
  return (
    <Box
      sx={{
        p: 1.75,
        borderRadius: 3,
        border: '1px solid',
        borderColor: done ? 'success.light' : 'divider',
        bgcolor: (theme) => (done ? alpha(theme.palette.success.main, 0.06) : 'background.paper'),
        boxShadow: '0 1px 2px rgba(16,24,40,.04)',
      }}
    >
      <Stack direction="row" alignItems="center" spacing={0.75} sx={{ mb: 1 }}>
        {done ? <CheckCircleIcon color="success" sx={{ fontSize: 18 }} /> : <AutoAwesomeIcon color="primary" sx={{ fontSize: 18 }} />}
        <Typography variant="subtitle2" fontWeight={800} sx={{ fontSize: 13.5, flex: 1, minWidth: 0 }} noWrap>
          {done ? t('Profile complete', 'ملفك مكتمل') : t(`Profile ${percent}% complete`, `ملفك ${percent}% مكتمل`)}
        </Typography>
        <Typography variant="caption" fontWeight={900} color={done ? 'success.main' : 'primary.main'}>{percent}%</Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={Math.max(0, Math.min(100, percent))}
        color={done ? 'success' : 'primary'}
        sx={{ height: 6, borderRadius: 999, mb: missing.length ? 1.25 : 0 }}
      />
      {!done && missing.length > 0 && (
        <Stack spacing={0.25}>
          {missing.slice(0, 3).map((item) => (
            <Stack key={item.id} direction="row" alignItems="center" spacing={0.75} sx={{ minHeight: 30 }}>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, fontSize: 12.5 }} noWrap>{item.label}</Typography>
              <Typography variant="caption" color="success.main" fontWeight={800} sx={{ fontSize: 11 }}>+{item.weight}%</Typography>
              {item.onAction && (
                <Button size="small" onClick={item.onAction} sx={{ minWidth: 0, fontSize: 11.5, fontWeight: 800, px: 0.75, py: 0.25 }}>
                  {t('Fix', 'أضف')}
                </Button>
              )}
            </Stack>
          ))}
        </Stack>
      )}
    </Box>
  );
}
