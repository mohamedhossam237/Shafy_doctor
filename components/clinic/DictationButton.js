'use client';
import * as React from 'react';
import { Alert, Box, Button, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import PauseIcon from '@mui/icons-material/Pause';
import { createSessionListener } from '@/lib/session/listener';
import { clearDraft, loadDraft, saveDraft } from '@/lib/session/draft';

const getRecognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
const add = (a, b) => (a && b ? `${a} ${b}` : a || b);

/**
 * The doctor dictates the whole report, with pauses, in Egyptian Arabic and English terms.
 * `onText(words)` writes the report and resolves to false when it could not; the words then stay here for another try.
 * Unfinished words are kept on this device under `visitId`.
 */
export default function DictationButton({ uid, visitId, onText, onListeningChange, onOpenChange, disabled = false, isArabic = true }) {
  const [phase, setPhase] = React.useState('idle'); // idle | listening | paused | writing
  const [words, setWords] = React.useState('');
  const [interim, setInterim] = React.useState('');
  const [problem, setProblem] = React.useState('');
  const [supported, setSupported] = React.useState(true);
  const listener = React.useRef(null);
  const alive = React.useRef(true);
  const said = React.useRef('');
  const lastPhrase = React.useRef('');
  const live = React.useRef(null);
  const t = (ar, en) => (isArabic ? ar : en);
  const draftId = `${visitId}:dictation`;

  const keep = (text) => {
    said.current = text;
    if (alive.current) setWords(text);
    if (text.trim()) saveDraft(localStorage, uid, draftId, { text });
    else clearDraft(localStorage, uid, draftId);
  };

  React.useEffect(() => {
    alive.current = true;
    setSupported(Boolean(getRecognition()));
    const saved = loadDraft(localStorage, uid, draftId)?.text;
    if (saved) { said.current = saved; setWords(saved); setPhase('paused'); }
    return () => { listener.current?.stop(); alive.current = false; };
  }, [uid, draftId]);

  const report = React.useRef({});
  report.current = { onListeningChange, onOpenChange };
  React.useEffect(() => {
    report.current.onListeningChange?.(phase === 'listening');
    report.current.onOpenChange?.(phase !== 'idle');
  }, [phase]);
  React.useEffect(() => () => { report.current.onListeningChange?.(false); report.current.onOpenChange?.(false); }, []);
  React.useEffect(() => { if (live.current) live.current.scrollTop = live.current.scrollHeight; }, [words, interim]);

  const listen = () => {
    setProblem('');
    lastPhrase.current = '';
    listener.current = createSessionListener({
      Recognition: getRecognition(),
      growingFinals: /Android/i.test(navigator.userAgent),
      onPhrase: (text) => { lastPhrase.current = text; keep(add(said.current, text)); },
      onReplaceLast: (text) => {
        keep(add(said.current.slice(0, said.current.length - lastPhrase.current.length).trim(), text));
        lastPhrase.current = text;
      },
      onInterim: (text) => { if (alive.current) setInterim(text); },
      onStatus: (status) => {
        if (!alive.current || status === 'listening') return;
        if (status !== 'stopped') {
          setProblem(status === 'not-allowed'
            ? t('المتصفح مش مسموح له يستخدم المايك. اسمح بيه من جنب عنوان الصفحة ودوس كمّل.', 'The browser may not use the microphone. Allow it next to the address and press Resume.')
            : t('التعرف على الكلام وقف. اللي قلته محفوظ، دوس كمّل.', 'Listening stopped. Your words are safe; press Resume.'));
        }
        setPhase((x) => (x === 'listening' ? 'paused' : x));
      },
    });
    setPhase('listening');
    listener.current.start();
  };

  const close = () => { keep(''); setInterim(''); setProblem(''); setPhase('idle'); };
  const write = async () => {
    setPhase('writing');
    await listener.current?.stop();
    if (!alive.current) return;
    const text = said.current.trim();
    if (!text) { setProblem(t('مفيش كلام اتسمع. قرّب من المايك ودوس كمّل.', 'Nothing was heard. Move closer to the microphone and press Resume.')); setPhase('paused'); return; }
    const done = await Promise.resolve(onText(text)).catch(() => false);
    if (!alive.current) return;
    if (done === false) {
      setProblem(t('ماقدرناش نكتب التقرير دلوقتي. كلامك محفوظ، جرّب تاني.', 'Could not write the report now. Your words are safe; try again.'));
      setPhase('paused');
    } else close();
  };
  const cancel = async () => {
    if (said.current.trim() && !window.confirm(t('كلامك هيتمسح. تكمل؟', 'Your words will be deleted. Continue?'))) return;
    setPhase('paused');
    await listener.current?.stop();
    if (alive.current) close();
  };

  if (phase === 'idle') {
    return (
      <Box>
        <Button fullWidth variant="outlined" disabled={disabled || !supported} onClick={listen} startIcon={<MicIcon />} sx={{ py: 1.25, fontWeight: 800, textTransform: 'none' }}>
          {t('املي التقرير كله بصوتك', 'Dictate the whole report')}
        </Button>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
          {supported
            ? t('قول الشكوى والعلامات الحيوية والكشف والتشخيص والعلاج والتحاليل وميعاد الإعادة. عربي وإنجليزي عادي.', 'Say the complaint, vitals, exam, diagnosis, treatment, tests and follow-up. Arabic and English both work.')
            : t('الإملاء الصوتي محتاج Chrome أو Edge.', 'Dictation needs Chrome or Edge.')}
        </Typography>
      </Box>
    );
  }

  const listening = phase === 'listening';
  return (
    <Box sx={{ border: 1, borderColor: listening ? 'error.main' : 'divider', borderRadius: '12px', p: 1.5 }}>
      <Typography fontWeight={800} color={listening ? 'error.main' : 'text.primary'} role="status">
        {listening ? t('بنسمعك. خد وقتك، السكوت مش بيقفل التسجيل.', 'Listening. Take your time, silence does not stop it.')
          : phase === 'writing' ? t('شافي AI بيرتّب كلامك في التقرير…', 'Shafy AI is putting your words into the report…')
            : t('الإملاء واقف. صلّح أي كلمة قبل ما يتكتب.', 'Paused. Correct any word before it is written.')}
      </Typography>
      {phase === 'paused' ? (
        <TextField
          fullWidth multiline minRows={3} maxRows={10} value={words} onChange={(e) => keep(e.target.value)} sx={{ mt: 1 }}
          inputProps={{ dir: 'auto', 'aria-label': t('الكلام اللي اتسمع', 'What was heard') }}
        />
      ) : (
        <Box ref={live} dir="auto" sx={{ mt: 1, maxHeight: 200, overflowY: 'auto', lineHeight: 1.8 }}>
          {words} <Box component="span" sx={{ color: 'text.secondary' }}>{interim}</Box>
        </Box>
      )}
      {problem ? <Alert severity="warning" sx={{ mt: 1 }}>{problem}</Alert> : null}
      <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1.5 }}>
        <Button variant="contained" onClick={write} disabled={phase === 'writing' || (!words.trim() && !interim)} startIcon={phase === 'writing' ? <CircularProgress size={16} color="inherit" /> : null} sx={{ fontWeight: 800 }}>
          {t('خلّصت، اكتب التقرير', 'Done, write the report')}
        </Button>
        {listening
          ? <Button variant="outlined" startIcon={<PauseIcon />} onClick={() => listener.current?.stop()}>{t('وقفة', 'Pause')}</Button>
          : <Button variant="outlined" startIcon={<MicIcon />} onClick={listen} disabled={phase === 'writing' || disabled || !supported}>{t('كمّل', 'Resume')}</Button>}
        <Button color="error" onClick={cancel} disabled={phase === 'writing'}>{t('إلغاء', 'Cancel')}</Button>
      </Stack>
    </Box>
  );
}
