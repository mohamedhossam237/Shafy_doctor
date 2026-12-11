'use client';

// Shared report surfaces. Kept in one file so every tab uses the same card
// geometry, typography and hover behaviour.
import * as React from 'react';
import { Box, Chip, Divider, Paper, Stack, Typography, alpha, useTheme } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import { Sparkline } from './Charts';

export function TrendChip({ value, invert = false, compact = false }) {
  if (value === undefined || value === null || Number.isNaN(Number(value))) return null;
  const n = Math.round(Number(value));
  const positive = invert ? n <= 0 : n >= 0;
  const color = n === 0 ? 'default' : positive ? 'success' : 'error';
  return (
    <Chip
      size="small"
      color={color}
      variant="outlined"
      icon={n >= 0 ? <TrendingUpIcon sx={{ fontSize: 13 }} /> : <TrendingDownIcon sx={{ fontSize: 13 }} />}
      label={`${n > 0 ? '+' : ''}${n}%`}
      sx={{
        fontWeight: 800,
        height: 20,
        bgcolor: 'background.paper',
        '& .MuiChip-label': { px: 0.5, fontSize: 10.5 },
        '& .MuiChip-icon': { ml: 0.5, mr: -0.25 },
        ...(compact ? { fontSize: 10 } : {}),
      }}
    />
  );
}

export function SurfaceCard({ title, subtitle, action, children, sx, icon }) {
  return (
    <Paper
      className="animate-fade-in"
      elevation={0}
      sx={{
        p: { xs: 2, md: 2.5 },
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 1px 2px rgba(16,24,40,.04)',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        ...sx,
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1.5} sx={{ mb: children ? 1.75 : 0 }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          {icon && (
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                bgcolor: (t) => alpha(t.palette.primary.main, 0.08),
                color: 'primary.main',
                '& svg': { fontSize: 19 },
              }}
            >
              {icon}
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={800} noWrap sx={{ fontSize: { xs: 15, sm: 16 }, lineHeight: 1.3 }}>{title}</Typography>
            {subtitle && <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', lineHeight: 1.4 }}>{subtitle}</Typography>}
          </Box>
        </Stack>
        {action}
      </Stack>
      {children && <Divider sx={{ mb: 2, opacity: 0.7 }} />}
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
    </Paper>
  );
}

export function KpiCard({ icon, label, value, hint, color = 'primary', trend, invertTrend, spark, onClick, featured, sx: outerSx }) {
  const theme = useTheme();
  return (
    <Paper
      className="animate-fade-in"
      elevation={0}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      sx={{
        position: 'relative',
        p: { xs: 1.5, md: featured ? 2.25 : 1.75 },
        borderRadius: 3,
        height: '100%',
        minWidth: 0,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 1px 2px rgba(16,24,40,.04)',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform .2s ease, box-shadow .2s ease, border-color .2s ease',
        '&:before': {
          content: '""',
          position: 'absolute',
          insetInlineStart: 0,
          top: 0,
          bottom: 0,
          width: 3,
          bgcolor: `${color}.main`,
          opacity: featured ? 0.9 : 0.55,
        },
        '&:hover': onClick ? { transform: 'translateY(-2px)', borderColor: `${color}.main`, boxShadow: '0 16px 32px -24px rgba(15,23,42,.6)' } : undefined,
        '&:focus-visible': onClick ? { outline: '2px solid', outlineColor: `${color}.main` } : undefined,
        ...outerSx,
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Typography
          variant="caption"
          color="text.secondary"
          fontWeight={700}
          noWrap
          sx={{ fontSize: { xs: 11, md: 11.5 }, letterSpacing: 0.2, pt: 0.25 }}
        >
          {label}
        </Typography>
        <Box
          sx={{
            width: 30,
            height: 30,
            borderRadius: 1.75,
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            bgcolor: alpha(theme.palette[color].main, 0.1),
            color: `${color}.main`,
            '& svg': { fontSize: 17 },
          }}
        >
          {icon}
        </Box>
      </Stack>
      <Stack direction="row" alignItems="baseline" spacing={0.75} sx={{ mt: featured ? 1 : 0.75, minWidth: 0 }}>
        <Typography
          variant="h5"
          fontWeight={900}
          noWrap
          title={String(value)}
          sx={{
            fontSize: featured ? { xs: 26, md: 30 } : { xs: 20, md: 22 },
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '-0.3px',
          }}
        >
          {value}
        </Typography>
        {trend !== undefined && <TrendChip value={trend} invert={invertTrend} compact />}
      </Stack>
      {hint && (
        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.25, fontSize: 11 }}>
          {hint}
        </Typography>
      )}
      {spark && (
        <Box sx={{ mt: 1, mx: -0.25, opacity: 0.9 }}>
          <Sparkline values={spark} color={theme.palette[color].main} height={featured ? 34 : 26} />
        </Box>
      )}
    </Paper>
  );
}
