import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import Odontogram2D from './Odontogram2D';
import { ANESTHETICS, anestheticDose, POST_OP, doctorProcedures, labelOf, todayKey, toothStates } from '@/lib/dental';
import DentalQuickFindings from './DentalQuickFindings';
import { deleteDentalRecord, saveDentalRecord } from '@/lib/dentalRecords';

export default function DentalVisitPanel({ doctor, doctorUid, patient, patientId, appointment, rows, onProceduresChange, isArabic }) {
  const t = (ar, en) => isArabic ? ar : en;
  const [tooth, setTooth] = useState(appointment.tooth || '');
  const [surfaces, setSurfaces] = useState([]);
  const [procedureKey, setProcedureKey] = useState(appointment.procedureKey || '');
  const [draft, setDraft] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const procedures = useMemo(() => doctorProcedures(doctor), [doctor]);
  const states = useMemo(() => toothStates(rows), [rows]);
  const performed = rows.filter(r => r.kind === 'performed' && r.appointmentId === appointment.id);
  const visit = rows.find(r => r.kind === 'visit' && r.appointmentId === appointment.id);
  const plan = rows.find(r => r.kind === 'plans' && r.id === appointment.planItemId);
  const form = { anesthetic: '', cartridges: '', consent: false, ...visit, ...draft };
  const common = { doctorUid, patientId, patientName: patient.name || appointment.patientName || '', appointmentId: appointment.id };
  const save = (kind, data, id) => saveDentalRecord({ ...common, kind, id, data });
  const run = async action => {
    setBusy(true); setError('');
    try { await action(); } catch (err) { setError(err.message || t('تعذر الحفظ', 'Could not save')); }
    finally { setBusy(false); }
  };
  const selectTooth = value => { setTooth(value); setSurfaces([]); };
  const proc = procedures.find(p => p.key === procedureKey);
  const addProcedure = () => run(async () => {
    const fee = proc.key === appointment.procedureKey && tooth === (appointment.tooth || '') ?
      (appointment.doctorPrice ?? (appointment.sessionNumber > 1 ? 0 : proc.price)) : proc.price;
    const pendingPlan = rows.find(r => r.kind === 'plans' && ['accepted', 'in progress', 'proposed'].includes(r.status) &&
      (r.procedureKey === procedureKey || r.procedure === proc.label) && String(r.tooth || '') === String(tooth || ''));
    await save('performed', { procedure: proc.label, procedureKey, tooth, date: todayKey(), fee: Number(fee || 0), quantity: 1, notes: '' });
    const planLabel = [pendingPlan?.procedure, pendingPlan?.tooth].filter(Boolean).join(' • ');
    if (pendingPlan && window.confirm(t(`تعلّم "${planLabel}" إنه خلص في خطة العلاج؟`, `Mark "${planLabel}" as completed in the treatment plan?`))) {
      await saveDentalRecord({ ...common, appointmentId: undefined, kind: 'plans', id: pendingPlan.id, data: { status: 'completed' } });
    }
    onProceduresChange();
    setProcedureKey('');
  });
  const linkedPlans = rows.filter(r => r.kind === 'plans' && ['accepted','in progress','proposed'].includes(r.status) &&
    performed.some(done => (r.procedureKey === done.procedureKey || r.procedure === done.procedure) && String(r.tooth || '') === String(done.tooth || '')));
  const reviewPlans = plan ? [plan,...linkedPlans.filter(r => r.id !== plan.id)] : linkedPlans;
  const sessionFor = row => row.procedureKey === appointment.procedureKey && String(row.tooth || '') === String(appointment.tooth || '') ? Number(appointment.sessionNumber) || 1 : 1;
  const postOpProcedures = [...new Set(performed.map(r=>r.procedureKey))].map(key=>procedures.find(p=>p.key===key)).filter(p=>p?.postOp);
  const dose = anestheticDose(form.anesthetic || ANESTHETICS[0].key, patient.weight, Number(form.cartridges) || 0);
  const draftInstructions = p => {
    const intro = [patient.name || appointment.patientName, p.label].filter(Boolean).join(' · ');
    const postOp = POST_OP[p.postOp];
    const body = isArabic && postOp
      ? postOp.text
      : ['extraction','surgery'].includes(p.postOp)
        ? t('تجنب المضمضة والبصق أول ٢٤ ساعة بعد الخلع. اتصل بالعيادة إذا استمر النزف.','Avoid rinsing and spitting for the first 24 hours after extraction. Contact the clinic if bleeding persists.')
        : t('يرجى اتباع تعليمات زيارة اليوم والتواصل مع العيادة إذا ظهرت أعراض جديدة أو متزايدة.','Follow the instructions from today’s visit and contact the clinic about new or worsening symptoms.');
    const signature = isArabic ? (doctor?.name_ar ? `د. ${doctor.name_ar}` : '') : (doctor?.name_en ? `Dr. ${doctor.name_en}` : '');
    setMessage([intro, body, signature].filter(Boolean).join('\n\n'));
  };
  const phone = String(patient.phone || patient.mobile || appointment.patientPhone || '').replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^01(?=\d{9}$)/, '201');
  return <Paper variant="outlined" sx={{ p: 2.5 }}><Stack spacing={2}>
    <Typography variant="h6">{t('زيارة الأسنان', 'Dental visit')}</Typography>
    <Button component={Link} href={{pathname:'/dental/chart',query:{patientId,tab:'chart',lang:isArabic?'ar':'en'}}}>{t('فتح مخطط الأسنان', 'Open patient chart')}</Button>
    {error && <Alert severity="error">{error}</Alert>}
    <Odontogram2D records={rows} states={states} selected={tooth} selectedSurfaces={surfaces} onSelect={selectTooth}
      onToggleSurface={(code, reset) => setSurfaces(prev => reset ? [code] : prev.includes(code) ? prev.filter(x => x !== code) : [...prev,code])} />
    {tooth && <DentalQuickFindings
      tooth={tooth}
      surfaces={surfaces}
      isArabic={isArabic}
      busy={busy}
      onRecord={(finding, nextSurfaces) => run(() => save('chart', { tooth, finding, surfaces: nextSurfaces, notes: '' }))}
    />}
    <TextField select label={t('الإجراء المنفذ', 'Performed procedure')} value={procedureKey} onChange={e => setProcedureKey(e.target.value)}>
      <MenuItem value="">—</MenuItem>{procedures.map(p => <MenuItem key={p.key} value={p.key}>{p.label}</MenuItem>)}
    </TextField>
    <Button disabled={!proc || busy} onClick={addProcedure}>{t('سجل الإجراء', 'Record procedure')} {tooth}</Button>
    {performed.map(row => <Stack key={row.id} direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Typography>{row.procedure} {row.tooth} · {row.fee}</Typography>
      <Button disabled={busy} color="error" onClick={() => { if (window.confirm(t('حذف الإجراء؟','Delete this procedure?'))) run(async () => { await deleteDentalRecord({...common,id:row.id}); onProceduresChange(); }); }}>{t('حذف','Delete')}</Button>
      {(procedures.find(p => p.key === row.procedureKey)?.sessions || 1) > sessionFor(row) && <Button component={Link} href={{pathname:'/appointments/new',query:{patientId,procedureKey:row.procedureKey,tooth:row.tooth || '',sessionNumber:sessionFor(row)+1,planItemId:reviewPlans.find(p => (p.procedureKey === row.procedureKey || p.procedure === row.procedure) && String(p.tooth || '') === String(row.tooth || ''))?.id || '',lang:isArabic?'ar':'en'}}}>{t('حجز الجلسة القادمة','Book next session')}</Button>}
    </Stack>)}
    {performed.length > 0 && <Typography>{t('إجمالي الإجراءات','Procedure total')} · {performed.reduce((s,r)=>s+Number(r.fee || 0)*Number(r.quantity ?? 1),0)}</Typography>}
    {reviewPlans.map(plan => <TextField key={plan.id} select label={plan.procedure} value={plan.status} disabled={busy} onChange={e => run(() => saveDentalRecord({...common, appointmentId:undefined, kind:'plans',id:plan.id,data:{status:e.target.value}}))}>
      {Array.from(new Set([plan.status,'in progress','completed'])).map(s=><MenuItem key={s} value={s}>{labelOf('plans','status',s)}</MenuItem>)}
    </TextField>)}
    <Typography variant="subtitle1">{t('التخدير والموافقة','Anesthesia and consent')}</Typography>
    <TextField select label={t('المخدر','Local anesthetic')} value={form.anesthetic} onChange={e=>setDraft({...draft,anesthetic:e.target.value})}>
      <MenuItem value="">—</MenuItem>{ANESTHETICS.map(a=><MenuItem key={a.key} value={a.key}>{a.label}</MenuItem>)}
    </TextField>
    <TextField label={t('عدد الخراطيش','Cartridges used')} type="number" inputProps={{min:0,step:'any'}} value={form.cartridges} onChange={e=>setDraft({...draft,cartridges:e.target.value})}/>
    <Typography variant="body2" color={dose.over ? 'error' : 'text.secondary'} fontWeight={dose.over ? 800 : 600}>
      {dose.weightKnown
        ? t(`الحد الأقصى لوزن ${patient.weight} كجم: ${dose.maxMg} مجم ≈ ${dose.maxCartridges} خرطوشة`, `Maximum for ${patient.weight} kg: ${dose.maxMg} mg ≈ ${dose.maxCartridges} cartridges`)
        : t(`الحد الأقصى المطلق: ${dose.maxMg} مجم (سجّل الوزن لحساب أدق)`, `Absolute maximum: ${dose.maxMg} mg (record weight for a precise limit)`)}
      {dose.usedMg ? t(` · المستخدم ${dose.usedMg} مجم`, ` · used ${dose.usedMg} mg`) : ''}
      {dose.over ? t(' — تجاوزت الجرعة القصوى!', ' — maximum dose exceeded!') : ''}
    </Typography>
    <FormControlLabel label={t('المريض وافق بعد شرح الإجراء (موافقة مستنيرة)','Patient consented after the procedure was explained (informed consent)')} control={<Checkbox checked={Boolean(form.consent)} onChange={e=>setDraft({...draft,consent:e.target.checked})}/>}/>
    <Button disabled={busy || !Object.keys(draft).length || Number(form.cartridges)<0 || (Number(form.cartridges)>0 && !form.anesthetic)} onClick={()=>run(async()=>{ await save('visit',{anesthetic:form.anesthetic,cartridges:Number(form.cartridges),consent:form.consent,date:todayKey()},visit?.id); setDraft({}); })}>{t('حفظ','Save anesthesia and consent')}</Button>
    {postOpProcedures.length>0 && <Stack direction="row" flexWrap="wrap" gap={1}>{postOpProcedures.map(p=><Button key={p.key} onClick={()=>draftInstructions(p)}>{t('مسودة تعليمات','Draft instructions')} · {p.label}</Button>)}</Stack>}
    <TextField multiline label={t('تعليمات ما بعد الإجراء','Post-operative instructions')} value={message} onChange={e=>setMessage(e.target.value)}/>
    <Button disabled={!phone || !message.trim()} href={phone && message.trim() ? 'https://wa.me/'+phone+'?text='+encodeURIComponent(message) : undefined} target="_blank" rel="noopener noreferrer">{t('مراجعة الرسالة في واتساب','Review message in WhatsApp')}</Button>
  </Stack></Paper>;
}
