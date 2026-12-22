// /components/AskShafy/AskShafyChat.js
'use client';

import * as React from 'react';
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress, IconButton, Paper, Snackbar,
  Stack, TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
import AddCommentRoundedIcon from '@mui/icons-material/AddCommentRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import EventNoteRoundedIcon from '@mui/icons-material/EventNoteRounded';
import MedicalServicesRoundedIcon from '@mui/icons-material/MedicalServicesRounded';
import ChatRoundedIcon from '@mui/icons-material/ChatRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import LocalDocsPanel from '@/components/AskShafy/LocalDocsPanel';
import { useAuth } from '@/providers/AuthProvider';

import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import ChatMarkdown, { dirOf } from './ChatMarkdown';
import ActionCard, { proposalSummary } from './ActionCard';
import { executeProposal } from '@/lib/agent/execute';

const ACTION_SUGGESTIONS = {
  icon: CheckRoundedIcon, en: 'Get things done', ar: 'نفّذ شغل',
  items: [
    { en: 'What free slots do I have tomorrow?', ar: 'إيه المواعيد الفاضية عندي بكرة؟' },
    { en: 'Add a new patient', ar: 'ضيف مريض جديد' },
  ],
};

const SUGGESTIONS = [
  {
    icon: EventNoteRoundedIcon, en: 'Your clinic', ar: 'عيادتك',
    items: [
      { en: 'Summarize my day: today\'s appointments and anything I should watch', ar: 'لخّص يومي: مواعيد النهارده وأي حاجة محتاج أنتبه لها' },
      { en: 'Which patients have abnormal lab results this month?', ar: 'مين من المرضى عنده نتائج تحاليل غير طبيعية الشهر ده؟' },
      { en: 'What are my most common diagnoses and prescriptions?', ar: 'إيه أكتر التشخيصات والأدوية اللي بكتبها؟' },
      { en: 'How much did I earn this month?', ar: 'دخلي كام الشهر ده؟' },
    ],
  },
  {
    icon: MedicalServicesRoundedIcon, en: 'Medical questions', ar: 'أسئلة طبية',
    items: [
      { en: 'First-line treatment for type 2 diabetes with hypertension', ar: 'العلاج الأول لمريض سكر من النوع التاني وعنده ضغط' },
      { en: 'Metformin dosing and contraindications', ar: 'جرعة الميتفورمين وموانع استخدامه' },
      { en: 'Red flags for headache in adults', ar: 'العلامات الخطيرة في الصداع عند الكبار' },
    ],
  },
  {
    icon: ChatRoundedIcon, en: 'Messages', ar: 'رسائل',
    items: [
      { en: 'Write a WhatsApp reminder for tomorrow\'s patients', ar: 'اكتب رسالة واتساب تذكير لمرضى بكرة' },
    ],
  },
  ACTION_SUGGESTIONS,
];

const LOADING_STEPS = [
  { en: 'Reading your clinic records…', ar: 'بقرأ سجلات العيادة…' },
  { en: 'Checking trusted medical sources…', ar: 'بدوّر في المصادر الطبية الموثوقة…' },
  { en: 'Writing the answer…', ar: 'بكتب الإجابة…' },
];

const DENTAL_SUGGESTIONS = [
  {
    icon: EventNoteRoundedIcon, en: 'Dental clinic', ar: 'عيادة الأسنان',
    items: [
      { en: 'Summarize my dental procedures booked for today', ar: 'لخّص إجراءات الأسنان المحجوزة النهارده' },
      { en: 'Break down this month’s revenue by dental procedure', ar: 'حلّل إيراد الشهر حسب إجراء الأسنان' },
    ],
  },
  {
    icon: MedicalServicesRoundedIcon, en: 'Clinical dentistry', ar: 'مساعد أسنان سريري',
    items: [
      { en: 'What should I assess in a patient with spontaneous tooth pain?', ar: 'إيه اللي أقيّمه مع مريض عنده ألم تلقائي في سن؟' },
      { en: 'Find guidelines for dental extraction in patients taking anticoagulants', ar: 'هات إرشادات خلع الأسنان لمرضى أدوية السيولة من المصادر' },
      { en: 'Find prescribing guidance on acute dental abscess and penicillin allergy', ar: 'هات إرشادات وصف الدواء لخراج الأسنان مع حساسية البنسلين من المصادر' },
      { en: 'What should I review before selecting dental anesthesia for a cardiac patient?', ar: 'أراجع إيه قبل اختيار التخدير الموضعي لمريض قلب؟' },
    ],
  },
  {
    icon: ChatRoundedIcon, en: 'Patient communication', ar: 'التواصل مع المرضى',
    items: [
      { en: 'Draft a WhatsApp reminder for a dental recall', ar: 'اكتب مسودة واتساب للتذكير بالمراجعة الدورية للأسنان' },
      { en: 'Explain dental implants and bridges in simple terms for a patient', ar: 'اشرح للمريض الزرعة والجسر بكلام بسيط' },
    ],
  },
];

DENTAL_SUGGESTIONS.push(ACTION_SUGGESTIONS);

const storageKey = (uid) => `shafy-doctor-ask:${uid}`;
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function SourcesPanel({ sources, t }) {
  const cited = sources.filter((s) => s.cited);
  const shown = cited.length ? cited : sources;
  if (!shown.length) return null;
  return (
    <Box sx={{ mt: 1.25, pt: 1.25, borderTop: '1px dashed', borderColor: 'divider' }}>
      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.75 }}>
        <MenuBookRoundedIcon sx={{ fontSize: 16, color: 'success.main' }} />
        <Typography variant="caption" fontWeight={800} color="text.secondary">
          {cited.length ? t('Trusted sources cited', 'المصادر الموثوقة المستخدمة') : t('Further reading from trusted sources', 'للاستزادة من مصادر موثوقة')}
        </Typography>
      </Stack>
      <Stack spacing={0.75}>
        {shown.map((s) => (
          <Box
            key={s.url}
            component="a" href={s.url} target="_blank" rel="noopener noreferrer" dir="ltr"
            sx={{
              display: 'flex', gap: 1, alignItems: 'flex-start', p: 1, borderRadius: 2, textDecoration: 'none',
              bgcolor: (th) => alpha(th.palette.primary.main, 0.04),
              border: (th) => `1px solid ${alpha(th.palette.primary.main, 0.12)}`,
              transition: 'all .15s ease',
              '&:hover': { bgcolor: (th) => alpha(th.palette.primary.main, 0.09), borderColor: 'primary.light' },
            }}
          >
            <Box sx={{ flexShrink: 0, minWidth: 22, height: 22, borderRadius: '7px', bgcolor: 'primary.main', color: '#fff', fontSize: '0.72rem', fontWeight: 800, display: 'grid', placeItems: 'center' }}>{s.n}</Box>
            <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
              <Typography variant="body2" fontWeight={700} color="text.primary" sx={{ lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {s.title}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{s.source}</Typography>
            </Box>
            <OpenInNewRoundedIcon sx={{ fontSize: 16, color: 'text.disabled', mt: 0.25 }} />
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

export default function AskShafyChat({ lang, isArabic: isArabicProp, initialQuestion = '' }) {
  const { isDentist } = useAuth();
  const isArabic = lang ? lang === 'ar' : isArabicProp !== false;
  const apiLang = isArabic ? 'ar' : 'en';
  const t = (en, ar) => (isArabic ? ar : en);

  const [user, setUser] = React.useState(null);
  const [messages, setMessages] = React.useState([]);
  const [text, setText] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [loadingStep, setLoadingStep] = React.useState(0);
  const [failed, setFailed] = React.useState(null);
  const [snack, setSnack] = React.useState({ open: false, msg: '', severity: 'info' });
  const [attachments, setAttachments] = React.useState([]);
  const [recording, setRecording] = React.useState(false);
  const [recordingTime, setRecordingTime] = React.useState(0);
  const [transcribing, setTranscribing] = React.useState(false);
  const [useSources, setUseSources] = React.useState(true);
  const [voiceReplies, setVoiceReplies] = React.useState(false);
  const [playingId, setPlayingId] = React.useState(null);
  const [copiedId, setCopiedId] = React.useState(null);

  const scrollRef = React.useRef(null);
  const inputRef = React.useRef(null);
  const recorderRef = React.useRef(null);
  const audioRef = React.useRef(null);
  const askedInitial = React.useRef(false);

  // Word files on this device (indexed locally, see LocalDocsPanel)
  const localIndexRef = React.useRef(null);
  const [localReady, setLocalReady] = React.useState(false);
  const [localEnabled, setLocalEnabled] = React.useState(true);
  React.useEffect(() => {
    try { if (localStorage.getItem('shafy.localDocs.enabled') === '0') setLocalEnabled(false); } catch { /* optional */ }
  }, []);
  const changeLocalEnabled = (v) => {
    setLocalEnabled(v);
    try { localStorage.setItem('shafy.localDocs.enabled', v ? '1' : '0'); } catch { /* optional */ }
  };

  const openSnack = (msg, severity = 'info') => setSnack({ open: true, msg, severity });
  const ocrBusy = attachments.some((a) => a.status === 'reading');

  React.useEffect(() => onAuthStateChanged(auth, (u) => setUser(u || null)), []);

  // Preferences
  React.useEffect(() => {
    try {
      setUseSources(localStorage.getItem('shafy-ask-sources') !== 'off');
      setVoiceReplies(localStorage.getItem('shafy-ask-voice') === 'on');
    } catch { /* optional */ }
  }, []);
  React.useEffect(() => { try { localStorage.setItem('shafy-ask-sources', useSources ? 'on' : 'off'); } catch { /* optional */ } }, [useSources]);
  React.useEffect(() => { try { localStorage.setItem('shafy-ask-voice', voiceReplies ? 'on' : 'off'); } catch { /* optional */ } }, [voiceReplies]);

  // Restore this tab's conversation for the signed-in doctor (audio is not stored).
  React.useEffect(() => {
    if (!user?.uid) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey(user.uid)));
      if (Array.isArray(saved) && saved.length) setMessages(saved);
    } catch { /* start fresh */ }
  }, [user?.uid]);
  React.useEffect(() => {
    if (!user?.uid) return;
    try {
      const slim = messages.slice(-40).map(({ audio, ...m }) => m);
      sessionStorage.setItem(storageKey(user.uid), JSON.stringify(slim));
    } catch { /* optional */ }
  }, [messages, user?.uid]);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  // Show progress through the stages while waiting.
  React.useEffect(() => {
    if (!busy) { setLoadingStep(0); return undefined; }
    const timers = [setTimeout(() => setLoadingStep(1), 2500), setTimeout(() => setLoadingStep(2), 7000)];
    return () => timers.forEach(clearTimeout);
  }, [busy]);

  React.useEffect(() => () => { audioRef.current?.pause(); }, []);

  const playAudio = React.useCallback((id, audio) => {
    if (!audio) return;
    if (playingId === id) { audioRef.current?.pause(); setPlayingId(null); return; }
    audioRef.current?.pause();
    const el = new Audio(`data:${audio.mime || 'audio/mpeg'};base64,${audio.base64}`);
    audioRef.current = el;
    el.onended = () => setPlayingId(null);
    el.onerror = () => { setPlayingId(null); openSnack(t('Could not play the audio.', 'تعذّر تشغيل الصوت.'), 'error'); };
    setPlayingId(id);
    el.play().catch(() => setPlayingId(null));
  }, [playingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProposal = React.useCallback((messageId, next) => {
    setMessages((list) => list.map((m) => (m.id === messageId ? { ...m, proposals: m.proposals.map((p) => (p.id === next.id ? next : p)) } : m)));
  }, []);

  const ask = React.useCallback(async (question, ocrTexts = [], baseMessages, selectedPatientId = null) => {
    const msg = String(question || '').trim();
    if (!msg && !ocrTexts.length) return;
    if (!auth.currentUser) { openSnack(t('Please sign in.', 'يرجى تسجيل الدخول.'), 'warning'); return; }
    const before = baseMessages || messages;
    // The doctor picked a patient and Shafy only asked a follow-up question: keep that choice for the answer.
    const lastReply = before.at(-1);
    const patientChoice = selectedPatientId || (lastReply?.agent && !lastReply.proposals.length ? lastReply.selectedPatientId : null) || null;
    const shown = msg || t('Read the attached image.', 'اقرأ الصورة المرفقة.');
    const history = before.filter((m) => !m.error).map((m) => ({
      role: m.role, agent: Boolean(m.agent),
      text: [m.text, ...(m.proposals || []).map((p) => proposalSummary(p, isArabic))].filter(Boolean).join('\n'),
    }));
    setMessages([...before, { id: newId(), role: 'user', text: shown, images: ocrTexts.length, at: Date.now() }]);
    setFailed(null);
    setBusy(true);
    try {
      // Search the doctor's Word files on this device; only the best passages go with the question.
      let localSources = [];
      if (localEnabled && localReady && localIndexRef.current && msg) {
        try {
          const hits = await localIndexRef.current.search(msg, 5);
          localSources = hits.map((h, i) => ({ ref: `D${i + 1}`, file: h.path, text: h.text, score: h.score }));
        } catch (e) {
          console.warn('Local file search failed:', e);
        }
      }

      const token = await auth.currentUser.getIdToken();
      const r = await fetch('/api/ask-shafy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: shown, ocrTexts, lang: apiLang, history, enable_rag: useSources, enable_tts: voiceReplies,
          localDocuments: localSources, enable_actions: true, selected_patient_id: patientChoice,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) throw new Error(t('Your session expired. Sign in again.', 'انتهت جلسة الدخول. سجّل الدخول مرة تانية.'));
      if (!r.ok || typeof j.text !== 'string') throw new Error(j?.error || t('Ask Shafy is unavailable right now.', 'شافي مش متاح دلوقتي.'));
      const id = newId();
      const audio = j.tts_audio_base64 ? { base64: j.tts_audio_base64, mime: j.tts_audio_mime_type } : null;
      setMessages((m) => [...m, {
        id, role: 'assistant', text: j.text, at: Date.now(),
        sources: Array.isArray(j.sources) ? j.sources : [],
        localSources: localSources.filter((s) => j.text.includes(`[${s.ref}]`)),
        data: j.data || { unavailable: true },
        audio,
        ...(j.agent ? { agent: true, data: null, question: shown, proposals: j.proposals || [], choices: j.choices || null, selectedPatientId: patientChoice } : {}),
      }]);
      if (audio) playAudio(id, audio);
    } catch (e) {
      setFailed({ question: shown, ocrTexts, before, selectedPatientId });
      setMessages((m) => [...m, { id: newId(), role: 'assistant', error: true, text: e?.message || t('Could not complete the request.', 'تعذّر إكمال الطلب.'), at: Date.now() }]);
    } finally {
      setBusy(false);
    }
  }, [messages, apiLang, useSources, voiceReplies, playAudio, localEnabled, localReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // A question passed from another page (e.g. /ask-shafy?q=...).
  React.useEffect(() => {
    if (askedInitial.current || !initialQuestion || !user?.uid) return;
    askedInitial.current = true;
    ask(initialQuestion, [], []);
  }, [initialQuestion, user?.uid, ask]);

  const send = () => {
    if (busy || ocrBusy || transcribing) return;
    if (recording) { recorderRef.current?.stop(); return; }
    const ocrTexts = attachments.map((a) => a.text).filter(Boolean);
    if (!text.trim() && !ocrTexts.length) { inputRef.current?.focus(); return; }
    ask(text, ocrTexts);
    setText('');
    setAttachments((prev) => { prev.forEach((a) => URL.revokeObjectURL(a.url)); return []; });
  };

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const id = newId();
    setAttachments((prev) => [...prev, { id, name: file.name, url: URL.createObjectURL(file), status: 'reading', text: '' }]);
    try {
      const Tesseract = (await import('tesseract.js')).default;
      const { data } = await Tesseract.recognize(file, 'eng+ara');
      setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'ready', text: data?.text || '' } : a)));
    } catch {
      setAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'failed' } : a)));
      openSnack(t('Could not read text from the image.', 'تعذّر قراءة النص من الصورة.'), 'warning');
    }
  };

  const toggleRecording = async () => {
    if (recording) { recorderRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      const started = Date.now();
      const tick = setInterval(() => setRecordingTime(Math.floor((Date.now() - started) / 1000)), 500);
      recorder.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      recorder.onstop = async () => {
        clearInterval(tick);
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        setRecordingTime(0);
        setTranscribing(true);
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result).split(',')[1] || '');
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const token = await auth.currentUser?.getIdToken();
          const r = await fetch('/api/ask-shafy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ mode: 'stt', audioBase64: base64, audioMimeType: blob.type }),
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error();
          if (j.text?.trim()) setText((prev) => (prev ? `${prev} ${j.text.trim()}` : j.text.trim()));
          else openSnack(t('No speech was recognised.', 'مفيش كلام اتسمع في التسجيل.'), 'info');
          inputRef.current?.focus();
        } catch {
          openSnack(t('Could not convert the recording to text.', 'تعذّر تحويل التسجيل إلى نص.'), 'error');
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      openSnack(t('Allow microphone access to ask by voice.', 'اسمح باستخدام الميكروفون للسؤال بالصوت.'), 'warning');
    }
  };

  const copy = async (id, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch { openSnack(t('Could not copy.', 'تعذّر النسخ.'), 'error'); }
  };

  const newChat = () => {
    audioRef.current?.pause();
    setMessages([]);
    setFailed(null);
    inputRef.current?.focus();
  };

  const empty = messages.length === 0;
  const timeOf = (at) => (at ? new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(at)) : '');
  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const BotAvatar = ({ error }) => (
    <Avatar
      src={error ? undefined : '/Ai_logo.png'}
      sx={{
        width: 34, height: 34, flexShrink: 0,
        bgcolor: error ? 'error.main' : '#fff',
        border: (th) => `2px solid ${alpha(error ? th.palette.error.main : th.palette.primary.main, 0.2)}`,
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
      }}
    >
      {error ? <WarningAmberRoundedIcon fontSize="small" /> : null}
    </Avatar>
  );

  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ height: { xs: 'calc(100dvh - 230px)', md: 'calc(100dvh - 300px)' }, minHeight: 520, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      {/* Toolbar */}
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1} flexWrap="wrap" useFlexGap>
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
          <Chip size="small" icon={<StorageRoundedIcon />} label={t('Reads your clinic data', 'بيقرأ بيانات عيادتك')}
            sx={{ fontWeight: 700, bgcolor: (th) => alpha(th.palette.primary.main, 0.08), color: 'primary.dark', '& .MuiChip-icon': { color: 'primary.main' } }} />
          <Tooltip title={t('Search MedlinePlus, PubMed reviews & guidelines and FDA drug labels for medical questions', 'البحث في MedlinePlus ومراجعات وإرشادات PubMed ونشرات أدوية FDA للأسئلة الطبية')}>
            <Chip size="small" icon={<VerifiedUserRoundedIcon />} clickable onClick={() => setUseSources((v) => !v)}
              label={useSources ? t('Trusted sources: on', 'المصادر الموثوقة: شغّالة') : t('Trusted sources: off', 'المصادر الموثوقة: مقفولة')}
              variant={useSources ? 'filled' : 'outlined'}
              sx={{ fontWeight: 700, ...(useSources && { bgcolor: (th) => alpha(th.palette.success.main, 0.12), color: 'success.dark', '& .MuiChip-icon': { color: 'success.main' } }) }} />
          </Tooltip>
        </Stack>
        <Stack direction="row" spacing={0.5} alignItems="center">
          <Tooltip title={voiceReplies ? t('Voice replies on', 'الرد الصوتي شغّال') : t('Voice replies off', 'الرد الصوتي مقفول')}>
            <IconButton size="small" onClick={() => setVoiceReplies((v) => !v)} color={voiceReplies ? 'primary' : 'default'}>
              {voiceReplies ? <VolumeUpRoundedIcon fontSize="small" /> : <VolumeOffRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <Button size="small" startIcon={<AddCommentRoundedIcon />} onClick={newChat} disabled={busy || empty} sx={{ fontWeight: 700, textTransform: 'none' }}>
            {t('New chat', 'محادثة جديدة')}
          </Button>
        </Stack>
      </Stack>

      <LocalDocsPanel
        uid={user?.uid}
        isArabic={isArabic}
        indexRef={localIndexRef}
        enabled={localEnabled}
        onEnabledChange={changeLocalEnabled}
        onReadyChange={setLocalReady}
      />

      {/* Conversation */}
      <Paper ref={scrollRef} elevation={0} sx={{
        flex: 1, overflowY: 'auto', p: { xs: 1.5, sm: 2.5 }, borderRadius: 4,
        border: (th) => `1px solid ${alpha(th.palette.divider, 0.7)}`,
        background: (th) => `linear-gradient(180deg, ${alpha(th.palette.primary.main, 0.025)} 0%, ${th.palette.background.paper} 220px)`,
      }}>
        {empty && !busy ? (
          <Stack alignItems="center" sx={{ maxWidth: 760, mx: 'auto', py: { xs: 1, sm: 3 } }} spacing={2.5}>
            <Avatar src="/Ai_logo.png" sx={{ width: 64, height: 64, bgcolor: '#fff', boxShadow: '0 10px 30px rgba(37, 99, 235, 0.18)' }} />
            <Box textAlign="center">
              <Typography variant="h6" fontWeight={900}>{t('How can I help you today, doctor?', 'أقدر أساعدك في إيه النهارده يا دكتور؟')}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 560 }}>
                {t(
                  'Ask about your patients, appointments, reports and income — mention a patient\'s name or phone to get their full history. Medical answers cite trusted sources.',
                  'اسأل عن مرضاك ومواعيدك وتقاريرك ودخلك — اكتب اسم المريض أو رقمه وهجيب لك تاريخه كامل. والإجابات الطبية بتكون من مصادر موثوقة.',
                )}
              </Typography>
            </Box>
            <Box sx={{ width: '100%', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
              {(isDentist ? DENTAL_SUGGESTIONS : SUGGESTIONS).map((group) => (
                <Box key={group.en} sx={{ p: 1.5, borderRadius: 3, border: (th) => `1px solid ${alpha(th.palette.divider, 0.8)}`, bgcolor: 'background.paper' }}>
                  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 1 }}>
                    <group.icon sx={{ fontSize: 18, color: 'primary.main' }} />
                    <Typography variant="caption" fontWeight={800} color="text.secondary">{t(group.en, group.ar)}</Typography>
                  </Stack>
                  <Stack spacing={0.75}>
                    {group.items.map((s) => (
                      <Box key={s.en} component="button" type="button" onClick={() => ask(t(s.en, s.ar))}
                        sx={{
                          all: 'unset', cursor: 'pointer', p: 1, borderRadius: 2, fontSize: '0.85rem', lineHeight: 1.45, color: 'text.primary',
                          bgcolor: (th) => alpha(th.palette.primary.main, 0.04),
                          '&:hover, &:focus-visible': { bgcolor: (th) => alpha(th.palette.primary.main, 0.1) },
                        }}>
                        {t(s.en, s.ar)}
                      </Box>
                    ))}
                  </Stack>
                </Box>
              ))}
            </Box>
          </Stack>
        ) : (
          <Stack spacing={2.25} sx={{ maxWidth: 900, mx: 'auto' }}>
            {messages.map((m, i) => {
              const mine = m.role === 'user';
              if (mine) {
                return (
                  <Stack key={m.id || i} alignItems="flex-end" sx={{ animation: 'askIn .25s ease' }}>
                    <Box sx={{
                      maxWidth: { xs: '88%', md: '75%' }, px: 2, py: 1.25, borderRadius: 3, borderEndEndRadius: 6,
                      color: '#fff', background: (th) => `linear-gradient(135deg, ${th.palette.primary.main}, ${th.palette.primary.dark})`,
                      boxShadow: '0 8px 20px rgba(37, 99, 235, 0.22)',
                    }}>
                      <Typography dir={dirOf(m.text)} sx={{ whiteSpace: 'pre-wrap', fontSize: '0.95rem', lineHeight: 1.6 }}>{m.text}</Typography>
                    </Box>
                    <Typography variant="caption" color="text.disabled" sx={{ mt: 0.4, px: 0.5 }}>
                      {m.images ? `${t('with image', 'مع صورة')} · ` : ''}{timeOf(m.at)}
                    </Typography>
                  </Stack>
                );
              }
              return (
                <Stack key={m.id || i} direction="row" spacing={1.25} alignItems="flex-start" sx={{ animation: 'askIn .25s ease' }}>
                  <BotAvatar error={m.error} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{
                      px: { xs: 1.75, sm: 2.25 }, py: 1.5, borderRadius: 3, borderStartStartRadius: 6,
                      bgcolor: m.error ? (th) => alpha(th.palette.error.main, 0.05) : 'background.paper',
                      border: (th) => `1px solid ${m.error ? alpha(th.palette.error.main, 0.3) : alpha(th.palette.divider, 0.9)}`,
                      boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
                    }}>
                      {m.error
                        ? <Typography dir={dirOf(m.text)} color="error.dark" sx={{ fontSize: '0.95rem' }}>{m.text}</Typography>
                        : m.text ? <ChatMarkdown text={m.text} sources={m.sources} /> : null}
                      {m.agent && (
                        <Stack spacing={1.25}>
                          {m.proposals.length > 0 && <Typography fontWeight={700}>{t('Review and confirm:', 'راجع وأكّد:')}</Typography>}
                          {m.proposals.map((p) => (
                            <ActionCard key={p.id} proposal={p} isArabic={isArabic} onChange={(next) => updateProposal(m.id, next)} execute={(x) => executeProposal(x, auth.currentUser?.uid)} />
                          ))}
                          {m.choices?.length > 0 && (
                            <>
                              <Typography fontWeight={700}>{t('Which patient do you mean?', 'تقصد أنهي مريض؟')}</Typography>
                              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
                                {m.choices.map((c) => (
                                  <Button key={c.id} size="small" variant="outlined" disabled={busy || i !== messages.length - 1} onClick={() => ask(m.question, [], messages.slice(0, -2), c.id)}>
                                    {c.name}{c.age != null ? ` · ${c.age} ${t('y', 'سنة')}` : ''}{c.phoneEnd ? ` · …${c.phoneEnd}` : ''}
                                  </Button>
                                ))}
                              </Stack>
                            </>
                          )}
                          {!m.proposals.length && <Typography variant="caption" color="text.secondary">{t('Nothing was changed.', 'لسه مفيش حاجة اتغيرت.')}</Typography>}
                        </Stack>
                      )}
                      {!m.error && m.sources?.length > 0 && <SourcesPanel sources={m.sources} t={t} />}
                      {/* Passages from the doctor's own Word files that the answer cites */}
                      {!m.error && m.localSources?.length > 0 && (
                        <Stack spacing={0.75} sx={{ mt: 1.5, pt: 1, borderTop: (th) => `1px dashed ${alpha(th.palette.divider, 0.8)}` }}>
                          <Typography variant="caption" fontWeight={800} color="text.secondary">
                            {t('From your files on this device:', 'من ملفاتك على الجهاز:')}
                          </Typography>
                          {m.localSources.map((s) => (
                            <Tooltip key={s.ref} title={<span style={{ whiteSpace: 'pre-wrap' }}>{s.text}</span>} placement="top">
                              <Stack direction="row" spacing={0.75} alignItems="flex-start" sx={{ cursor: 'help' }}>
                                <DescriptionRoundedIcon sx={{ fontSize: 16, color: 'primary.main', mt: '2px' }} />
                                <Typography variant="caption" sx={{ lineHeight: 1.5 }}>
                                  <b>[{s.ref}] {s.file}</b> — {s.text.length > 140 ? `${s.text.slice(0, 140)}…` : s.text}
                                </Typography>
                              </Stack>
                            </Tooltip>
                          ))}
                        </Stack>
                      )}
                    </Box>
                    <Stack direction="row" alignItems="center" spacing={0.25} flexWrap="wrap" sx={{ mt: 0.5 }}>
                      {!m.error && (
                        <>
                          <Tooltip title={copiedId === m.id ? t('Copied', 'اتنسخ') : t('Copy', 'نسخ')}>
                            <IconButton size="small" onClick={() => copy(m.id, m.text)}>
                              {copiedId === m.id ? <CheckRoundedIcon sx={{ fontSize: 16 }} color="success" /> : <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />}
                            </IconButton>
                          </Tooltip>
                          {m.audio && (
                            <Tooltip title={t('Play', 'تشغيل')}>
                              <IconButton size="small" onClick={() => playAudio(m.id, m.audio)} color={playingId === m.id ? 'primary' : 'default'}>
                                {playingId === m.id ? <PauseRoundedIcon sx={{ fontSize: 18 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 18 }} />}
                              </IconButton>
                            </Tooltip>
                          )}
                        </>
                      )}
                      {m.error && i === messages.length - 1 && failed && (
                        <Button size="small" startIcon={<ReplayRoundedIcon />} onClick={() => ask(failed.question, failed.ocrTexts, failed.before, failed.selectedPatientId)} disabled={busy} sx={{ textTransform: 'none', fontWeight: 700 }}>
                          {t('Try again', 'حاول تاني')}
                        </Button>
                      )}
                      {!m.error && m.data && (
                        <Typography variant="caption" sx={{ px: 0.5, color: m.data.unavailable ? 'warning.dark' : 'text.secondary' }}>
                          {m.data.unavailable
                            ? t('⚠ Clinic records could not be loaded for this answer.', '⚠ مقدرتش أحمّل بيانات العيادة للإجابة دي.')
                            : t(
                              `Used: ${m.data.patients} patients · ${m.data.reports} reports · ${m.data.appointments} appointments${m.data.matchedPatients ? ` · ${m.data.matchedPatients} patient file(s) opened` : ''}`,
                              `استخدمت: ${m.data.patients} مريض · ${m.data.reports} تقرير · ${m.data.appointments} موعد${m.data.matchedPatients ? ` · فتحت ملف ${m.data.matchedPatients} مريض` : ''}`,
                            )}
                          {' · '}{timeOf(m.at)}
                        </Typography>
                      )}
                    </Stack>
                  </Box>
                </Stack>
              );
            })}

            {busy && (
              <Stack direction="row" spacing={1.25} alignItems="center">
                <BotAvatar />
                <Box sx={{ px: 2, py: 1.25, borderRadius: 3, border: (th) => `1px solid ${alpha(th.palette.primary.main, 0.18)}`, bgcolor: 'background.paper', display: 'inline-flex', alignItems: 'center', gap: 1.25 }}>
                  <Box sx={{
                    display: 'flex', gap: 0.5,
                    '& span': { width: 6, height: 6, borderRadius: '50%', bgcolor: 'primary.main', animation: 'askDot 1.4s infinite ease-in-out both' },
                    '& span:nth-of-type(2)': { animationDelay: '.2s' }, '& span:nth-of-type(3)': { animationDelay: '.4s' },
                  }}><span /><span /><span /></Box>
                  <Typography variant="body2" color="text.secondary" fontWeight={600}>
                    {(() => { const step = LOADING_STEPS[!useSources && loadingStep === 1 ? 0 : loadingStep]; return t(step.en, step.ar); })()}
                  </Typography>
                </Box>
              </Stack>
            )}
          </Stack>
        )}
      </Paper>

      {!!attachments.length && (
        <Stack direction="row" gap={1} flexWrap="wrap">
          {attachments.map((a) => (
            <Chip key={a.id}
              avatar={<Avatar variant="rounded" src={a.url} />}
              label={a.status === 'reading' ? t('Reading image…', 'بقرأ الصورة…') : a.status === 'failed' ? t('Unreadable', 'مش مقروءة') : a.name}
              color={a.status === 'failed' ? 'warning' : 'default'}
              icon={a.status === 'reading' ? <CircularProgress size={14} /> : undefined}
              onDelete={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
              deleteIcon={<CloseRoundedIcon />} />
          ))}
        </Stack>
      )}

      {/* Composer */}
      <Paper elevation={0} sx={{
        borderRadius: 4, p: 0.75, border: (th) => `1.5px solid ${alpha(th.palette.primary.main, 0.25)}`,
        boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)', bgcolor: 'background.paper',
        '&:focus-within': { borderColor: 'primary.main' },
      }}>
        <Stack direction="row" spacing={0.5} alignItems="flex-end">
          <Tooltip title={t('Attach an image (lab result, prescription, report)', 'أرفق صورة (نتيجة تحليل، روشتة، تقرير)')}>
            <span>
              <IconButton component="label" disabled={busy || recording} color="primary">
                <ImageOutlinedIcon />
                <input type="file" hidden accept="image/*" onChange={onPickImage} />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={recording ? t('Stop recording', 'وقّف التسجيل') : t('Ask by voice', 'اسأل بصوتك')}>
            <span>
              <IconButton onClick={toggleRecording} disabled={busy || transcribing} color={recording ? 'error' : 'primary'}
                sx={recording ? { bgcolor: (th) => alpha(th.palette.error.main, 0.1), animation: 'askPulse 1.2s infinite' } : undefined}>
                {transcribing ? <CircularProgress size={20} /> : recording ? <StopRoundedIcon /> : <MicRoundedIcon />}
              </IconButton>
            </span>
          </Tooltip>
          <TextField
            inputRef={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            fullWidth multiline minRows={1} maxRows={6} variant="standard"
            placeholder={recording ? `${t('Listening…', 'بسمعك…')} ${fmtTime(recordingTime)}` : t('Ask about a patient, a diagnosis, a drug or your schedule…', 'اسأل عن مريض، تشخيص، دواء أو مواعيدك…')}
            InputProps={{ disableUnderline: true, sx: { py: 1, px: 0.5, fontSize: '0.95rem' } }}
          />
          <IconButton onClick={send} disabled={busy || ocrBusy || transcribing || (!recording && !text.trim() && !attachments.some((a) => a.text))}
            aria-label={t('Send', 'إرسال')}
            sx={{
              width: 44, height: 44, borderRadius: 3, color: '#fff',
              background: (th) => `linear-gradient(135deg, ${th.palette.primary.main}, ${th.palette.primary.dark})`,
              '&:hover': { filter: 'brightness(1.08)' },
              '&.Mui-disabled': { background: (th) => alpha(th.palette.action.disabled, 0.15), color: 'action.disabled' },
            }}>
            {busy ? <CircularProgress size={20} color="inherit" /> : <SendRoundedIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />}
          </IconButton>
        </Stack>
      </Paper>
      <Typography variant="caption" color="text.secondary" textAlign="center">
        {t('Shafy supports, not replaces, your clinical judgement. Verify doses and critical values.', 'شافي بيساعدك ومش بديل عن قرارك الطبي. راجع الجرعات والقيم المهمة.')}
      </Typography>

      <Box component="style">{`
        @keyframes askIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @keyframes askDot { 0%, 80%, 100% { transform: scale(0); opacity: .4; } 40% { transform: scale(1); opacity: 1; } }
        @keyframes askPulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(211,47,47,.35); } 50% { box-shadow: 0 0 0 8px rgba(211,47,47,0); } }
      `}</Box>

      <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack((s) => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={snack.severity} onClose={() => setSnack((s) => ({ ...s, open: false }))}>{snack.msg}</Alert>
      </Snackbar>
    </Box>
  );
}
