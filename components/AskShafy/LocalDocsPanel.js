// /components/AskShafy/LocalDocsPanel.js
'use client';
// Lets the doctor connect a folder of Word files on this device. The files are read and indexed
// in the browser; the parent asks `indexRef.current.search(question)` before each question.
import * as React from 'react';
import {
  Alert, Box, Button, Chip, LinearProgress, Stack, Switch, Tooltip, Typography,
} from '@mui/material';
import FolderOpenRoundedIcon from '@mui/icons-material/FolderOpenRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import LinkOffRoundedIcon from '@mui/icons-material/LinkOffRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';

export default function LocalDocsPanel({ uid, isArabic, indexRef, enabled, onEnabledChange, onReadyChange }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [status, setStatus] = React.useState(null);
  const [progress, setProgress] = React.useState(null); // { done, total, current }
  const [modelPct, setModelPct] = React.useState(null);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [canPick, setCanPick] = React.useState(true);
  const [indexReady, setIndexReady] = React.useState(false); // buttons wait for the index to open
  const fileInputRef = React.useRef(null);

  React.useEffect(() => {
    if (!uid) return undefined;
    let cancelled = false;
    let index = null;
    let offProgress = () => {};
    (async () => {
      const mod = await import('@/lib/localDocs');
      setCanPick(mod.supportsFolderPicker());
      offProgress = mod.onModelProgress(({ loaded, total }) => {
        if (total) setModelPct(loaded >= total ? null : Math.round((loaded / total) * 100));
      });
      index = await mod.createLocalDocsIndex(uid);
      if (cancelled) { index.close(); return; }
      indexRef.current = index;
      setIndexReady(true);
      const s = await index.status();
      if (cancelled) return;
      setStatus(s);
      // Pick up files added or edited since the last visit, if Chrome still grants access.
      if (s.permission === 'granted') {
        setBusy(true);
        try {
          const next = await index.refreshIfGranted(setProgress);
          if (!cancelled && next) setStatus(next);
        } catch (e) {
          if (!cancelled) setError(String(e?.message || e));
        } finally {
          if (!cancelled) { setBusy(false); setProgress(null); }
        }
      }
    })().catch((e) => !cancelled && setError(String(e?.message || e)));
    return () => {
      cancelled = true;
      offProgress();
      if (indexRef.current === index) indexRef.current = null;
      setIndexReady(false);
      index?.close();
    };
  }, [uid, indexRef]);

  React.useEffect(() => { onReadyChange?.(!!status?.chunks && !busy); }, [status, busy, onReadyChange]);

  const run = async (fn) => {
    setError('');
    setBusy(true);
    try {
      const s = await fn();
      if (s) setStatus(s);
    } catch (e) {
      if (e?.name === 'AbortError') return; // the doctor closed the picker
      setError(e?.message === 'permission-denied'
        ? t('لم يتم السماح بالوصول للمجلد.', 'Folder access was not allowed.')
        : String(e?.message || e));
    } finally {
      setBusy(false);
      setProgress(null);
      setModelPct(null);
    }
  };

  const idx = () => indexRef.current;
  const pick = () => {
    if (canPick) run(() => idx().pickFolder(setProgress));
    else fileInputRef.current?.click();
  };
  const onFiles = (e) => {
    const files = e.target.files;
    if (files?.length) run(() => idx().indexFileList(files, setProgress));
    e.target.value = '';
  };

  const connected = !!status?.folderName;
  const needsReconnect = connected && status.source === 'handle' && status.permission !== 'granted';

  return (
    <Box component="section">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        multiple
        webkitdirectory=""
        directory=""
        onChange={onFiles}
      />
      <Stack gap={1.25}>
        <Stack direction="row" sx={{ minWidth: 0 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" sx={{ fontSize: '0.98rem', fontWeight: 900, mb: 0.5, overflowWrap: 'anywhere' }}>
              {connected
                ? t(`ملفات Word من مجلد «${status.folderName}»`, `Word files from “${status.folderName}”`)
                : t('ملفات Word على جهازك', 'Word files on your computer')}
            </Typography>
            <Stack direction="row" gap={0.75} alignItems="flex-start">
              <LockRoundedIcon sx={{ fontSize: 14, color: 'text.secondary', mt: '3px' }} />
              <Typography variant="caption" color="text.secondary">
                {connected
                  ? t(
                    `${status.files} ملف و${status.chunks} فقرة. الفهرسة على جهازك، وبيتبعت لشافي بس أقرب الفقرات لسؤالك`,
                    `${status.files} files, ${status.chunks} passages. Indexed on this device; only the passages closest to your question are sent`
                  )
                  : t('اختار مجلد وشافي يجاوب منه. الملفات بتتقري على جهازك، وبيتبعت بس أقرب الفقرات لسؤالك.', 'Choose a folder and Shafy can answer from it. Files are read on this device; only the passages closest to your question are sent.')}
              </Typography>
            </Stack>
          </Box>
        </Stack>

        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          {connected && (
            <Tooltip title={t('استخدام ملفاتي في الإجابات', 'Use my files in answers')}>
              <Switch size="small" checked={enabled} onChange={(e) => onEnabledChange(e.target.checked)} />
            </Tooltip>
          )}
          {needsReconnect ? (
            <Button size="small" variant="contained" startIcon={<SyncRoundedIcon />} disabled={busy || !indexReady}
              onClick={() => run(() => idx().reconnect(setProgress))}>
              {t('السماح بالوصول مرة أخرى', 'Allow access again')}
            </Button>
          ) : connected && status.source === 'handle' ? (
            <Button size="small" variant="outlined" startIcon={<SyncRoundedIcon />} disabled={busy || !indexReady}
              onClick={() => run(() => idx().reconnect(setProgress))}>
              {t('تحديث', 'Refresh')}
            </Button>
          ) : null}
          <Button size="small" variant={connected ? 'text' : 'outlined'} startIcon={<FolderOpenRoundedIcon />}
            disabled={busy || !indexReady} onClick={pick}>
            {connected
              ? (status.source === 'files' ? t('اختيار المجلد لتحديثه', 'Pick folder to refresh') : t('تغيير المجلد', 'Change folder'))
              : t('اختيار مجلد', 'Choose folder')}
          </Button>
          {connected && (
            <Tooltip title={t('فصل المجلد ومسح الفهرس من الجهاز', 'Disconnect and delete the index from this device')}>
              <span>
                <Button size="small" color="inherit" disabled={busy || !indexReady} onClick={() => run(async () => { await idx().forget(); return idx().status(); })}>
                  <LinkOffRoundedIcon fontSize="small" />
                </Button>
              </span>
            </Tooltip>
          )}
        </Stack>
      </Stack>

      {busy && (
        <Box sx={{ mt: 1 }}>
          <LinearProgress
            variant={modelPct != null || progress?.total ? 'determinate' : 'indeterminate'}
            value={modelPct != null ? modelPct : progress?.total ? (progress.done / progress.total) * 100 : 0}
          />
          <Typography variant="caption" color="text.secondary">
            {modelPct != null
              ? t(`تحميل موديل البحث لأول مرة (حوالي 120 ميجا)… ${modelPct}%`, `Downloading the search model the first time (~120 MB)… ${modelPct}%`)
              : progress?.total
                ? t(`فهرسة ${progress.done}/${progress.total}: ${progress.current}`, `Indexing ${progress.done}/${progress.total}: ${progress.current}`)
                : t('جارٍ فحص المجلد…', 'Checking the folder…')}
          </Typography>
        </Box>
      )}

      {!!(status?.oldDoc || status?.failed?.length) && (
        <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
          {!!status.oldDoc && (
            <Chip size="small" color="warning" variant="outlined"
              label={t(`${status.oldDoc} ملف .doc قديم لم يُقرأ — احفظه بصيغة .docx`, `${status.oldDoc} old .doc files skipped — save them as .docx`)} />
          )}
          {status.failed.slice(0, 3).map((f) => (
            <Chip key={f.path} size="small" color="error" variant="outlined" label={t(`تعذرت قراءة ${f.path}`, `Could not read ${f.path}`)} />
          ))}
        </Stack>
      )}
      {!canPick && !connected && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {t('في هذا المتصفح لازم تختار المجلد تاني كل مرة عشان تحدّث الفهرس. Chrome أو Edge بيفتكروا المجلد.',
            'In this browser, pick the folder again to refresh the index. Chrome or Edge remember the folder.')}
        </Typography>
      )}
      {error && <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError('')}>{error}</Alert>}
    </Box>
  );
}
