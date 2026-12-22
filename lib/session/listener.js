// Continuous listening for a whole visit on top of the browser's SpeechRecognition.
// The browser ends recognition by itself after silence; this restarts it until stop() is called
// and never loses a phrase that was already on screen.

const FATAL = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported']);
const MAX_QUICK_ENDS = 5;

/**
 * @param growingFinals Android Chrome reports the same phrase as several final results that keep
 *   growing ("عندي", "عندي صداع"); when true a longer version replaces the previous phrase.
 * onStatus: 'listening' | 'stopped' | 'stalled' | a SpeechRecognition error name.
 */
export function createSessionListener({
  Recognition, lang = 'ar-EG', growingFinals = false,
  onPhrase, onReplaceLast, onInterim, onStatus,
  now = () => Date.now(), schedule = (fn) => setTimeout(fn, 250),
}) {
  let rec = null;
  let wanted = false;
  let quickEnds = 0;
  let resolveStop = null;

  const finish = (status) => {
    wanted = false;
    rec = null;
    onInterim?.('');
    onStatus?.(status);
    resolveStop?.();
    resolveStop = null;
  };

  const run = () => {
    if (!wanted) return;
    const current = new Recognition();
    const startedAt = now();
    let pending = '';
    let last = '';
    let heard = false;
    let fatal = null;
    current.lang = lang;
    current.continuous = true;
    current.interimResults = true;

    current.onresult = (ev) => {
      let live = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const result = ev.results[i];
        const text = String(result?.[0]?.transcript || '').trim();
        if (!result?.isFinal) { live += ` ${text}`; continue; }
        if (!text) continue;
        heard = true;
        if (growingFinals && last && text.startsWith(last)) {
          if (text !== last) onReplaceLast?.(text);
        } else {
          onPhrase?.(text);
        }
        last = text;
      }
      pending = live.trim();
      onInterim?.(pending);
    };
    current.onerror = (ev) => { if (FATAL.has(ev?.error)) fatal = ev.error; };
    current.onend = () => {
      if (rec !== current) return;
      if (pending && !(growingFinals && last.startsWith(pending))) { heard = true; onPhrase?.(pending); }
      pending = '';
      onInterim?.('');
      if (fatal) { finish(fatal); return; }
      if (!wanted) { finish('stopped'); return; }
      quickEnds = heard || now() - startedAt > 1000 ? 0 : quickEnds + 1;
      if (quickEnds >= MAX_QUICK_ENDS) { finish('stalled'); return; }
      schedule(run);
    };

    rec = current;
    try {
      current.start();
      onStatus?.('listening');
    } catch {
      finish('stalled');
    }
  };

  return {
    start() {
      if (wanted) return;
      wanted = true;
      quickEnds = 0;
      run();
    },
    /** Resolves once the recognizer has delivered its last words. */
    stop() {
      if (!wanted) return Promise.resolve();
      wanted = false;
      const current = rec;
      return new Promise((resolve) => {
        resolveStop = resolve;
        const timer = setTimeout(() => { if (rec === current && resolveStop) current?.onend?.(); }, 2500);
        const done = resolveStop;
        resolveStop = () => { clearTimeout(timer); done(); };
        try { current.stop(); } catch { finish('stopped'); }
      });
    },
  };
}
