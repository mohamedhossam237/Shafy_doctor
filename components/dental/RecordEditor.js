import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { allTeeth, DENTAL_MODULES, SURFACES, todayKey } from '@/lib/dental';

export default function RecordEditor({ kind, record, defaults, onClose, onSave, onDelete }) {
  const mod = DENTAL_MODULES[kind];
  const [values, setValues] = useState(() => Object.fromEntries(mod.fields.map(f => [f.key, record?.[f.key] ?? defaults?.[f.key] ?? f.default ?? (f.type === 'date' ? todayKey() : f.type === 'surfaces' ? [] : '')])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(mod.fields.map(f => [f.key, f.type === 'number' && values[f.key] !== '' ? Number(values[f.key]) : values[f.key]]));
    await run(() => onSave(data));
  }
  async function run(action) {
    setBusy(true);
    try { await action(); onClose(); } catch (err) { setError(err.message); setBusy(false); }
  }
  return <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : onClose} dir="rtl">
    <form onSubmit={submit}><DialogTitle>{record ? 'تعديل' : 'إضافة'} {mod.singular}</DialogTitle>
    <DialogContent><Stack spacing={2} pt={1}>
      {error && <Alert severity="error">{error}</Alert>}
      {mod.fields.map(f => {
        const options = f.type === 'tooth' ? allTeeth.map(t => ({value:t,label:t})) : f.type === 'surfaces' ? SURFACES : f.options;
        return <TextField key={f.key} label={f.label} required={!f.optional} select={!!options} multiline={f.type === 'textarea'} type={['date','number'].includes(f.type) ? f.type : 'text'} inputProps={f.type === 'number' ? {min:0,step:f.key === 'quantity' ? 1 : 'any'} : undefined} InputLabelProps={{ shrink:true }} SelectProps={{ multiple:f.type === 'surfaces' }} value={values[f.key]} onChange={e => setValues({...values,[f.key]:e.target.value})}>
          {options && f.optional && f.type !== 'surfaces' && <MenuItem value="">—</MenuItem>}{options?.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
        </TextField>;
      })}
    </Stack></DialogContent><DialogActions>
      {record && <Button color="error" disabled={busy} onClick={() => { if (window.confirm('حذف ' + mod.singular + '؟')) run(onDelete); }}>حذف</Button>}
      <Button disabled={busy} onClick={onClose}>إلغاء</Button><Button variant="contained" type="submit" disabled={busy}>حفظ</Button>
    </DialogActions></form></Dialog>;
}
