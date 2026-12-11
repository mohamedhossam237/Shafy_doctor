import { useState } from 'react';
import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { PERIO_SITES, todayKey } from '@/lib/dental';

function Sites({ date, existing, onSave, busy }) {
  const [sites, setSites] = useState(() => Object.fromEntries(PERIO_SITES.map(s => {
    const r = existing.find(x => x.site === s);
    return [s, { depth:String(r?.depth ?? ''), recession:String(r?.recession ?? ''), bleeding:r?.bleeding || '' }];
  })));
  function update(site,field,value) { setSites({...sites,[site]:{...sites[site],[field]:value}}); }
  return <Stack component="form" spacing={1.5} onSubmit={e => { e.preventDefault(); onSave({date,sites,existing}); }}>
    {PERIO_SITES.map(site => { const v = sites[site];
      return <Stack key={site} direction="row" spacing={1} alignItems="center">
        <Typography sx={{minWidth:28}}>{site}</Typography>
        {['depth','recession'].map(key => <TextField key={key} fullWidth size="small" type="number" inputProps={{min:0,max:99}} label={key === 'depth' ? 'عمق الجيب (مم)' : 'الانحسار (مم)'} value={v[key]} onChange={e => update(site,key,e.target.value)} />)}
        <TextField select fullWidth size="small" label="نزيف" value={v.bleeding} onChange={e => update(site,'bleeding',e.target.value)}>{[['','—'],['yes','نعم'],['no','لا']].map(([k,l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
      </Stack>;
    })}
    <Button disabled={busy || !date || (!existing.length && !Object.values(sites).some(v => v.depth || v.recession || v.bleeding === 'yes'))} type="submit" variant="contained">حفظ القياسات</Button>
  </Stack>;
}
export default function PeriodontalEntry({ rows, tooth, initialDate, onSave, busy }) {
  const [date,setDate] = useState(() => initialDate || todayKey());
  const exams = rows.filter(r => r.kind === 'periodontal' && String(r.tooth) === tooth);
  const existing = exams.filter(r => r.date === date);
  return <Stack spacing={2}><TextField type="date" label="تاريخ الفحص" InputLabelProps={{shrink:true}} value={date} onChange={e => setDate(e.target.value)} />
    <Stack direction="row" flexWrap="wrap">{Array.from(new Set(exams.map(r => r.date))).sort().reverse().map(d => <Button key={d} onClick={() => setDate(d)}>{d}</Button>)}</Stack>
    <Sites key={tooth + date} date={date} existing={existing} onSave={onSave} busy={busy}/>
  </Stack>;
}
