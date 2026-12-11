'use client';
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  Alert, Box, Button, Chip, Dialog, DialogContent, DialogTitle, LinearProgress, Menu, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import DentalToothIcon from '@/components/DentalToothIcon';
import Odontogram2D from './Odontogram2D';
import DentalQuickFindings from './DentalQuickFindings';
import {
  DEFAULT_PROCEDURES, DENTAL_MODULES, FINDINGS, POST_OP, labelOf, planFinance, toothStates,
} from '@/lib/dental';
import { saveDentalRecord, useDentalRecords } from '@/lib/dentalRecords';

const OPEN_PLAN = ['proposed', 'accepted', 'in progress'];
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const DentalFile = dynamic(() => import('./PatientChart').then((mod) => mod.DentalFile), {
  ssr: false,
  loading: () => <LinearProgress />,
});
const DETAIL_SECTIONS = [
  ['chart', 'نتيجة فحص', 'Finding'],
  ['periodontal', 'قياسات اللثة', 'Periodontal measurements'],
  ['imaging', 'أشعة', 'Imaging'],
  ['plans', 'بند في خطة العلاج', 'Treatment-plan item'],
  ['performed', 'إجراء منفّذ', 'Performed procedure'],
  ['labs', 'حالة معمل', 'Lab case'],
  ['referrals', 'تحويل', 'Referral'],
  ['recalls', 'مراجعة دورية', 'Recall'],
  ['payments', 'دفعة', 'Payment'],
];

/**
 * The patient's dental file on any page that is not the chart itself: a compact odontogram,
 * the recorded findings, the treatment plan with its money, and — when `editable` — one-tap
 * findings plus quick plan items so the dentist can add or change the case from the appointment.
 * `onInsert` turns the file into report text for the clinical report / prescription page.
 */
export default function DentalCasePanel({
  patientId, patientName = '', doctorUid, isArabic = true,
  appointmentId, appointment = null, doctor, editable = false, onInsert = null, sx = {},
}) {
  const t = (ar, en) => (isArabic ? ar : en);
  const lang = isArabic ? 'ar' : 'en';
  const { rows, loading, error } = useDentalRecords({ doctorUid, patientId });
  const [tooth, setTooth] = useState(String(appointment?.tooth || ''));
  const [draft, setDraft] = useState({ procedure: '', estimate: '', phase: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [file, setFile] = useState(null);
  const [detailMenu, setDetailMenu] = useState(null);
  const canEditFile = editable && Boolean(appointment && appointmentId && doctorUid);

  const states = useMemo(() => toothStates(rows), [rows]);
  const finance = useMemo(() => planFinance(rows), [rows]);
  const findings = useMemo(() => Object.values(states).filter((row) => row.finding && row.finding !== 'sound'), [states]);
  const openPlans = useMemo(() => rows.filter((row) => row.kind === 'plans' && OPEN_PLAN.includes(row.status)), [rows]);
  const performed = useMemo(() => (
    appointmentId ? rows.filter((row) => row.kind === 'performed' && row.appointmentId === appointmentId) : []
  ), [rows, appointmentId]);
  const details = useMemo(() => {
    if (!canEditFile) return [];
    const periodontalExams = new Set();
    return rows.filter((row) => {
      if (row.appointmentId !== appointmentId) return false;
      if (row.kind !== 'periodontal') return DETAIL_SECTIONS.some(([kind]) => kind === row.kind);
      const exam = JSON.stringify([String(row.tooth), row.date]);
      if (periodontalExams.has(exam)) return false;
      periodontalExams.add(exam);
      return true;
    });
  }, [rows, appointmentId, canEditFile]);
  const progress = finance.count ? Math.round((finance.completed / finance.count) * 100) : 0;
  const chartHref = { pathname: '/dental/chart', query: { patientId, lang, ...(tooth ? { tooth } : {}) } };
  const presentationHref = { pathname: '/dental/presentation', query: { patientId, lang } };

  function addDetail(kind) {
    setDetailMenu(null);
    setFile({ tab: kind === 'payments' ? 'plans' : kind, addKind: kind === 'periodontal' ? undefined : kind });
  }

  function findingsText() {
    return findings
      .map((row) => {
        const label = FINDINGS[row.finding]?.label || row.finding;
        const surfaces = row.surfaces?.length ? ` (${row.surfaces.join('، ')})` : '';
        return t(`السن ${row.tooth}: ${label}${surfaces}`, `Tooth ${row.tooth}: ${row.finding}${surfaces}`);
      })
      .join('، ');
  }

  function planText() {
    const items = openPlans.map((row) => t(
      `- ${row.procedure}${row.tooth ? ` (سن ${row.tooth})` : ''} — ${fmt(row.estimate)} ج.م${row.phase ? ` · ${row.phase}` : ''}`,
      `- ${row.procedure}${row.tooth ? ` (tooth ${row.tooth})` : ''} — ${fmt(row.estimate)} EGP${row.phase ? ` · ${row.phase}` : ''}`,
    ));
    if (!items.length) return '';
    return [t('خطة العلاج:', 'Treatment plan:'), ...items,
      t(`الإجمالي ${fmt(finance.total)} ج.م · المدفوع ${fmt(finance.paid)} · الباقي ${fmt(finance.remaining)}`,
        `Total ${fmt(finance.total)} EGP · paid ${fmt(finance.paid)} · remaining ${fmt(finance.remaining)}`)].join('\n');
  }

  function postOpText() {
    const keys = [...new Set(performed
      .map((row) => DEFAULT_PROCEDURES.find((item) => item.key === row.procedureKey)?.postOp)
      .filter(Boolean))];
    return keys.map((key) => POST_OP[key]?.text).filter(Boolean).join('\n\n');
  }

  async function run(action) {
    if (busy) return;
    setBusy(true); setProblem(''); setNotice('');
    try {
      await action();
    } catch (err) {
      setProblem(err?.message || t('تعذر الحفظ', 'Could not save'));
    } finally {
      setBusy(false);
    }
  }

  const scope = { doctorUid, patientId, patientName };
  const recordFinding = (finding) => run(async () => {
    if (!tooth) return;
    await saveDentalRecord({ ...scope, kind: 'chart', appointmentId, data: { tooth, finding, surfaces: [], notes: '' } });
    setNotice(t(`تم تسجيل ${FINDINGS[finding]?.label || finding} على السن ${tooth}`, `Recorded ${finding} on tooth ${tooth}`));
  });

  const addPlanItem = () => run(async () => {
    if (!draft.procedure.trim()) return;
    await saveDentalRecord({
      ...scope, kind: 'plans', appointmentId,
      data: {
        tooth: tooth || '', procedure: draft.procedure.trim(), phase: draft.phase.trim(),
        estimate: Number(draft.estimate || 0), status: 'proposed', notes: '',
      },
    });
    setDraft({ procedure: '', estimate: '', phase: '' });
    setNotice(t('اتضاف بند لخطة العلاج كمقترح', 'Plan item added as proposed'));
  });

  const setStatus = (row, status) => run(async () => {
    await saveDentalRecord({ ...scope, kind: 'plans', id: row.id, data: { status } });
    setNotice(t(`حالة «${row.procedure}» بقت ${labelOf('plans', 'status', status)}`, `“${row.procedure}” is now ${status}`));
  });

  const insert = (field, text) => {
    if (!text || !onInsert) return;
    onInsert(field, text);
    setNotice(t('اتضاف للتقرير', 'Inserted into the report'));
  };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 4, borderColor: 'primary.light', ...sx }}>
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
          <DentalToothIcon color="primary" />
          <Typography variant="h6" fontWeight={900} sx={{ flex: 1 }}>
            {t('ملف الأسنان', 'Dental file')}
            {patientName ? <Typography component="span" variant="body2" color="text.secondary"> · {patientName}</Typography> : null}
          </Typography>
          {canEditFile ? (
            <Button size="small" variant="outlined" onClick={() => setFile({ tab: 'chart' })}>
              {t('فتح ملف الأسنان الكامل', 'Open full dental file')}
            </Button>
          ) : (
            <Button size="small" component={Link} href={chartHref}>{t('افتح المخطط', 'Open chart')}</Button>
          )}
          <Button size="small" variant="outlined" component={Link} href={presentationHref}>{t('اعرض الخطة', 'Present plan')}</Button>
          {editable && appointmentId && (
            <Button
              size="small"
              variant="contained"
              component={Link}
              href={{ pathname: '/prescription/new', query: { patientId, appointmentId, lang, ...(tooth ? { tooth } : {}) } }}
            >
              {t('تقرير وروشتة', 'Report & prescription')}
            </Button>
          )}
        </Stack>

        {appointment?.procedure && (
          <Chip
            size="small"
            label={[appointment.procedure, appointment.tooth && t(`سن ${appointment.tooth}`, `tooth ${appointment.tooth}`),
              Number(appointment.sessionsTotal) > 1 && t(`جلسة ${appointment.sessionNumber || 1}/${appointment.sessionsTotal}`,
                `session ${appointment.sessionNumber || 1}/${appointment.sessionsTotal}`)].filter(Boolean).join(' · ')}
            sx={{ alignSelf: 'start', fontWeight: 800 }}
            color="primary"
            variant="outlined"
          />
        )}

        {loading && <LinearProgress />}
        {error && <Alert severity="warning">{t('تعذر تحميل ملف الأسنان.', 'Could not load the dental file.')}</Alert>}
        {problem && <Alert severity="error" onClose={() => setProblem('')}>{problem}</Alert>}
        {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}

        {!loading && !error && (
          <>
            {canEditFile && (
              <Stack spacing={1} sx={{ p: 1.5, borderRadius: 3, bgcolor: 'action.hover' }}>
                <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
                  <Typography fontWeight={800}>{t('تفاصيل الأسنان لهذا الموعد', 'Dental details for this appointment')}</Typography>
                  <Button
                    size="small"
                    variant="contained"
                    aria-haspopup="menu"
                    aria-expanded={Boolean(detailMenu)}
                    onClick={(event) => setDetailMenu(event.currentTarget)}
                  >
                    {t('إضافة تفاصيل الأسنان', 'Add dental details')}
                  </Button>
                  <Menu anchorEl={detailMenu} open={Boolean(detailMenu)} onClose={() => setDetailMenu(null)} dir={isArabic ? 'rtl' : 'ltr'}>
                    {DETAIL_SECTIONS.map(([kind, ar, en]) => <MenuItem key={kind} onClick={() => addDetail(kind)}>{t(ar, en)}</MenuItem>)}
                  </Menu>
                </Stack>
                {details.length ? details.map((row) => {
                  const [kind, ar, en] = DETAIL_SECTIONS.find(([kind]) => kind === row.kind);
                  const title = kind === 'periodontal'
                    ? t(`السن ${row.tooth} · ${row.date}`, `Tooth ${row.tooth} · ${row.date}`)
                    : DENTAL_MODULES[kind].title_of(row);
                  return (
                    <Stack key={row.id} direction="row" gap={1} alignItems="center" justifyContent="space-between">
                      <Typography variant="body2">{t(ar, en)} · {title}</Typography>
                      <Button size="small" onClick={() => setFile({ tab: kind === 'payments' ? 'plans' : kind, record: row })}>
                        {t('تعديل', 'Edit')}
                      </Button>
                    </Stack>
                  );
                }) : <Typography variant="body2" color="text.secondary">
                  {t('مفيش تفاصيل أسنان مرتبطة بالموعد لسه.', 'No dental details are linked to this appointment yet.')}
                </Typography>}
              </Stack>
            )}

            <Odontogram2D
              records={rows}
              states={states}
              selected={tooth}
              quick
              onSelect={(next) => setTooth(String(next || ''))}
            />

            <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" alignItems="center">
              {findings.length ? findings.map((row) => (
                <Chip
                  key={row.id}
                  size="small"
                  label={t(`${row.tooth} · ${FINDINGS[row.finding]?.label || row.finding}`, `${row.tooth} · ${row.finding}`)}
                  sx={{ fontWeight: 700, color: FINDINGS[row.finding]?.color, borderColor: FINDINGS[row.finding]?.color }}
                  variant="outlined"
                />
              )) : (
                <Typography variant="body2" color="text.secondary">
                  {t('مفيش نتائج مسجلة على المخطط لسه.', 'No chart findings recorded yet.')}
                </Typography>
              )}
            </Stack>

            {editable && tooth && (
              <Box sx={{ p: 1.5, borderRadius: 3, bgcolor: 'action.hover' }}>
                <Typography variant="body2" fontWeight={800} sx={{ mb: 1 }}>
                  {t(`سجّل نتيجة على السن ${tooth}`, `Record a finding on tooth ${tooth}`)}
                </Typography>
                <DentalQuickFindings tooth={tooth} isArabic={isArabic} busy={busy} onRecord={recordFinding} />
              </Box>
            )}

            <Box>
              <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
                <Typography fontWeight={800}>
                  {t(`خطة العلاج · ${finance.completed} من ${finance.count}`, `Treatment plan · ${finance.completed} of ${finance.count}`)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t(`الإجمالي ${fmt(finance.total)} · المدفوع ${fmt(finance.paid)} · الباقي ${fmt(finance.remaining)} ج.م`,
                    `Total ${fmt(finance.total)} · paid ${fmt(finance.paid)} · remaining ${fmt(finance.remaining)} EGP`)}
                </Typography>
              </Stack>
              <LinearProgress variant="determinate" value={progress} sx={{ my: 1, borderRadius: 1 }} />
              <Stack spacing={1}>
                {openPlans.length ? openPlans.map((row) => (
                  <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }}>
                    <Typography sx={{ flex: 1 }} fontWeight={700}>
                      {labelOf('plans', 'status', row.status)} · {row.procedure}{row.tooth ? ` • ${row.tooth}` : ''} · {fmt(row.estimate)} {t('ج.م', 'EGP')}
                    </Typography>
                    {editable ? (
                      <TextField
                        select
                        size="small"
                        value={row.status}
                        disabled={busy}
                        onChange={(event) => setStatus(row, event.target.value)}
                        sx={{ minWidth: 170 }}
                      >
                        {Array.from(new Set([row.status, ...OPEN_PLAN, 'completed', 'declined'])).map((status) => (
                          <MenuItem key={status} value={status}>{labelOf('plans', 'status', status)}</MenuItem>
                        ))}
                      </TextField>
                    ) : (
                      <Chip size="small" label={labelOf('plans', 'status', row.status)} />
                    )}
                  </Stack>
                )) : (
                  <Typography variant="body2" color="text.secondary">
                    {t('مفيش بنود مفتوحة في خطة العلاج.', 'No open treatment-plan items.')}
                  </Typography>
                )}
              </Stack>
            </Box>

            {editable && (
              <Box sx={{ p: 1.5, borderRadius: 3, bgcolor: 'action.hover' }}>
                <Typography variant="body2" fontWeight={800} sx={{ mb: 1 }}>
                  {t(`أضف بند لخطة العلاج${tooth ? ` على السن ${tooth}` : ''}`, `Add a treatment-plan item${tooth ? ` on tooth ${tooth}` : ''}`)}
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} gap={1}>
                  <TextField
                    size="small"
                    label={t('الإجراء', 'Procedure')}
                    value={draft.procedure}
                    onChange={(event) => setDraft({ ...draft, procedure: event.target.value })}
                    inputProps={{ list: 'dental-case-procedures' }}
                    sx={{ flex: 1 }}
                  />
                  <datalist id="dental-case-procedures">
                    {DEFAULT_PROCEDURES.map((item) => <option key={item.key} value={item.label} />)}
                  </datalist>
                  <TextField
                    size="small"
                    type="number"
                    label={t('التكلفة (ج.م)', 'Estimate (EGP)')}
                    value={draft.estimate}
                    onChange={(event) => setDraft({ ...draft, estimate: event.target.value })}
                    inputProps={{ min: 0, step: 1 }}
                    sx={{ width: { xs: '100%', sm: 150 } }}
                  />
                  <TextField
                    size="small"
                    label={t('المرحلة', 'Phase')}
                    value={draft.phase}
                    onChange={(event) => setDraft({ ...draft, phase: event.target.value })}
                    placeholder={t('المرحلة 1', 'Phase 1')}
                    sx={{ width: { xs: '100%', sm: 150 } }}
                  />
                  <Button
                    variant="contained"
                    disabled={busy || !draft.procedure.trim()}
                    onClick={addPlanItem}
                    sx={{ fontWeight: 800, borderRadius: 2.5, whiteSpace: 'nowrap' }}
                  >
                    {t('أضف للخطة', 'Add to plan')}
                  </Button>
                </Stack>
              </Box>
            )}

            {onInsert && (
              <Stack direction="row" gap={1} useFlexGap flexWrap="wrap">
                <Button
                  size="small" variant="outlined" disabled={!findings.length}
                  onClick={() => insert('findings', findingsText())}
                >
                  {t('إدراج نتائج المخطط في التقرير', 'Insert chart findings')}
                </Button>
                <Button
                  size="small" variant="outlined" disabled={!openPlans.length}
                  onClick={() => insert('procedures', planText())}
                >
                  {t('إدراج خطة العلاج', 'Insert treatment plan')}
                </Button>
                <Button
                  size="small" variant="outlined" disabled={!postOpText()}
                  onClick={() => insert('procedures', postOpText())}
                >
                  {t('إدراج تعليمات ما بعد الإجراء', 'Insert post-op instructions')}
                </Button>
              </Stack>
            )}
          </>
        )}
      </Stack>
      {canEditFile && (
        <Dialog fullScreen open={Boolean(file)} onClose={() => setFile(null)} aria-labelledby="appointment-dental-file-title" dir={isArabic ? 'rtl' : 'ltr'}>
          <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography id="appointment-dental-file-title" component="h2" variant="h6">
              {t('ملف الأسنان الكامل', 'Full dental file')}{patientName && ` · ${patientName}`}
            </Typography>
            <Button onClick={() => setFile(null)}>{t('العودة لتفاصيل الموعد', 'Back to appointment details')}</Button>
          </DialogTitle>
          <DialogContent dividers sx={{ px: { xs: 1.5, sm: 3 } }}>
            {file && <Box dir="rtl" sx={{ maxWidth: 1200, mx: 'auto' }}>
              <DentalFile
                embedded
                patientId={patientId}
                uid={doctorUid}
                doctor={doctor}
                fallbackPatientName={patientName}
                appointmentId={appointmentId}
                initialTooth={tooth}
                initialTab={file.tab}
                initialRecord={file.record}
                addKind={file.addKind}
              />
            </Box>}
          </DialogContent>
        </Dialog>
      )}
    </Paper>
  );
}
