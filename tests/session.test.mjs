import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionListener } from '../lib/session/listener.js';
import { clearDraft, loadDraft, saveDraft } from '../lib/session/draft.js';
import { buildReport, complaintText, labelSpeakers, validateReport, mergeSessions } from '../lib/session/report.js';

// ---- A stand-in for the browser's recognizer ----
function setup(options = {}) {
  const made = [];
  class Rec {
    constructor() { made.push(this); }
    start() { this.started = true; }
    stop() { this.onend?.(); }
    abort() { this.onend?.(); }
    say(text, isFinal = true, index = 0) {
      const results = [];
      results[index] = Object.assign([{ transcript: text }], { isFinal });
      this.onresult({ resultIndex: index, results });
    }
  }
  const log = { phrases: [], status: [] };
  let time = 0;
  const listener = createSessionListener({
    Recognition: Rec, now: () => time, schedule: (fn) => fn(),
    onPhrase: (p) => log.phrases.push(p),
    onReplaceLast: (p) => { log.phrases[log.phrases.length - 1] = p; },
    onStatus: (s) => log.status.push(s),
    ...options,
  });
  return { listener, made, log, tick: (ms) => { time += ms; } };
}

test('restarts by itself when the browser ends after silence', () => {
  const { listener, made, log, tick } = setup();
  listener.start();
  made[0].say('عندي صداع');
  tick(9000);
  made[0].onend();
  assert.equal(made.length, 2);
  made[1].say('من امبارح');
  assert.deepEqual(log.phrases, ['عندي صداع', 'من امبارح']);
});

test('stop() ends the session without restarting', async () => {
  const { listener, made, log } = setup();
  listener.start();
  await listener.stop();
  assert.equal(made.length, 1);
  assert.equal(log.status.at(-1), 'stopped');
});

test('keeps an unfinished phrase when the recognizer ends', () => {
  const { listener, made, log, tick } = setup();
  listener.start();
  made[0].say('وباخد دوا ضغط', false);
  tick(5000);
  made[0].onend();
  assert.deepEqual(log.phrases, ['وباخد دوا ضغط']);
});

test('does not repeat a phrase that became final', () => {
  const { listener, made, log } = setup();
  listener.start();
  made[0].say('عندي', false);
  made[0].say('عندي كحة');
  made[0].onend();
  assert.deepEqual(log.phrases, ['عندي كحة']);
});

for (const error of ['not-allowed', 'network', 'audio-capture']) {
  test(`${error} stops the session and says why`, () => {
    const { listener, made, log } = setup();
    listener.start();
    made[0].onerror({ error });
    made[0].onend();
    assert.equal(made.length, 1);
    assert.equal(log.status.at(-1), error);
  });
}

test('gives up when the recognizer keeps ending at once', () => {
  const { listener, made, log } = setup();
  listener.start();
  for (let i = 0; i < 5; i++) made.at(-1).onend();
  assert.equal(log.status.at(-1), 'stalled');
  assert.equal(made.length, 5);
});

test('Android growing results replace the phrase instead of repeating it', () => {
  const { listener, made, log } = setup({ growingFinals: true });
  listener.start();
  made[0].say('عندي', true, 0);
  made[0].say('عندي صداع', true, 1);
  made[0].say('عندي صداع جامد', true, 2);
  assert.deepEqual(log.phrases, ['عندي صداع جامد']);
});

// ---- Draft ----
const memory = () => {
  const m = new Map();
  return {
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; },
  };
};
test('a draft is kept per visit and expires after 24 hours', () => {
  const s = memory();
  saveDraft(s, 'doc', 'a1', { phrases: [{ text: 'x' }] }, 1000);
  assert.equal(loadDraft(s, 'doc', 'a2', 2000), null);
  assert.equal(loadDraft(s, 'other', 'a1', 2000), null);
  assert.equal(loadDraft(s, 'doc', 'a1', 2000).phrases.length, 1);
  assert.equal(loadDraft(s, 'doc', 'a2', 1000 + 25 * 3600e3), null);
  assert.equal(s.length, 0, 'expired drafts of other visits are removed too');
  saveDraft(s, 'doc', 'a1', { phrases: [] }, 1000);
  clearDraft(s, 'doc', 'a1');
  assert.equal(s.length, 0);
});

// ---- Speakers and report ----
const L = (speaker, text) => ({ speaker, text });
const lines = [
  L('doctor', 'حد في العيلة عنده قلب؟'), L('patient', 'عندي صداع جامد ومعاه زغللة'),
  L('doctor', 'عندك حساسية من البنسلين؟'), L('patient', 'أيوه'), L('companion', 'وبتنسى الدوا'),
];

test('labels only change the speaker, never the words', async () => {
  const out = await labelSpeakers([{ text: 'ازيك' }, { text: 'تعبان' }, { text: 'سلام' }], async () => '```json\n{"1":"D","2":"p","3":"boss"}\n```');
  assert.deepEqual(out.map((x) => x.speaker), ['doctor', 'patient', 'unclear']);
  assert.deepEqual(out.map((x) => x.text), ['ازيك', 'تعبان', 'سلام']);
});

test('a line addressing the doctor is never labelled as the doctor', async () => {
  const out = await labelSpeakers([{ text: 'لا يا دكتور انا كويسة' }], async () => '{"1":"D"}');
  assert.equal(out[0].speaker, 'unclear');
});

test('long sessions are labelled in batches with the right line numbers', async () => {
  const phrases = Array.from({ length: 95 }, (_, i) => ({ text: `جملة ${i + 1}` }));
  const out = await labelSpeakers(phrases, async (messages) => {
    const nums = [...messages.at(-1).content.split('LINES:')[1].matchAll(/^(\d+)\./gm)].map((m) => m[1]);
    return JSON.stringify(Object.fromEntries(nums.map((n) => [n, Number(n) % 2 ? 'D' : 'P'])));
  });
  assert.equal(out[94].speaker, 'doctor');
  assert.equal(out[41].speaker, 'patient');
});

test('drops anything not backed by a patient or companion line', () => {
  const r = validateReport({
    chiefComplaint: { text: 'صداع مع دوار', refs: [2] },
    symptoms: [{ text: 'صداع', onset: '', refs: ['2'] }, { text: 'سعال', refs: [9] }],
    history: [{ text: 'تاريخ عائلي للقلب', refs: [1] }],
    medications: [{ text: 'دواء', refs: [] }],
    allergies: [{ text: 'البنسلين', refs: [3, 4] }],
    redFlags: 'nothing', missingQuestions: ['منذ متى؟', '', 5],
  }, lines);
  assert.equal(r.symptoms.length, 1);
  assert.equal(r.history.length, 0);
  assert.equal(r.medications.length, 0);
  assert.deepEqual(r.redFlags, []);
  assert.deepEqual(r.missingQuestions, ['منذ متى؟']);
  assert.equal(r.chiefComplaint.quotes[0].text, 'عندي صداع جامد ومعاه زغللة');
  assert.deepEqual(r.allergies[0].refs, [4]);
  assert.equal(r.allergies[0].quotes[0].question, 'عندك حساسية من البنسلين؟', 'a bare yes is shown with its question');
});

test('patient lines the model skipped are listed', async () => {
  const r = await buildReport(lines, async () => JSON.stringify({ chiefComplaint: { text: 'صداع', refs: [2] } }));
  assert.deepEqual(r.unusedLines.map((x) => x.line), [4, 5]);
});

test('a broken model reply is an error, not an empty report', async () => {
  await assert.rejects(() => buildReport(lines, async () => 'sorry'));
});

test('complaint text for the visit form uses the patient words', () => {
  const r = validateReport({ chiefComplaint: { text: 'صداع مع دوار', refs: [2] }, symptoms: [{ text: 'صداع', onset: 'من 3 أيام', refs: [2] }] }, lines);
  const text = complaintText(r);
  assert.match(text, /«عندي صداع جامد ومعاه زغللة»/);
  assert.match(text, /صداع \(من 3 أيام\)/);
});

test('a second recording is added to the first, with quotes on the right lines', () => {
  const rec = (text) => ({ phrases: [{ text, speaker: 'patient' }], durationSec: 60, report: { chiefComplaint: { text, refs: [1], quotes: [{ line: 1, text }] }, symptoms: [], history: [], medications: [], allergies: [], redFlags: [], missingQuestions: [], unusedLines: [] } });
  const merged = mergeSessions(rec('صداع'), rec('كحة'));
  assert.equal(merged.report.chiefComplaint.text, 'صداع');
  assert.deepEqual(merged.report.symptoms[0].refs, [2]);
  assert.equal(merged.phrases[1].text, 'كحة');
  assert.equal(merged.durationSec, 120);
  assert.equal(mergeSessions(null, rec('كحة')).phrases.length, 1);
});
