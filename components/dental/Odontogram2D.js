import { useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { archRows, childTeeth, dentalRecordTime, FINDINGS } from '@/lib/dental';

// Five-surface odontogram: outer trapezoids are B/L (top/bottom, flipped for the lower jaw)
// and M/D (towards/away from the midline); the centre is O (posterior) or I (anterior).
const polys = ['0,0 40,0 28,12 12,12', '12,28 28,28 40,40 0,40', '0,0 12,12 12,28 0,40', '28,12 40,0 40,40 28,28', '12,12 28,12 28,28 12,28'];

// Findings that mark the whole tooth instead of colouring its surfaces.
const STRUCTURAL = ['missing', 'implant', 'crown', 'root canal', 'bridge', 'veneer'];

export default function Odontogram2D({ records = [], states = {}, selected, selectedSurfaces = [], onSelect, onToggleSurface, quick = false, marked = {} }) {
  const [primary, setPrimary] = useState(childTeeth.includes(selected));
  const { upper, lower } = archRows(primary);

  function surfaceColors(tooth) {
    const out = {};
    const rows = records
      .filter((r) => r.kind === 'chart' && String(r.tooth) === tooth)
      .sort((a, b) => dentalRecordTime(a) - dentalRecordTime(b));
    for (const row of rows) {
      const color = FINDINGS[row.finding]?.color;
      const surfaces = row.surfaces?.length ? row.surfaces : null;
      if (!color || !surfaces) continue;
      if (row.finding === 'sound') surfaces.forEach((s) => { out[s] = 'white'; });
      else if (!STRUCTURAL.includes(row.finding)) surfaces.forEach((s) => { out[s] = color; });
    }
    return out;
  }

  function toothCell(n) {
    const upperJaw = '1256'.includes(n[0]);
    const mesialRight = '1458'.includes(n[0]);
    const codes = [upperJaw ? 'B' : 'L', upperJaw ? 'L' : 'B', mesialRight ? 'D' : 'M', mesialRight ? 'M' : 'D', Number(n[1]) <= 3 ? 'I' : 'O'];
    const colors = surfaceColors(n);
    const state = states[n] || {};
    const finding = state.finding;
    const whole = finding && finding !== 'sound' && !STRUCTURAL.includes(finding) && !state.surfaces?.length ? FINDINGS[finding]?.color : null;
    const fill = (code) => (n === selected && selectedSurfaces.includes(code) ? '#93c5fd' : colors[code] || whole || 'white');
    const title = finding ? 'سن ' + n + ' • ' + (FINDINGS[finding]?.label || finding) : 'سن ' + n;
    return <Box key={n} sx={{ textAlign: 'center', minWidth: 32, bgcolor: n === selected ? '#dbeafe' : undefined, borderRadius: 1 }}>
      <Button size="small" aria-label={'سن ' + n} aria-pressed={n === selected} onClick={() => onSelect(n)} title={title} sx={{ minWidth: 30, color: marked[n] ? 'success.main' : FINDINGS[finding]?.color, fontWeight: 800 }}>{n}</Button>
      {!quick && <svg viewBox="-1 -1 42 42" style={{ width: '100%', display: 'block' }} role="group" aria-label={title}>
        {codes.map((code, i) => {
          const pick = () => {
            if (n !== selected) onSelect(n);
            onToggleSurface?.(code, n !== selected);
          };
          return <polygon key={code} points={polys[i]} fill={fill(code)} stroke="#94a3b8" strokeWidth="1" role="button" tabIndex={0} aria-label={n + ' ' + code} aria-pressed={n === selected && selectedSurfaces.includes(code)} onClick={pick} onKeyDown={e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); pick(); } }} style={{ cursor: 'pointer' }}><title>{n + ' ' + code}</title></polygon>;
        })}
        {finding === 'missing' && <path d="M2 2L38 38M2 38L38 2" stroke="#334155" strokeWidth="2" pointerEvents="none" />}
        {['crown', 'bridge', 'veneer'].includes(finding) && <rect x="1" y="1" width="38" height="38" rx="5" fill="none" stroke={FINDINGS[finding].color} strokeWidth="3" pointerEvents="none" />}
        {finding === 'implant' && <circle cx="20" cy="20" r="17" fill="none" stroke={FINDINGS.implant.color} strokeWidth="3" pointerEvents="none" />}
        {finding === 'root canal' && <line x1="20" y1="2" x2="20" y2="38" stroke={FINDINGS['root canal'].color} strokeWidth="3" pointerEvents="none" />}
        {n === selected && <rect x="-.5" y="-.5" width="41" height="41" rx="4" fill="none" stroke="#2563eb" strokeWidth="1.5" pointerEvents="none" />}
      </svg>}
    </Box>;
  }

  return <Stack spacing={1}>
    <Stack direction="row" gap={1}>{['دائمة', 'لبنية'].map((label, i) => <Button key={label} size="small" variant={primary === !!i ? 'contained' : 'outlined'} onClick={() => { setPrimary(!!i); onSelect(''); }}>{label}</Button>)}</Stack>
    <Box dir="ltr" sx={{ overflowX: 'auto', py: 1 }}>{[upper, lower].map((row, i) => <Box key={i} sx={{ display: 'grid', gridTemplateColumns: 'repeat(' + row.length + ', minmax(32px, 1fr))', gap: .5, mb: 1 }}>{row.map(toothCell)}</Box>)}</Box>
    {!quick && <Typography variant="caption">اختر سطح السن • B شدقي • L لساني • M أنسي • D وحشي • O/I إطباقي أو قاطع</Typography>}
  </Stack>;
}
