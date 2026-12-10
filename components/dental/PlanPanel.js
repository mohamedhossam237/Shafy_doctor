import { useState } from 'react';
import { Alert, Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { allTeeth, DENTAL_MODULES, doctorProcedures, FINDINGS, labelOf, planFinance, toothStates } from '@/lib/dental';
import { askShafy } from '@/lib/clinic/server';
import { planItems, printQuote, quoteText } from './quote';

export default function PlanPanel({ records, doctor, patient, patientName, presentation, focus, onFocus, edit, save, run, busy }) {
  const fin = planFinance(records);
  const items = planItems(records);
  const [draft,setDraft] = useState(null);
  const [summary,setSummary] = useState('');
  const [explanation,setExplanation] = useState('');
  const quote = { records, patientName, doctorName:doctor?.name_ar || doctor?.name, clinicName:doctor?.clinics?.[0]?.name_ar };
  function whatsapp(text) {
    let phone = String(patient?.phone || patient?.mobile || '').replace(/\D/g,'');
    if (/^01\d{9}$/.test(phone)) phone = '20' + phone.slice(1);
    if (phone.startsWith('00')) phone = phone.slice(2);
    window.open('https://api.whatsapp.com/send?' + new URLSearchParams({ ...(phone ? {phone} : {}), text }), '_blank','noopener,noreferrer');
  }
  async function suggest() {
    setDraft(null); setSummary('');
    const chart = Object.values(toothStates(records)).map(({tooth,finding,surfaces}) => ({tooth,finding:FINDINGS[finding]?.label || finding,surfaces}));
    const perio = records.filter(r => r.kind === 'periodontal' && Number(r.depth) >= 4).map(({tooth,site,depth}) => ({tooth,site,depth}));
    const { age, conditions, allergies, medications } = patient || {};
    const res = await askShafy({ message:JSON.stringify({ chart, perio, age, conditions, allergies, medications, prices:doctorProcedures(doctor) }), temperature:.2, systemExtras:['Propose a phased dental treatment plan in Arabic for clinician review using only recorded findings. Use doctor prices when matched, otherwise zero. Return only JSON {"summary":"", "items":[{"tooth":"","procedure":"","phase":"","estimate":0,"reason":""}]}. Maximum 12 items.'] });
    if (!res.success) throw new Error(res.error);
    const data = JSON.parse(res.text.replace(/```(?:json)?/gi,'').trim());
    if (!Array.isArray(data.items)) throw new Error('تعذر قراءة اقتراح الخطة');
    setSummary(String(data.summary || ''));
    setDraft(data.items.filter(it => typeof it?.procedure === 'string' && it.procedure.trim()).slice(0,12).map(it => ({ procedure:it.procedure, tooth:allTeeth.includes(String(it.tooth)) ? String(it.tooth) : '', phase:String(it.phase || ''), estimate:Number.isFinite(Number(it.estimate)) ? Math.max(0,Number(it.estimate)) : 0, status:'proposed', notes:String(it.reason || '') })));
  }
  async function explain() {
    const res = await askShafy({message:quoteText(quote),systemExtras:['Explain this recorded dental plan in simple Egyptian Arabic for the patient in 120 words or fewer. Include the total estimate. Do not invent findings.']});
    if (!res.success) throw new Error(res.error);
    setExplanation(res.text);
  }
  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(290px, 350px) minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
    <Paper variant="outlined" sx={{p:2}}><Stack spacing={1.5}>
      <Stack direction="row" gap={4} flexWrap="wrap">{[['الإجمالي',fin.total],['المدفوع',fin.paid],['المتبقي',fin.remaining]].map(([key,n]) => <div key={key}><Typography color="text.secondary" variant="caption">{key}</Typography><Typography fontWeight={700}>{n.toLocaleString()} ج.م</Typography></div>)}</Stack>
      <LinearProgress variant="determinate" value={fin.count ? fin.completed * 100 / fin.count : 0}/><Typography variant="caption">اكتمل {fin.completed} من {fin.count} بنود</Typography>
      <Stack direction="row" gap={1} flexWrap="wrap">
        {!presentation && <Button onClick={() => edit('payments')}>تسجيل دفعة</Button>}
        <Button onClick={() => whatsapp(quoteText(quote))}>عرض السعر عبر واتساب</Button><Button onClick={() => run(() => printQuote(quote))}>طباعة / حفظ PDF</Button>
      </Stack>
      {!presentation && records.filter(r => r.kind === 'payments').map(r => <Button key={r.id} onClick={() => edit('payments',r)}>{DENTAL_MODULES.payments.title_of(r)} • {r.date}</Button>)}
    </Stack></Paper>
    <Stack spacing={2}>
    {presentation ? <>
      {!items.length && <Typography>لا توجد بنود في خطة العلاج.</Typography>}
      {Array.from(new Set(items.map(r => r.phase || 'الخطة'))).map(phase => <Stack spacing={1} key={phase}><Typography variant="h6">{phase}</Typography>
        {items.filter(r => (r.phase || 'الخطة') === phase).map(r => <Button key={r.id} variant={focus && focus === r.tooth ? 'contained' : 'outlined'} onClick={() => onFocus(r.tooth || '')}>{r.procedure} {r.tooth} • {r.estimate || 0} ج.م • {labelOf('plans','status',r.status)} {r.notes && ' — ' + r.notes}</Button>)}
      </Stack>)}
      {items.some(r => r.status === 'proposed') && <Button disabled={busy} variant="contained" onClick={() => run(async () => { for (const r of items.filter(x => x.status === 'proposed')) await save('plans',{status:'accepted'},r.id); })}>تسجيل موافقة المريض على البنود المقترحة</Button>}
    </> : <>
      <Stack direction="row" gap={1} flexWrap="wrap"><Button disabled={busy} onClick={() => run(suggest)}>اقتراح خطة بالذكاء الاصطناعي</Button><Button disabled={busy || !items.length} onClick={() => run(explain)}>شرح الخطة للمريض</Button></Stack>
      {draft && <Alert severity="info"><Typography>{summary}</Typography>{draft.map((r,i) => <Typography key={i}>{r.phase} • {r.procedure} {r.tooth} • {r.estimate} ج.م • {r.notes}</Typography>)}
        {!!draft.length && <Button disabled={busy} onClick={() => run(async () => { for (const r of draft) { await save('plans',r); setDraft(current => current.filter(item => item !== r)); } setDraft(null); })}>إضافة البنود المقترحة بعد المراجعة</Button>}</Alert>}
      {explanation && <Alert severity="info"><Typography whiteSpace="pre-line">{explanation}</Typography><Button onClick={() => whatsapp(explanation)}>مشاركة الشرح عبر واتساب</Button></Alert>}
    </>}
    </Stack>
  </Box>;
}
