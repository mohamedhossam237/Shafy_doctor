import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { doc, getDoc } from 'firebase/firestore';
import { Alert, Box, Button, Chip, CircularProgress, Container, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';
import { db } from '@/lib/firebase';
import { allTeeth, DENTAL_MODULES, DENTAL_TABS, FINDINGS, labelOf, toothStates } from '@/lib/dental';
import { useDentalRecords, saveDentalRecord, deleteDentalRecord, savePeriodontalSites } from '@/lib/dentalRecords';
import Odontogram2D from './Odontogram2D';
import DentalQuickFindings from './DentalQuickFindings';
import Dental3DViewer from './Dental3DViewer';
import RecordEditor from './RecordEditor';
import PeriodontalEntry from './PeriodontalEntry';
import PlanPanel from './PlanPanel';

function PatientLinks() {
  return <Stack direction="row" gap={1}><Button href="/dental/cases">حالات الأسنان</Button><Button href="/patients">قائمة المرضى</Button></Stack>;
}

export function DentalFile({
  patientId, uid, doctor, embedded = false, presentation = false, presentationAction, appointmentId,
  fallbackPatientName, initialTooth, initialTab = 'chart', initialRecord, addKind,
  tab: routeTab, onTabChange,
}) {
  const [patient, setPatient] = useState(null);
  const [patientError,setPatientError] = useState('');
  const [patientLoading, setPatientLoading] = useState(true);
  const [tooth,setTooth] = useState(() => {
    const value = String(initialRecord?.tooth || initialTooth || '');
    return allTeeth.includes(value) ? value : '';
  });
  const [localTab, setLocalTab] = useState(initialTab);
  const [surfaces,setSurfaces] = useState([]);
  const [view,setView] = useState('2D');
  const [editor,setEditor] = useState(() => {
    if (initialRecord && DENTAL_MODULES[initialRecord.kind]) {
      return { kind: initialRecord.kind, record: initialRecord };
    }
    return addKind && { kind: addKind, defaults: { tooth } };
  });
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const { rows, loading, error:readError } = useDentalRecords({doctorUid:uid,patientId});
  const states = useMemo(() => toothStates(rows),[rows]);
  const tab = routeTab || localTab;

  useEffect(() => {
    let active = true;
    getDoc(doc(db,'patients',patientId)).then(snap => {
      if (!active) return;
      if (snap.exists()) setPatient(snap.data());
      else if (!embedded) setPatientError('تعذر العثور على المريض');
    }).catch(err => {
      if (active && !embedded) setPatientError(err.message);
    }).finally(() => { if (active) setPatientLoading(false); });
    return () => { active = false; };
  }, [patientId, embedded]);

  const patientName = patient?.name || patient?.name_ar || fallbackPatientName || rows[0]?.patientName || '';
  const scope = { doctorUid:uid, patientId, patientName };
  function save(kind,data,id) {
    return saveDentalRecord({...scope,kind,data,id,appointmentId: id ? undefined : appointmentId});
  }
  function changeTab(next) {
    if (onTabChange) onTabChange(next);
    else setLocalTab(next);
  }
  function select(n) { setTooth(n); setSurfaces([]); }
  function toggle(code,reset) {
    if (!code || code === 'R') return;
    setSurfaces(cur => reset ? [code] : cur.includes(code) ? cur.filter(x => x !== code) : [...cur,code]);
  }
  function edit(kind, record = null, defaults = {}) { setEditor({kind,record,defaults}); }
  async function run(fn) {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (err) { setError(err.message || 'تعذر إكمال العملية'); } finally { setBusy(false); }
  }
  function recordCard(r) {
    const mod = DENTAL_MODULES[r.kind];
    return <Paper key={r.id} variant="outlined"><Button fullWidth onClick={() => edit(r.kind,r)} sx={{justifyContent:'space-between',alignItems:'start',textAlign:'start',p:1.5,gap:1}}>
      <Box><Typography fontWeight={700}>{mod.title_of(r)}</Typography><Typography color="text.secondary" variant="body2">{[r.phase,r.date,r.due,r.estimate && r.estimate + ' ج.م',r.surfaces?.join('، '),r.findings || r.reason || r.notes].filter(Boolean).join(' • ')}</Typography></Box>
      {r.status && <Chip size="small" label={labelOf(r.kind,'status',r.status)}/>}
    </Button></Paper>;
  }
  if (patientError || readError) return <>
    <Alert severity="error">{patientError || readError?.message || String(readError)}</Alert>
    {!embedded && <PatientLinks />}
  </>;
  if (patientLoading || loading) return <CircularProgress aria-label="تحميل ملف الأسنان"/>;
  const list = rows.filter(r => r.kind === tab && (tab !== 'chart' || String(r.tooth) === tooth));
  const plan = <PlanPanel records={rows} doctor={doctor} patient={patient} patientName={patientName} presentation={presentation} focus={tooth} onFocus={select} edit={edit} save={save} run={run} busy={busy}/>;
  return <Stack spacing={2}>
    {!embedded && <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1}>
      <div><Typography variant="h5" fontWeight={800}>{presentation ? 'خطة علاجك' : 'ملف الأسنان'}</Typography><Typography>{patientName}</Typography></div>
      {presentationAction}
    </Stack>}
    {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
    {presentation ? <><Dental3DViewer states={states} selected={tooth} focus={tooth} onSelect={select}/>{plan}</> : <>
      <Tabs value={tab === 'periodontal' ? 'chart' : tab} onChange={(_,v) => changeTab(v)} variant="scrollable" scrollButtons="auto">
        {DENTAL_TABS.filter(t => t.key !== 'periodontal').map(t => <Tab key={t.key} value={t.key} label={t.label + (rows.some(r => r.kind === t.key) ? ' (' + rows.filter(r => r.kind === t.key).length + ')' : '')}/>)}
      </Tabs>
      {['chart','periodontal'].includes(tab) ? <Paper variant="outlined" sx={{p:2}}><Stack spacing={2}>
        <Stack direction="row" gap={1} flexWrap="wrap">
          {[['quick','سريع'],['2D','2D'],['3D','3D'],['perio','اللثة']].map(([id,label]) => {
            const active = id === 'perio' ? tab === 'periodontal' : tab === 'chart' && view === id;
            return <Button key={id} variant={active ? 'contained' : 'outlined'} onClick={() => {
              if (id === 'perio') { changeTab('periodontal'); return; }
              if (tab !== 'chart') changeTab('chart');
              setView(id);
            }}>{label}</Button>;
          })}
        </Stack>
        {tab === 'chart' && view === '3D' ? <Dental3DViewer states={states} selected={tooth} onSelect={(n,s) => { if (n !== tooth) select(n); if (n) toggle(s,n !== tooth); }}/> :
          <Odontogram2D selected={tooth} onSelect={select} selectedSurfaces={surfaces} onToggleSurface={toggle} states={tab === 'chart' ? states : {}} records={rows} quick={view === 'quick' || tab === 'periodontal'} marked={tab === 'periodontal' ? Object.fromEntries(rows.filter(r => r.kind === 'periodontal').map(r => [r.tooth,true])) : {}}/>}
        {tab === 'chart' && <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
          {Object.entries(FINDINGS).filter(([key]) => key !== 'sound' && Object.values(states).some(s => s.finding === key)).map(([key, f]) => (
            <Chip key={key} size="small" variant="outlined" label={f.label} sx={{ fontWeight: 700, color: f.color, borderColor: f.color }} />
          ))}
          {!Object.values(states).some(s => s.finding && s.finding !== 'sound') && <Typography variant="body2" color="text.secondary">لا توجد نتائج مسجلة على المخطط بعد — اختر سناً وسجّل النتيجة.</Typography>}
        </Stack>}
        {!tooth ? <Typography>اختر سناً لعرض الفحص أو تسجيل نتيجة.</Typography> : <><Typography variant="h6">السن {tooth}</Typography>
          {tab === 'periodontal' ? <PeriodontalEntry key={tooth} rows={rows} tooth={tooth} initialDate={String(initialRecord?.tooth) === tooth ? initialRecord?.date : undefined} busy={busy} onSave={data => run(async () => { await savePeriodontalSites({...scope,tooth,...data,appointmentId}); setNotice('تم حفظ قياسات اللثة'); })}/> : <>
            <Typography>الأسطح المختارة • {surfaces.join('، ') || 'السن بالكامل'}</Typography>
            <DentalQuickFindings
              tooth={tooth}
              surfaces={surfaces}
              busy={busy}
              onRecord={(finding, nextSurfaces) => run(async () => {
                await save('chart', { tooth, finding, surfaces: nextSurfaces, notes: '' });
                setSurfaces([]);
                setNotice('تم تسجيل ' + (FINDINGS[finding]?.label || finding) + ' للسن ' + tooth);
              })}
            />
            <Stack direction="row" flexWrap="wrap"><Button onClick={() => edit('chart',null,{tooth,surfaces})}>إضافة نتيجة فحص</Button><Button onClick={() => changeTab('periodontal')}>قياسات اللثة</Button><Button onClick={() => edit('plans',null,{tooth})}>إضافة لخطة العلاج</Button></Stack>
            {list.length ? list.map(recordCard) : <Typography>لا توجد نتائج مسجلة لهذا السن.</Typography>}
          </>}
        </>}
      </Stack></Paper> : <>
        {tab === 'plans' && plan}
        <Button variant="contained" onClick={() => edit(tab,null,{tooth})}>إضافة {DENTAL_MODULES[tab].singular}</Button>
        {list.length ? list.map(recordCard) : <Typography>لا توجد سجلات في هذا القسم.</Typography>}
      </>}
    </>}
    {editor && <RecordEditor {...editor} onClose={() => setEditor(null)} onSave={data => save(editor.kind,data,editor.record?.id)} onDelete={() => deleteDentalRecord({...scope,id:editor.record.id})}/>}
  </Stack>;
}

export default function PatientChart({ presentation = false }) {
  const router = useRouter();
  const {loading,isDentist,user,profile,doctorUid} = useAuth();
  const patientId = typeof router.query.patientId === 'string' ? router.query.patientId : '';
  useEffect(() => {
    if (!loading && profile && isDentist === false) router.replace({ pathname: '/profile', query: { lang: router.query.lang === 'en' ? 'en' : 'ar' } });
  }, [loading,profile,isDentist,router]);
  let content;
  if (loading || !router.isReady) content = <CircularProgress aria-label="تحميل"/>;
  else if (!user || !isDentist) content = <Alert severity="warning">هذا القسم مخصص لأطباء الأسنان.</Alert>;
  else if (!patientId) content = <Stack spacing={2}><Typography variant="h5">ملف الأسنان</Typography><Typography>اختر مريضاً من حالات الأسنان أو قائمة المرضى.</Typography><PatientLinks/></Stack>;
  else content = <DentalFile
    key={(doctorUid || user.uid) + ':' + patientId}
    patientId={patientId}
    uid={doctorUid || user.uid}
    doctor={profile}
    presentation={presentation}
    appointmentId={typeof router.query.appointmentId === 'string' ? router.query.appointmentId : undefined}
    initialTooth={router.query.tooth}
    tab={DENTAL_TABS.find(t => t.key === router.query.tab)?.key || 'chart'}
    onTabChange={(tab) => router.replace({ pathname: router.pathname, query: { ...router.query, tab } }, undefined, { shallow: true, scroll: false })}
    presentationAction={<Button variant="outlined" onClick={() => router.push({ pathname: presentation ? '/dental/chart' : '/dental/presentation', query: { ...router.query, patientId } })}>
      {presentation ? 'العودة لملف الأسنان' : 'عرض الخطة للمريض'}
    </Button>}
  />;
  return <AppLayout><Container maxWidth="lg" dir="rtl" sx={{py:3}}>{content}</Container></AppLayout>;
}
