'use client';
import * as React from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, FormControlLabel, IconButton, Menu, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import MicIcon from '@mui/icons-material/Mic';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SessionReportView, { SPEAKER_INFO } from '@/components/clinic/SessionReportView';
import { auth } from '@/lib/firebase';
import { isDesktopApp } from '@/lib/offlineFirestore';
import { clearDraft, loadDraft, saveDraft } from '@/lib/session/draft';
import { createSessionListener } from '@/lib/session/listener';
import { complaintText } from '@/lib/session/report';

const getRecognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const EMPTY = { phase: 'idle', phrases: [], report: null, consentAt: null, seconds: 0 };

async function callSession(action, phrases) {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch('/api/visit-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, phrases: phrases.map(({ text, speaker }) => ({ text, speaker })) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || 'failed'), { status: res.status });
  return data;
}

/**
 * Records a visit as text: listen → review who said what → report of the patient's words → add to the visit report.
 * Phases: idle | listening | paused | speakers | report.
 * Lives in the page header: the main button until a session starts, then the recording bar. Reviewing opens a
 * dialog, so the header stays short.
 * `quiet`: the visit is over, so recording is no longer the main action. `ready`: the report can take the words.
 * onOpenChange(true) means there is a session that has not been added to the report yet.
 */
export default function SessionRecorder({
  uid, appointmentId, isArabic = true, micBusy = false, quiet = false, ready = true, onApply, onOpenChange,
  request = callSession,
}) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [state, setState] = React.useState(EMPTY);
  const [consent, setConsent] = React.useState(false);
  const [interim, setInterim] = React.useState('');
  const [problem, setProblem] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [menu, setMenu] = React.useState(null); // { anchor, index }
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false); // before a session starts, only its title takes room
  const [support, setSupport] = React.useState('yes');
  const listenerRef = React.useRef(null);
  const [reviewing, setReviewing] = React.useState(false);
  const aliveRef = React.useRef(true);
  const { phase, phrases, report, seconds } = state;
  const patch = (changes) => setState((s) => ({ ...s, ...(typeof changes === 'function' ? changes(s) : changes) }));

  React.useEffect(() => {
    aliveRef.current = true;
    if (isDesktopApp()) setSupport('desktop');
    else if (!getRecognition()) setSupport('browser');
    const draft = loadDraft(localStorage, uid, appointmentId);
    if (draft?.phrases?.length) {
      setState({ ...EMPTY, ...draft, phase: draft.phase === 'listening' ? 'paused' : draft.phase });
      setConsent(true);
    }
    return () => { aliveRef.current = false; listenerRef.current?.stop(); };
  }, [uid, appointmentId]);

  // Every change is kept on the device at once, so a refresh or a crash does not lose the visit.
  React.useEffect(() => {
    if (phase === 'idle') return;
    if (!saveDraft(localStorage, uid, appointmentId, state)) {
      setProblem(t('مساحة الجهاز مش سامحة بحفظ نسخة احتياطية. ماتقفلش الصفحة قبل الحفظ.', 'This device cannot keep a backup copy. Do not close the page before saving.'));
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => { onOpenChange?.(phase !== 'idle'); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (phase !== 'listening') return undefined;
    const id = setInterval(() => patch((s) => ({ seconds: s.seconds + 1 })), 1000);
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; if (!aliveRef.current) l.release(); }).catch(() => {});
    return () => { clearInterval(id); lock?.release?.().catch?.(() => {}); };
  }, [phase]);

  const statusText = (status) => ({
    'not-allowed': t('المتصفح مش سامح بالمايك. اسمح بيه من إعدادات الموقع وبعدها دوس كمّل.', 'The microphone is blocked. Allow it in the site settings, then press Resume.'),
    'service-not-allowed': t('خدمة التعرف على الكلام مقفولة في المتصفح ده. افتح الكشف من Chrome أو Edge.', 'Speech recognition is disabled in this browser. Open the visit in Chrome or Edge.'),
    'audio-capture': t('مفيش مايك شغال على الجهاز.', 'No working microphone was found.'),
    network: t('النت قطع فالتسجيل وقف. الكلام اللي فات محفوظ، دوس كمّل لما النت يرجع.', 'The connection dropped, so listening stopped. Earlier text is safe; press Resume when you are back online.'),
    'language-not-supported': t('المتصفح مش بيدعم العربي المصري هنا. جرّب Chrome.', 'Egyptian Arabic is not supported here. Try Chrome.'),
  }[status] || t('التعرف على الكلام وقف. الكلام اللي فات محفوظ، دوس كمّل.', 'Listening stopped. Earlier text is safe; press Resume.'));

  const listen = () => {
    setProblem('');
    const listener = createSessionListener({
      Recognition: getRecognition(),
      growingFinals: /Android/i.test(navigator.userAgent),
      onPhrase: (text) => patch((s) => ({ phrases: [...s.phrases, { text, speaker: 'unclear', at: s.seconds }] })),
      onReplaceLast: (text) => patch((s) => ({ phrases: [...s.phrases.slice(0, -1), { ...s.phrases.at(-1), text }] })),
      onInterim: (text) => { if (aliveRef.current) setInterim(text); },
      onStatus: (status) => {
        if (!aliveRef.current || status === 'listening') return;
        if (status !== 'stopped') setProblem(statusText(status));
        patch((s) => (s.phase === 'listening' ? { phase: 'paused' } : {}));
      },
    });
    listenerRef.current = listener;
    patch((s) => ({ phase: 'listening', consentAt: s.consentAt || new Date().toISOString() }));
    listener.start();
  };

  const pause = async () => { await listenerRef.current?.stop(); };

  const suggestSpeakers = async (list) => {
    setBusy(true);
    setProblem('');
    try {
      const { phrases: labelled } = await request('speakers', list);
      if (aliveRef.current) patch({ phrases: list.map((p, i) => ({ ...p, speaker: labelled?.[i]?.speaker || 'unclear' })) });
    } catch {
      if (aliveRef.current) setProblem(t('شافي ماقدرش يحدد المتكلمين. حددهم بنفسك أو جرّب تاني.', 'Shafy could not suggest the speakers. Set them yourself or try again.'));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  const latest = React.useRef(state);
  latest.current = state;
  const finish = async () => {
    setBusy(true);
    await listenerRef.current?.stop();
    // Let the last recognised words reach the state before reading it.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (!aliveRef.current) return;
    const list = latest.current.phrases;
    if (!list.length) {
      setBusy(false);
      setProblem(t('مفيش كلام اتسمع. اتأكد إن المايك قريب ودوس كمّل.', 'Nothing was heard. Check the microphone and press Resume.'));
      return;
    }
    patch({ phase: 'speakers' });
    setReviewing(true);
    await suggestSpeakers(list);
  };

  const makeReport = async () => {
    setBusy(true);
    setProblem('');
    try {
      const { report: made } = await request('report', phrases);
      if (aliveRef.current) patch({ report: made, phase: 'report' });
    } catch {
      if (aliveRef.current) setProblem(t('ماقدرناش نعمل التقرير دلوقتي. النص محفوظ، جرّب تاني.', 'Could not write the report now. The text is safe; try again.'));
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  const reset = () => {
    setState(EMPTY); setExpanded(false); setReviewing(false); setConsent(false); setInterim(''); setProblem(''); setConfirmDiscard(false);
  };
  const discard = async () => {
    await listenerRef.current?.stop();
    clearDraft(localStorage, uid, appointmentId);
    reset();
  };
  // The draft stays on the device until the visit report itself is saved.
  const apply = () => {
    onApply?.({
      phrases: phrases.map(({ text, speaker, at }) => ({ text, speaker, at: at || 0 })),
      report, consentAt: state.consentAt, durationSec: seconds, lang: 'ar-EG',
    }, complaintText(report));
    reset();
  };

  const setPhrase = (index, changes) => patch((s) => ({ phrases: s.phrases.map((p, i) => (i === index ? { ...p, ...changes } : p)) }));

  const recordingBar = (
    <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
      <FiberManualRecordIcon sx={{
        color: phase === 'listening' ? '#dc2626' : '#94a3b8', fontSize: 18,
        animation: phase === 'listening' ? 'sessionBlink 1.2s infinite' : 'none', '@keyframes sessionBlink': { '50%': { opacity: 0.25 } },
      }} />
      <Typography fontWeight={900} dir="ltr">{clock(seconds)}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {phase === 'listening' ? t('بنسمع الجلسة…', 'Listening to the visit…') : t('التسجيل واقف مؤقتًا', 'Paused')}
      </Typography>
      {phase === 'listening'
        ? <Button size="small" startIcon={<PauseIcon />} onClick={pause} disabled={busy}>{t('إيقاف مؤقت', 'Pause')}</Button>
        : <Button size="small" startIcon={<PlayArrowIcon />} onClick={listen} disabled={busy || micBusy || support !== 'yes'}>{t('كمّل', 'Resume')}</Button>}
      <Button size="small" variant="contained" onClick={finish} disabled={busy} sx={{ fontWeight: 900 }}>
        {busy ? <CircularProgress size={18} color="inherit" /> : t('إنهاء ومراجعة', 'Finish and review')}
      </Button>
      <IconButton size="small" color="error" onClick={() => setConfirmDiscard(true)} disabled={busy} aria-label={t('إلغاء الجلسة', 'Discard session')}><DeleteOutlineIcon fontSize="small" /></IconButton>
    </Stack>
  );
  const recording = phase === 'listening' || phase === 'paused';
  const inReview = phase === 'speakers' || phase === 'report';
  const heard = interim ? `${interim}…` : phrases.at(-1)?.text;

  const discardRow = confirmDiscard ? (
    <Alert severity="warning" sx={{ mt: 1.5 }} action={(
      <Stack direction="row">
        <Button size="small" color="error" onClick={discard}>{t('امسح', 'Delete')}</Button>
        <Button size="small" onClick={() => setConfirmDiscard(false)}>{t('رجوع', 'Back')}</Button>
      </Stack>
    )}>{t('نص الجلسة هيتمسح ومش هينفع يرجع.', 'The session text will be deleted and cannot be restored.')}</Alert>
  ) : (
    <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={() => setConfirmDiscard(true)} disabled={busy} sx={{ mt: 1 }}>
      {t('إلغاء الجلسة', 'Discard session')}
    </Button>
  );

  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{
      mt: 1.5, px: 2, py: 1.25, borderRadius: '12px', border: '1px solid',
      borderColor: phase === 'listening' ? '#fca5a5' : 'divider', bgcolor: phase === 'listening' ? '#fef2f2' : 'action.hover',
    }}>
      {phase === 'idle' ? (
        <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center" sx={{ mb: expanded ? 1 : 0 }}>
          <RecordVoiceOverIcon color="primary" sx={{ display: { xs: 'none', sm: 'block' } }} />
          <Box sx={{ flex: '1 1 220px', minWidth: 0, display: { xs: quiet || expanded ? 'block' : 'none', sm: 'block' } }}>
            <Typography fontWeight={800} fontSize={15}>{t('تسجيل الجلسة وكلام المريض', 'Visit session')}</Typography>
            {!expanded ? <Typography variant="body2" color="text.secondary">{t('شافي يكتب الكلام ويجهّز تقرير بكلام المريض', 'Shafy writes the conversation and drafts the patient’s words')}</Typography> : null}
          </Box>
          <Button
            variant={expanded ? 'text' : quiet ? 'outlined' : 'contained'} aria-expanded={expanded} onClick={() => setExpanded((x) => !x)}
            startIcon={expanded ? null : <MicIcon />} sx={{ gap: 1, '& .MuiButton-startIcon': { m: 0 }, fontWeight: 800, borderRadius: '10px', px: 2.5, flex: { xs: expanded || quiet ? 'none' : '1 1 100%', sm: 'none' } }}
          >
            {expanded ? t('إخفاء', 'Hide') : t('سجّل الجلسة', 'Record the session')}
          </Button>
        </Stack>
      ) : null}
      {problem && !reviewing ? <Alert severity="warning" sx={{ mb: 1.5 }}>{problem}</Alert> : null}

      {phase === 'idle' && expanded && (support !== 'yes' ? (
        <Alert severity="info">
          {support === 'desktop'
            ? t('تسجيل الجلسة مش متاح في نسخة الكمبيوتر. افتح الكشف من متصفح Chrome.', 'Session recording is not available in the desktop app. Open the visit in Chrome.')
            : t('المتصفح ده مش بيدعم تسجيل الجلسة. افتح الكشف من Chrome أو Edge.', 'This browser does not support session recording. Use Chrome or Edge.')}
        </Alert>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary">
            {t('بنكتب كلامك وكلام المريض وقت الكشف، وبعد مراجعتك بنعمل تقرير بكلام المريض. الصوت نفسه مش بيتحفظ.',
              'We write down the conversation, and after your review we turn the patient’s words into a report. No audio is kept.')}
          </Typography>
          <FormControlLabel
            sx={{ my: 0.5 }}
            control={<Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} />}
            label={<Typography variant="body2" fontWeight={700}>
              {t('المريض عارف وموافق على التسجيل، وإن الصوت بيعدّي على خدمة المتصفح (زي جوجل) عشان يتحول لنص',
                'The patient knows and agrees, including that audio passes through the browser’s speech service (such as Google) to become text')}
            </Typography>}
          />
          <Button fullWidth variant="contained" disabled={!consent || micBusy} onClick={listen} startIcon={<FiberManualRecordIcon />}
            sx={{ py: 1.25, fontWeight: 800 }}>
            {micBusy ? t('وقّف الإملاء الأول', 'Stop dictation first') : t('ابدأ تسجيل الجلسة', 'Start the session')}
          </Button>
        </>
      ))}

      {recording && (
        <>
          {recordingBar}
          <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.5 }}>{heard || t('الكلام هيظهر هنا', 'The conversation will appear here')}</Typography>
          {confirmDiscard ? discardRow : null}
        </>
      )}

      {inReview ? (
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5}>
          <Typography variant="body2" fontWeight={700} sx={{ flex: 1 }}>{t('الجلسة لسه ما اتضافتش للتقرير', 'The session has not been added to the report yet')}</Typography>
          <Button variant="contained" onClick={() => setReviewing(true)} sx={{ fontWeight: 800, borderRadius: '10px' }}>{t('راجع الجلسة', 'Review the session')}</Button>
        </Stack>
      ) : null}

      <Dialog open={reviewing && inReview} onClose={() => setReviewing(false)} fullWidth maxWidth="md" dir={isArabic ? 'rtl' : 'ltr'}>
        <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'center', fontWeight: 900 }}>
          <Box sx={{ flex: 1 }}>{t('مراجعة الجلسة', 'Review the session')}</Box>
          <IconButton onClick={() => setReviewing(false)} aria-label={t('اقفل، والجلسة تفضل محفوظة', 'Close and keep the session')}><CloseIcon /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {problem ? <Alert severity="warning" sx={{ mb: 1.5 }}>{problem}</Alert> : null}
          {phase === 'speakers' && (
            <>
              <Typography fontWeight={900}>{t('راجع مين قال إيه', 'Check who said what')}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {t('شافي بيقترح وممكن يغلط. دوس على اسم المتكلم لتغييره، وصحّح أي كلمة غلط. الجمل اللي «مش محدد» مش هتدخل التقرير.',
                  'These are suggestions and can be wrong. Tap a speaker to change it and fix any wrong word. “Unclear” lines are left out of the report.')}
              </Typography>
              {busy ? <Stack direction="row" spacing={1} sx={{ mb: 1 }}><CircularProgress size={18} /><Typography variant="body2">{t('لحظة واحدة…', 'One moment…')}</Typography></Stack> : null}
              <Stack spacing={1} sx={{ pt: 0.5 }}>
                {phrases.map((p, i) => {
                  const info = SPEAKER_INFO[p.speaker] || SPEAKER_INFO.unclear;
                  return (
                    <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
                      <Chip clickable disabled={busy} label={t(info.ar, info.en)} aria-label={`${t('المتكلم', 'Speaker')}: ${t(info.ar, info.en)}`}
                        onClick={(e) => setMenu({ anchor: e.currentTarget, index: i })}
                        sx={{ bgcolor: info.bg, color: info.color, fontWeight: 900, minWidth: 84, mt: 0.5 }} />
                      <TextField fullWidth multiline size="small" value={p.text} disabled={busy} onChange={(e) => setPhrase(i, { text: e.target.value })} />
                      <IconButton size="small" disabled={busy} aria-label={t('امسح الجملة', 'Delete line')} onClick={() => patch((s) => ({ phrases: s.phrases.filter((_, j) => j !== i) }))}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  );
                })}
              </Stack>
              <Menu open={!!menu} anchorEl={menu?.anchor} onClose={() => setMenu(null)}>
                {Object.entries(SPEAKER_INFO).map(([key, info]) => (
                  <MenuItem key={key} onClick={() => { setPhrase(menu.index, { speaker: key }); setMenu(null); }}>{t(info.ar, info.en)}</MenuItem>
                ))}
              </Menu>
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mt: 2 }}>
                <Button variant="contained" onClick={makeReport} sx={{ fontWeight: 900 }}
                  disabled={busy || !phrases.some((p) => p.text.trim() && (p.speaker === 'patient' || p.speaker === 'companion'))}>
                  {t('راجعتهم، اعمل التقرير', 'Reviewed, write the report')}
                </Button>
                <Button onClick={() => suggestSpeakers(phrases)} disabled={busy}>{t('اقترح المتكلمين تاني', 'Suggest speakers again')}</Button>
                <Button onClick={() => { setReviewing(false); patch({ phase: 'paused' }); }} disabled={busy}>{t('ارجع للتسجيل', 'Back to recording')}</Button>
              </Stack>
              {discardRow}
            </>
          )}

          {phase === 'report' && (
            <>
              <Typography fontWeight={900}>{t('تقرير كلام المريض', 'What the patient said')}</Typography>
              <SessionReportView report={report} phrases={phrases} isArabic={isArabic} />
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} sx={{ mt: 2 }}>
                <Button variant="contained" onClick={apply} disabled={!ready} sx={{ fontWeight: 900 }}>{t('إضافة للتقرير', 'Add to the report')}</Button>
                <Button onClick={() => patch({ phase: 'speakers' })}>{t('عدّل النص والمتكلمين', 'Edit text and speakers')}</Button>
              </Stack>
              {discardRow}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
