'use client';

// Tiny dependency-free SVG/CSS charts for the clinic dashboard.
// Recharts is intentionally avoided here: the dashboard is the most visited
// report page, and a ~330 kB chart bundle would hurt first paint.
import * as React from 'react';
import { Box, Stack, Typography, useTheme } from '@mui/material';

export function Sparkline({ values = [], color = '#1976d2', height = 34 }) {
  const points = values.map((v) => Number(v) || 0);
  if (points.length < 2) return <Box sx={{ height }} />;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = max - min || 1;
  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * 100;
    const y = 30 - ((v - min) / span) * 26;
    return [x, y];
  });
  const line = coords.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L100,32 L0,32 Z`;
  return (
    <Box component="svg" viewBox="0 0 100 32" preserveAspectRatio="none" sx={{ width: '100%', height, display: 'block' }} aria-hidden>
      <path d={area} fill={color} opacity={0.14} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </Box>
  );
}

export function MiniBars({ values = [], color = '#1976d2', height = 46, highlightLast = true }) {
  const max = Math.max(...values.map((v) => Number(v) || 0), 1);
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height, width: '100%' }} aria-hidden>
      {values.map((value, index) => {
        const v = Number(value) || 0;
        const active = highlightLast && index === values.length - 1;
        return (
          <Box
            key={index}
            title={String(v)}
            sx={{
              flex: 1,
              minWidth: 2,
              height: `${Math.max(4, (v / max) * 100)}%`,
              borderRadius: '2px 2px 0 0',
              bgcolor: active ? color : `${color}55`,
              transition: 'height .3s ease',
            }}
          />
        );
      })}
    </Box>
  );
}

export function FunnelBars({ steps = [], rtl = true, dropLabels = true }) {
  const top = steps[0]?.value || 0;
  const theme = useTheme();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {steps.map((step, index) => {
        const ratio = top ? step.value / top : 0;
        const rate = top ? Math.round((step.value / top) * 100) : 0;
        const before = index > 0 ? steps[index - 1] : null;
        const drop = before ? Math.max(0, before.value - step.value) : 0;
        const dropPct = before && before.value ? Math.round((drop / before.value) * 100) : 0;
        return (
          <Box key={step.key || step.label}>
            <Stack direction={rtl ? 'row-reverse' : 'row'} justifyContent="space-between" alignItems="baseline" spacing={1}>
              <Typography variant="body2" fontWeight={800} noWrap>{step.label}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                <Box component="span" sx={{ fontWeight: 800, color: 'text.primary' }}>{step.value.toLocaleString('en-US')}</Box>
                {` · ${rate}%`}
              </Typography>
            </Stack>
            <Box sx={{ height: 10, borderRadius: 999, bgcolor: theme.palette.action.hover, overflow: 'hidden', display: 'flex', justifyContent: rtl ? 'flex-end' : 'flex-start', mt: 0.5 }}>
              <Box sx={{ width: `${Math.max(ratio * 100, step.value ? 3 : 0)}%`, height: '100%', borderRadius: 999, bgcolor: step.color, transition: 'width .4s ease' }} />
            </Box>
            {dropLabels && before && (
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  mt: 0.25,
                  fontSize: 11,
                  fontWeight: 700,
                  color: dropPct >= 20 ? 'error.main' : dropPct > 0 ? 'warning.main' : 'success.main',
                  textAlign: rtl ? 'right' : 'left',
                }}
              >
                {drop > 0
                  ? `${rtl ? 'تسريب' : 'leak'} −${drop.toLocaleString('en-US')} (${dropPct}%)`
                  : (rtl ? 'لا يوجد تسريب' : 'no leak')}
              </Typography>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export function Heatmap({ matrix = [], hours = [], dayLabels = [], rtl = true, onCellClick, lessLabel = 'أقل', moreLabel = 'أكثر' }) {
  const max = Math.max(1, ...matrix.flat().map((n) => Number(n) || 0));
  const order = rtl ? [...matrix.keys()].reverse() : [...matrix.keys()];
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: { xs: 520, sm: 420 } }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: `56px repeat(${hours.length}, 1fr)`, gap: '3px', alignItems: 'center' }}>
        <Box />
        {hours.map((hour) => (
          <Typography key={hour} variant="caption" color="text.secondary" align="center" sx={{ fontSize: 10 }}>
            {hour}
          </Typography>
        ))}
      </Box>
      {order.map((dayIndex) => (
        <Box key={dayIndex} sx={{ display: 'grid', gridTemplateColumns: `56px repeat(${hours.length}, 1fr)`, gap: '3px', alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11, fontWeight: 600 }}>
            {dayLabels[dayIndex]}
          </Typography>
          {hours.map((hour, hourIndex) => {
            const value = Number(matrix[dayIndex]?.[hourIndex]) || 0;
            const alpha = value ? 0.12 + (value / max) * 0.78 : 0.04;
            return (
              <Box
                key={hour}
                component={onCellClick ? 'button' : 'div'}
                type={onCellClick ? 'button' : undefined}
                onClick={onCellClick ? () => onCellClick({ dayIndex, hour, value }) : undefined}
                aria-label={onCellClick ? `${dayLabels[dayIndex]} ${hour}:00 — ${value}` : undefined}
                title={`${dayLabels[dayIndex]} ${hour}:00 — ${value}`}
                sx={{
                  height: 22,
                  p: 0,
                  border: 0,
                  borderRadius: '3px',
                  bgcolor: value ? `rgba(25, 118, 210, ${alpha})` : 'action.hover',
                  cursor: onCellClick ? 'pointer' : 'default',
                  transition: 'transform .15s ease, background-color .2s ease',
                  '&:hover': { transform: 'scale(1.12)', outline: '1px solid', outlineColor: 'primary.main', zIndex: 1 },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
                }}
              />
            );
          })}
        </Box>
      ))}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, justifyContent: rtl ? 'flex-start' : 'flex-end', mt: 0.5 }}>
        <Typography variant="caption" color="text.secondary">{lessLabel}</Typography>
        {[0.08, 0.25, 0.45, 0.65, 0.85].map((alpha) => (
          <Box key={alpha} sx={{ width: 14, height: 10, borderRadius: 0.5, bgcolor: `rgba(25, 118, 210, ${alpha})` }} />
        ))}
        <Typography variant="caption" color="text.secondary">{moreLabel}</Typography>
      </Box>
    </Box>
  );
}

/**
 * Two-series column chart (e.g. this month vs last month) without a chart lib.
 */
export function DualBars({ series = [], colorA = '#1976d2', colorB = '#b0bec5', height = 120, labels = [] }) {
  const max = Math.max(1, ...series.flatMap((group) => group.values.map((v) => Number(v) || 0)));
  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1.5, height, px: 0.5 }}>
        {series.map((group) => (
          <Box key={group.key} sx={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '4px', height: '100%' }}>
            {group.values.map((value, index) => (
              <Box
                key={index}
                title={`${group.label || ''} ${index === 0 ? 'A' : 'B'}: ${value}`}
                sx={{
                  width: '38%',
                  maxWidth: 34,
                  height: `${Math.max(3, ((Number(value) || 0) / max) * 100)}%`,
                  borderRadius: '4px 4px 0 0',
                  bgcolor: index === 0 ? colorA : colorB,
                  transition: 'height .3s ease',
                }}
              />
            ))}
          </Box>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, mt: 0.75 }}>
        {series.map((group) => (
          <Typography key={group.key} variant="caption" color="text.secondary" align="center" sx={{ flex: 1 }} noWrap>
            {group.label}
          </Typography>
        ))}
      </Box>
      {labels.length > 0 && (
        <Stack direction="row" spacing={1.5} justifyContent="center" sx={{ mt: 0.5 }}>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: 0.5, bgcolor: colorA }} />
            <Typography variant="caption" color="text.secondary">{labels[0]}</Typography>
          </Stack>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Box sx={{ width: 8, height: 8, borderRadius: 0.5, bgcolor: colorB }} />
            <Typography variant="caption" color="text.secondary">{labels[1]}</Typography>
          </Stack>
        </Stack>
      )}
    </Box>
  );
}

export function Donut({ segments = [], size = 148, thickness = 16, centerLabel = '', centerValue = '' }) {
  const total = segments.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} stroke="#eef2f6" />
        {total > 0 && segments.map((segment) => {
          const value = Number(segment.value) || 0;
          if (!value) return null;
          const length = (value / total) * circumference;
          const dash = `${Math.max(length - 2, 0)} ${circumference - Math.max(length - 2, 0)}`;
          const element = (
            <circle
              key={segment.key || segment.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              strokeWidth={thickness}
              stroke={segment.color}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          );
          offset += length;
          return element;
        })}
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <Box>
          <Typography variant="h6" fontWeight={900} lineHeight={1.1}>{centerValue}</Typography>
          <Typography variant="caption" color="text.secondary">{centerLabel}</Typography>
        </Box>
      </Box>
    </Box>
  );
}

export function ProgressRing({ value = 0, size = 120, thickness = 12, color = '#1976d2', label = '' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness} stroke="#eef2f6" />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={thickness}
          stroke={color} strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
        />
      </svg>
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <Box>
          <Typography variant="h6" fontWeight={900} lineHeight={1.1}>{Math.round(clamped)}%</Typography>
          {label && <Typography variant="caption" color="text.secondary">{label}</Typography>}
        </Box>
      </Box>
    </Box>
  );
}
