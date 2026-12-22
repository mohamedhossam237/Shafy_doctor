'use client';
import * as React from 'react';
import { Box, Button, Typography } from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import StopIcon from '@mui/icons-material/Stop';

const getRecognition = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

/**
 * Dictation in Egyptian Arabic (ar-EG) with the browser's speech recognition (Chrome / Edge).
 * Shows the live transcript and hands the full text to `onText` when the doctor stops.
 */
export default function DictationButton({ onText, onError, onListeningChange, disabled = false, isArabic = true }) {
  const [listening, setListening] = React.useState(false);
  const [interim, setInterim] = React.useState('');
  const [supported, setSupported] = React.useState(true);
  const recRef = React.useRef(null);
  const finals = React.useRef([]);
  const onTextRef = React.useRef(onText);
  const onErrorRef = React.useRef(onError);
  onTextRef.current = onText;
  onErrorRef.current = onError;
  const t = (ar, en) => (isArabic ? ar : en);

  React.useEffect(() => {
    setSupported(!!getRecognition());
    return () => recRef.current?.abort?.();
  }, []);

  const listeningRef = React.useRef(onListeningChange);
  listeningRef.current = onListeningChange;
  React.useEffect(() => { listeningRef.current?.(listening); }, [listening]);
  React.useEffect(() => () => listeningRef.current?.(false), []);

  const start = () => {
    const Recognition = getRecognition();
    if (!Recognition) {
      onErrorRef.current?.(t('المتصفح ده مش بيدعم الإملاء الصوتي. استخدم Chrome أو Edge.', 'This browser does not support dictation. Use Chrome or Edge.'));
      return;
    }
    const rec = new Recognition();
    rec.lang = 'ar-EG';
    rec.continuous = true;
    rec.interimResults = true;
    finals.current = [];
    setInterim('');

    rec.onresult = (ev) => {
      let live = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const text = r[0]?.transcript || '';
        if (r.isFinal) {
          if (text.trim()) finals.current.push(text.trim());
        } else {
          live += text;
        }
      }
      setInterim(live);
    };
    rec.onerror = (ev) => {
      if (ev?.error === 'no-speech' || ev?.error === 'aborted') return;
      onErrorRef.current?.(ev?.error === 'not-allowed'
        ? t('لازم تسمح للمتصفح يستخدم المايك.', 'Allow the browser to use the microphone.')
        : t(`حصلت مشكلة في التعرّف على الصوت (${ev?.error || 'خطأ'}).`, `Speech recognition failed (${ev?.error || 'error'}).`));
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      const all = finals.current.join(' ').trim();
      finals.current = [];
      setInterim('');
      if (all) onTextRef.current?.(all);
    };

    try {
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch (e) {
      onErrorRef.current?.(e?.message || t('تعذر تشغيل المايك', 'Could not start the microphone'));
    }
  };

  const stop = () => recRef.current?.stop();

  return (
    <Box>
      <Button
        fullWidth variant="contained" disabled={disabled && !listening} onClick={listening ? stop : start}
        startIcon={listening ? <StopIcon /> : <MicIcon />}
        sx={{
          py: 1.5, borderRadius: 3, fontWeight: 900, textTransform: 'none',
          bgcolor: listening ? '#dc2626' : '#7c3aed', '&:hover': { bgcolor: listening ? '#b91c1c' : '#6d28d9' },
          animation: listening ? 'dictPulse 1.2s ease-in-out infinite' : 'none',
          '@keyframes dictPulse': { '0%,100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0.4)' }, '50%': { boxShadow: '0 0 0 8px rgba(220,38,38,0)' } },
        }}
      >
        {listening ? t('وقّف وحوّل لتقرير', 'Stop and turn into a report') : t('اتكلم بالعامية وهنكتب التقرير', 'Dictate in Arabic and we will write the report')}
      </Button>
      {listening ? (
        <Typography sx={{ mt: 1, color: '#6d28d9', fontWeight: 700 }}>{interim || t('سامعك… اتكلم براحتك', 'Listening…')}</Typography>
      ) : !supported ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {t('الإملاء الصوتي محتاج Chrome أو Edge.', 'Dictation needs Chrome or Edge.')}
        </Typography>
      ) : null}
    </Box>
  );
}
