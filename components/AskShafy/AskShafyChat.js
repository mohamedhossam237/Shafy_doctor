// /components/AskShafy/AskShafyChat.js
'use client';

import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Alert, Avatar, Box, Button, Chip, CircularProgress, IconButton, Snackbar,
  Stack, Switch, TextField, Tooltip, Typography, alpha,
} from '@mui/material';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import MicRoundedIcon from '@mui/icons-material/MicRounded';
import StopRoundedIcon from '@mui/icons-material/StopRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
import AddCommentRoundedIcon from '@mui/icons-material/AddCommentRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import EventRepeatRoundedIcon from '@mui/icons-material/EventRepeatRounded';
import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import MedicationRoundedIcon from '@mui/icons-material/MedicationRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import FolderSharedRoundedIcon from '@mui/icons-material/FolderSharedRounded';
import HourglassTopRoundedIcon from '@mui/icons-material/HourglassTopRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import LocalDocsPanel from '@/components/AskShafy/LocalDocsPanel';
import { useAuth } from '@/providers/AuthProvider';

import { auth } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import ChatMarkdown, { dirOf } from './ChatMarkdown';
import ActionCard, { ACTION_TITLES, proposalSummary } from './ActionCard';
import ShafyMascot from './ShafyMascot';
import styles from './AskShafy.module.css';
import { executeProposal } from '@/lib/agent/execute';
import { wantsAction } from '@/lib/agent/run';

// [name, sentence put in the message box, example shown]. The parts in [brackets] are blanks the doctor fills in.
const COMMANDS = [
  { icon: EventAvailableRoundedIcon, ar: ['احجز ميعاد', 'احجز للمريض [اسم المريض] بكرة الساعة [6 مساءً]', 'احجز لمنى بكرة الساعة 6 مساءً'], en: ['Book an appointment', 'Book [patient name] tomorrow at [6 pm]', 'Book Mona tomorrow at 6 pm'] },
  { icon: EventRepeatRoundedIcon, ar: ['انقل أو الغي ميعاد', 'انقل ميعاد [اسم المريض] ليوم [الخميس] الساعة [7 مساءً]', 'انقل ميعاد منى ليوم الخميس الساعة 7 مساءً'], en: ['Move or cancel an appointment', 'Move [patient name] to [Thursday] at [7 pm]', 'Move Mona to Thursday at 7 pm'] },
  { icon: EventBusyRoundedIcon, ar: ['سجّل إن المريض ماجاش', '[اسم المريض] ماجاش النهارده', 'منى ماجتش النهارده'], en: ['Record a no-show', 'Mark [patient name] as no-show today', 'Mona did not come today'] },
  { icon: PersonAddAltRoundedIcon, ar: ['ضيف مريض جديد', 'ضيف مريض جديد [الاسم] تليفونه [رقم التليفون]', 'ضيف سارة أحمد، تليفونها 01…'], en: ['Add a patient', 'Add a new patient [name], phone [number]', 'Add Sara Ahmed, phone 01…'] },
  { icon: MedicationRoundedIcon, ar: ['اكتب روشتة أو تقرير', 'اكتب روشتة للمريض [اسم المريض]: [الدواء والجرعة والمدة]', 'اكتب روشتة لمنى: أوجمنتين 1 جم'], en: ['Write a prescription or report', 'Write a prescription for [patient name]: [drug, dose, duration]', 'Write Mona a prescription: Augmentin 1 g'] },
  { icon: EditNoteRoundedIcon, ar: ['حدّث ملف مريض', 'ضيف حساسية [بنسلين] للمريض [اسم المريض]', 'ضيف حساسية بنسلين لمنى'], en: ['Update a patient file', 'Add [penicillin] allergy to [patient name]', 'Add a penicillin allergy to Mona'] },
  { icon: WhatsAppIcon, ar: ['جهّز رسالة واتساب', 'ابعت واتساب للمريض [اسم المريض] [فكّره بميعاده بكرة]', 'ابعت واتساب لمنى فكّرها بميعادها'], en: ['Prepare a WhatsApp message', 'Send [patient name] a WhatsApp: [reminder for tomorrow]', 'Send Mona a reminder on WhatsApp'] },
  { icon: FolderSharedRoundedIcon, ar: ['افتح ملف أو صفحة', 'افتح ملف [اسم المريض]', 'افتح ملف منى'], en: ['Open a file or page', 'Open the file of [patient name]', 'Open Mona’s file'] },
];
const BLANK = /\[[^\]]+\]/;

const QUESTIONS = [
  { en: 'What free slots do I have tomorrow?', ar: 'إيه المواعيد الفاضية عندي بكرة؟' },
  { en: 'Summarize my day: today\'s appointments and anything I should watch', ar: 'لخّص يومي: مواعيد النهارده وأي حاجة محتاج أنتبه لها' },
  { en: 'How much did I earn this month?', ar: 'دخلي كام الشهر ده؟' },
  { en: 'Which patients have abnormal lab results this month?', ar: 'مين من المرضى عنده نتائج تحاليل غير طبيعية الشهر ده؟' },
  { en: 'Metformin dosing and contraindications', ar: 'جرعة الميتفورمين وموانع استخدامه' },
];
const DENTAL_QUESTIONS = [
  { en: 'What free slots do I have tomorrow?', ar: 'إيه المواعيد الفاضية عندي بكرة؟' },
  { en: 'Summarize my dental procedures booked for today', ar: 'لخّص إجراءات الأسنان المحجوزة النهارده' },
  { en: 'Break down this month’s revenue by dental procedure', ar: 'حلّل إيراد الشهر حسب إجراء الأسنان' },
  { en: 'Find guidelines for dental extraction in patients taking anticoagulants', ar: 'هات إرشادات خلع الأسنان لمرضى أدوية السيولة من المصادر' },
  { en: 'Explain dental implants and bridges in simple terms for a patient', ar: 'اشرح للمريض الزرعة والجسر بكلام بسيط' },
];

const ACTION_LOADING = { en: 'Finding the records and preparing the action…', ar: 'بدوّر على السجلات وبجهّز العملية…' };
const LOADING_STEPS = [
  { en: 'Reading your clinic records…', ar: 'بقرأ سجلات العيادة…' },
  { en: 'Checking trusted medical sources…', ar: 'بدوّر في المصادر الطبية الموثوقة…' },
  { en: 'Writing the answer…', ar: 'بكتب الإجابة…' },
];

const storageKey = (uid) => `shafy-doctor-ask:${uid}`;
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function SourcesPanel({ sources, t }) {
  const cited = sources.filter((s) => s.cited);
  const shown = cited.length ? cited : sources;
  if (!shown.length) return null;
  return (
    <Box sx={{ mt: 1.25, pt: 1.25, borderTop: '1px dashed', borderColor: 'divider' }}>
      <Stack direction="row" gap={0.75} alignItems="center" sx={{ mb: 0.75 }}>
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
              display: 'flex', gap: 1, alignItems: 'flex-start', p: 1, borderRadius: '10px', textDecoration: 'none',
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
  const router = useRouter();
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
  const [asideOpen, setAsideOpen] = React.useState(false);
  const [preparing, setPreparing] = React.useState(false); // the current request is an action, not a question
  const [runningAll, setRunningAll] = React.useState(false);
  const onPage = React.useRef(true); // false once the doctor has left; a late reply must not move them
  React.useEffect(() => { onPage.current = true; return () => { onPage.current = false; }; }, []);
  const confirmers = React.useRef(new Map()); // proposal id → its card's own confirm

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
    if (!el) return;
    // The latest request goes to the top, so its reply is read from the start. Confirming a card does not move the page.
    const mine = [...el.querySelectorAll('[data-mine]')].at(-1);
    el.scrollTo(mine ? { top: el.scrollTop + mine.getBoundingClientRect().top - el.getBoundingClientRect().top - 16, behavior: 'smooth' } : { top: 0 });
  }, [messages.length, busy]);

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
    setPreparing(Boolean(patientChoice) || (!ocrTexts.length && wantsAction(shown, history)));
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
          localDocuments: localSources, enable_actions: true, action_set: 2, selected_patient_id: patientChoice,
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
        ...(j.agent ? { agent: true, data: null, question: shown, proposals: j.proposals || [], choices: j.choices || null, steps: j.steps || [], links: j.links || [], selectedPatientId: patientChoice } : {}),
      }]);
      // "Open Mona's file" goes straight there. Not for a question carried in the address, which would run again on Back.
      if (j.links?.length === 1 && !j.proposals?.length && !j.text && !initialQuestion && onPage.current) router.push(withLang(j.links[0].href));
      if (audio) playAudio(id, audio);
    } catch (e) {
      setFailed({ question: shown, ocrTexts, before, selectedPatientId });
      setMessages((m) => [...m, { id: newId(), role: 'assistant', error: true, text: e?.message || t('Could not complete the request.', 'تعذّر إكمال الطلب.'), at: Date.now() }]);
    } finally {
      setBusy(false);
    }
  }, [messages, apiLang, useSources, voiceReplies, playAudio, localEnabled, localReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const withLang = (href) => `${href}?lang=${apiLang}`;

  // A question passed from another page (e.g. /ask-shafy?q=...).
  React.useEffect(() => {
    if (askedInitial.current || !initialQuestion || !user?.uid) return;
    askedInitial.current = true;
    ask(initialQuestion, [], []);
  }, [initialQuestion, user?.uid, ask]);

  /** Selects the first blank of a command. False when nothing is left to fill in. */
  const selectBlank = (value) => {
    const blank = value.match(BLANK);
    if (!blank) return false;
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(blank.index, blank.index + blank[0].length);
    });
    return true;
  };
  const fillCommand = (sentence) => { setText(sentence); selectBlank(sentence); };

  const send = () => {
    if (busy || ocrBusy || transcribing) return;
    if (recording) { recorderRef.current?.stop(); return; }
    if (selectBlank(text)) return;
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

  const actions = messages.flatMap((m) => m.proposals || []);
  const waiting = actions.filter((p) => p.status === 'pending').length;
  const shafyState = busy || runningAll ? 'working' : waiting ? 'waiting' : 'idle';
  const loading = preparing ? ACTION_LOADING : LOADING_STEPS[!useSources && loadingStep === 1 ? 0 : loadingStep];
  const statusText = busy ? t(loading.en, loading.ar)
    : waiting ? t(`${waiting} waiting for your confirmation`, waiting === 1 ? 'عملية واحدة مستنية تأكيدك' : waiting === 2 ? 'عمليتين مستنيين تأكيدك' : `${waiting} عمليات مستنية تأكيدك`)
      : t('Ready', 'جاهز');

  /** Runs, one by one, the cards that have no warning. WhatsApp needs the doctor's own click to open. */
  const batchOf = (m) => (m.proposals || []).filter((p) => p.status === 'pending' && !p.warning && p.type !== 'draft_whatsapp');
  const confirmAll = async (m) => {
    setRunningAll(true);
    for (const p of batchOf(m)) await confirmers.current.get(p.id)?.();
    setRunningAll(false);
  };
  const showAction = (id) => {
    setAsideOpen(false);
    document.getElementById(`action-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div dir={isArabic ? 'rtl' : 'ltr'} className={styles.shell}>
      <section className={styles.main} aria-label={t('Shafy AI', 'شافي AI')}>
        <header className={styles.head}>
          <span className={styles.headFace}><ShafyMascot size={42} state={shafyState} /></span>
          <div className={styles.headText}>
            <div className={styles.headName}>{t('Shafy AI', 'شافي AI')}</div>
            <div className={styles.headState} data-state={shafyState} role="status">{statusText}</div>
          </div>
          {!empty && (
            <Button size="small" startIcon={<AddCommentRoundedIcon />} onClick={newChat} disabled={busy || runningAll}>
              {t('New chat', 'محادثة جديدة')}
            </Button>
          )}
          <IconButton className={styles.asideToggle} onClick={() => setAsideOpen((v) => !v)} aria-expanded={asideOpen} aria-controls="shafy-aside" aria-label={t('Actions and settings', 'العمليات والإعدادات')}>
            {asideOpen ? <CloseRoundedIcon /> : <TuneRoundedIcon />}
          </IconButton>
        </header>

        <div ref={scrollRef} className={styles.scroll}>
          {empty && !busy ? (
            <div className={styles.start}>
              <div>
                <h2 className={styles.startTitle}>{t('Tell me what needs doing, doctor.', 'قولّي أعمل إيه يا دكتور')}</h2>
                <p className={styles.startLead}>
                  {t('I find the patient, check your appointments and prepare everything. You review and confirm; nothing is saved before that.',
                    'بدوّر على المريض وبراجع مواعيدك وبجهّز كل حاجة، وإنت بتراجع وتأكّد. مفيش حاجة بتتحفظ قبل تأكيدك.')}
                </p>
              </div>
              <div className={styles.stage}><ShafyMascot variant="full" size={176} /></div>
              <ul className={styles.commands}>
                {COMMANDS.map((c) => {
                  const [name, say, example] = isArabic ? c.ar : c.en;
                  return (
                    <li key={c.en[0]}>
                      <button type="button" className={styles.command} onClick={() => fillCommand(say)}>
                        <c.icon />
                        <span>
                          <span className={styles.commandName}>{name}</span>
                          <span className={styles.commandSay}>{example}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className={styles.asks}>
                <div className={styles.asksTitle}>{t('Or ask me', 'أو اسألني')}</div>
                <div className={styles.askRow}>
                  {(isDentist ? DENTAL_QUESTIONS : QUESTIONS).map((q) => (
                    <button key={q.en} type="button" className={styles.askBtn} onClick={() => ask(t(q.en, q.ar))}>{t(q.en, q.ar)}</button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className={styles.thread}>
              {messages.map((m, i) => {
                const last = i === messages.length - 1;
                if (m.role === 'user') {
                  return (
                    <div key={m.id || i} className={styles.mine} data-mine dir={dirOf(m.text)}>
                      {m.text}
                      {m.images ? <span className={styles.mineNote}>{t('with image', 'مع صورة')}</span> : null}
                    </div>
                  );
                }
                const batch = m.agent ? batchOf(m) : [];
                return (
                  <div key={m.id || i} className={styles.reply}>
                    <span className={`${styles.face}${m.error ? ` ${styles.faceError}` : ''}`}><ShafyMascot size={35} state={m.error || (m.proposals || []).some((p) => p.status === 'pending') ? 'waiting' : 'idle'} /></span>
                    <div className={styles.replyBody}>
                      {m.steps?.length > 0 && (
                        <ul className={styles.steps} aria-label={t('What Shafy did', 'اللي شافي عمله')}>
                          {m.steps.map((x) => <li key={x}><CheckRoundedIcon />{x}</li>)}
                        </ul>
                      )}
                      {m.error
                        ? <Typography dir={dirOf(m.text)} color="error.dark" fontWeight={600}>{m.text}</Typography>
                        : m.text ? <ChatMarkdown text={m.text} sources={m.sources} /> : null}
                      {m.agent && (
                        <div className={styles.cards}>
                          {m.proposals.map((p) => (
                            <div key={p.id} id={`action-${p.id}`}>
                              <ActionCard proposal={p} isArabic={isArabic} onChange={(next) => updateProposal(m.id, next)} execute={(x) => executeProposal(x, auth.currentUser?.uid)}
                                registerConfirm={(fn) => { if (fn) confirmers.current.set(p.id, fn); else confirmers.current.delete(p.id); }} />
                            </div>
                          ))}
                          {batch.length > 1 && (
                            <div className={styles.batch}>
                              <Button variant="contained" onClick={() => confirmAll(m)} disabled={runningAll}>
                                {runningAll ? <CircularProgress size={18} color="inherit" /> : t(`Confirm all ${batch.length}`, `أكّد الـ${batch.length} مع بعض`)}
                              </Button>
                              {m.proposals.some((p) => p.status === 'pending' && p.warning) && <Typography variant="body2" color="text.secondary">{t('The ones with a warning are confirmed on their own.', 'اللي عليه تنبيه بتأكّده لوحده.')}</Typography>}
                            </div>
                          )}
                          {m.links?.length > 0 && (
                            <Stack direction="row" gap={1} flexWrap="wrap">
                              {m.links.map((l) => <Button key={l.href} variant="outlined" startIcon={<OpenInNewRoundedIcon />} onClick={() => router.push(withLang(l.href))}>{t(`Open ${l.label}`, `افتح ${l.label}`)}</Button>)}
                            </Stack>
                          )}
                          {m.choices?.length > 0 && (
                            <>
                              <Typography fontWeight={800}>{t('Which patient do you mean?', 'تقصد أنهي مريض؟')}</Typography>
                              <Stack direction="row" flexWrap="wrap" gap={1}>
                                {m.choices.map((c) => (
                                  <Button key={c.id} variant="outlined" disabled={busy || !last} onClick={() => ask(m.question, [], messages.slice(0, -2), c.id)}>
                                    {c.name}{c.age != null ? `، ${c.age} ${t('y', 'سنة')}` : ''}{c.phoneEnd ? ` (\u2066…${c.phoneEnd}\u2069)` : ''}
                                  </Button>
                                ))}
                              </Stack>
                            </>
                          )}
                        </div>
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
                        <Stack direction="row" gap={0.75} alignItems="flex-start" sx={{ cursor: 'help' }}>
                          <DescriptionRoundedIcon sx={{ fontSize: 16, color: 'primary.main', mt: '2px' }} />
                          <Typography variant="caption" sx={{ lineHeight: 1.5 }}>
                            <b>[{s.ref}] {s.file}</b> — {s.text.length > 140 ? `${s.text.slice(0, 140)}…` : s.text}
                          </Typography>
                        </Stack>
                      </Tooltip>
                    ))}
                  </Stack>
                )}
                      <div className={styles.replyTools}>
                        {!m.error && m.text && (
                          <Tooltip title={copiedId === m.id ? t('Copied', 'اتنسخ') : t('Copy', 'نسخ')}>
                            <IconButton size="small" aria-label={t('Copy', 'نسخ')} onClick={() => copy(m.id, m.text)}>
                              {copiedId === m.id ? <CheckRoundedIcon sx={{ fontSize: 16 }} color="success" /> : <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />}
                            </IconButton>
                          </Tooltip>
                        )}
                        {m.audio && (
                          <Tooltip title={t('Play', 'تشغيل')}>
                            <IconButton size="small" aria-label={t('Play', 'تشغيل')} onClick={() => playAudio(m.id, m.audio)} color={playingId === m.id ? 'primary' : 'default'}>
                              {playingId === m.id ? <PauseRoundedIcon sx={{ fontSize: 18 }} /> : <PlayArrowRoundedIcon sx={{ fontSize: 18 }} />}
                            </IconButton>
                          </Tooltip>
                        )}
                        {m.error && last && failed && (
                          <Button size="small" startIcon={<ReplayRoundedIcon />} onClick={() => ask(failed.question, failed.ocrTexts, failed.before, failed.selectedPatientId)} disabled={busy}>
                            {t('Try again', 'حاول تاني')}
                          </Button>
                        )}
                        {!m.error && m.data && (
                          <span>
                            {m.data.unavailable
                              ? t('Clinic records could not be loaded for this answer.', 'مقدرتش أحمّل بيانات العيادة للإجابة دي.')
                              : t(`Read ${m.data.patients} patients, ${m.data.reports} reports and ${m.data.appointments} appointments`,
                                `قريت ${m.data.patients} مريض و${m.data.reports} تقرير و${m.data.appointments} موعد`)}
                          </span>
                        )}
                        <span>{timeOf(m.at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {busy && (
                <div className={styles.reply}>
                  <span className={styles.face}><ShafyMascot size={35} state="working" /></span>
                  <div className={`${styles.replyBody} ${styles.working}`}>{t(loading.en, loading.ar)}</div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={styles.dock}>
          {!!attachments.length && (
            <div className={styles.files}>
              {attachments.map((a) => (
                <Chip key={a.id}
                  avatar={<Avatar variant="rounded" src={a.url} />}
                  label={a.status === 'reading' ? t('Reading image…', 'بقرأ الصورة…') : a.status === 'failed' ? t('Unreadable', 'مش مقروءة') : a.name}
                  color={a.status === 'failed' ? 'warning' : 'default'}
                  onDelete={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                  deleteIcon={<CloseRoundedIcon />} />
              ))}
            </div>
          )}
          <div className={styles.box}>
            <Tooltip title={t('Attach an image (lab result, prescription, report)', 'أرفق صورة (نتيجة تحليل، روشتة، تقرير)')}>
              <span>
                <IconButton component="label" disabled={busy || recording} color="primary" aria-label={t('Attach an image', 'أرفق صورة')}>
                  <ImageOutlinedIcon />
                  <input type="file" hidden accept="image/*" onChange={onPickImage} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={recording ? t('Stop recording', 'وقّف التسجيل') : t('Speak', 'اتكلم')}>
              <span>
                <IconButton onClick={toggleRecording} disabled={busy || transcribing} color={recording ? 'error' : 'primary'} className={recording ? styles.recording : undefined} aria-label={recording ? t('Stop recording', 'وقّف التسجيل') : t('Speak', 'اتكلم')}>
                  {transcribing ? <CircularProgress size={20} /> : recording ? <StopRoundedIcon /> : <MicRoundedIcon />}
                </IconButton>
              </span>
            </Tooltip>
            <TextField
              inputRef={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
                if (e.key === 'Tab' && !e.shiftKey && selectBlank(text)) e.preventDefault();
              }}
              fullWidth multiline minRows={1} maxRows={6} variant="standard"
              placeholder={recording ? `${t('Listening…', 'بسمعك…')} ${fmtTime(recordingTime)}` : t('Tell Shafy what to do, or ask a question', 'اطلب من شافي ينفّذ حاجة، أو اسأله')}
              InputProps={{ disableUnderline: true, sx: { py: 1, px: 0.5, fontSize: '1rem' } }}
              inputProps={{ 'aria-label': t('Message to Shafy', 'رسالتك لشافي') }}
            />
            <IconButton onClick={send} disabled={busy || ocrBusy || transcribing || (!recording && !text.trim() && !attachments.some((a) => a.text))}
              aria-label={t('Send', 'إرسال')}
              sx={{
                width: 44, height: 44, borderRadius: '13px', color: '#fff', bgcolor: 'primary.main',
                '&:hover': { bgcolor: 'primary.dark' },
                '&.Mui-disabled': { bgcolor: (th) => alpha(th.palette.action.disabled, 0.12), color: 'action.disabled' },
              }}>
              {busy ? <CircularProgress size={20} color="inherit" /> : <SendRoundedIcon sx={{ transform: isArabic ? 'scaleX(-1)' : 'none' }} />}
            </IconButton>
          </div>
          <p className={styles.note}>{t('Shafy supports, not replaces, your clinical judgement. Verify doses and critical values.', 'شافي بيساعدك ومش بديل عن قرارك الطبي. راجع الجرعات والقيم المهمة.')}</p>
        </div>
      </section>

      <aside id="shafy-aside" className={styles.aside} data-open={asideOpen}>
        <section>
          <h2 className={styles.asideTitle}>{t('Actions in this chat', 'عمليات المحادثة')}</h2>
          {actions.length ? (
            <ul className={styles.log}>
              {actions.map((p) => {
                const [Icon, color, state] = {
                  done: [CheckCircleRoundedIcon, 'success', t('Done', 'اتنفذت')],
                  cancelled: [BlockRoundedIcon, 'disabled', t('Dismissed', 'اتجاهلت')],
                }[p.status] || [HourglassTopRoundedIcon, 'warning', t('Waiting for you', 'مستنية تأكيدك')];
                return (
                  <li key={p.id}>
                    <button type="button" className={styles.logItem} onClick={() => showAction(p.id)}>
                      <Icon color={color} />
                      <span>
                        <strong>{ACTION_TITLES[p.type]?.[isArabic ? 0 : 1]}</strong>
                        <small>{[p.target?.patientName || p.args?.name, state].filter(Boolean).join(t(', ', '، '))}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={styles.asideEmpty}>{t('Everything you ask Shafy to do appears here with its status.', 'أي حاجة تطلب من شافي ينفّذها هتظهر هنا بحالتها.')}</p>
          )}
        </section>

        <section>
          <h2 className={styles.asideTitle}>{t('How Shafy answers', 'شافي بيجاوب إزاي')}</h2>
          <label className={styles.pref}>
            <span>{t('Trusted medical sources', 'مصادر طبية موثوقة')}<small>MedlinePlus, PubMed, FDA</small></span>
            <Switch size="small" checked={useSources} onChange={(e) => setUseSources(e.target.checked)} />
          </label>
          <label className={styles.pref}>
            <span>{t('Read answers aloud', 'اقرأ الرد بصوت')}</span>
            <Switch size="small" checked={voiceReplies} onChange={(e) => setVoiceReplies(e.target.checked)} />
          </label>
        </section>

        <LocalDocsPanel
          uid={user?.uid}
          isArabic={isArabic}
          indexRef={localIndexRef}
          enabled={localEnabled}
          onEnabledChange={changeLocalEnabled}
          onReadyChange={setLocalReady}
        />
      </aside>

      <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack((s) => ({ ...s, open: false }))} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={snack.severity} onClose={() => setSnack((s) => ({ ...s, open: false }))}>{snack.msg}</Alert>
      </Snackbar>
    </div>
  );
}
