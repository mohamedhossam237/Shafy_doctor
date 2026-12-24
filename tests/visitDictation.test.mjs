import test from 'node:test';
import assert from 'node:assert/strict';
import { dictationToReport, dictationWords, faithful, readDictation, restoreTerms, splitTranscript } from '../lib/visit/dictation.js';

const drugs = [{ brand: 'Concor', brandAr: 'كونكور' }, { brand: 'Concor Plus', brandAr: 'كونكور بلس' }];

test('terms heard in Arabic letters are written in English and the rest stays as said', () => {
  assert.equal(restoreTerms('عنده هايبرتنشن ومحتاج سي بي سي وكرياتينين', drugs), 'عنده Hypertension ومحتاج CBC و Creatinine');
  assert.equal(restoreTerms('هنكتب كونكور بلس قرص', drugs), 'هنكتب Concor Plus قرص');
  assert.equal(restoreTerms('صداع وزغللة بعد الأكل', drugs), 'صداع وزغللة بعد الأكل');
  assert.equal(restoreTerms('عمل إيكو', drugs), 'عمل Echo');
});

test('a drug or test nobody said is dropped', () => {
  const said = 'فحص دوري والكشف normal واطلب CBC وبوتاسيوم';
  const out = readDictation([{ tests: [{ heard: 'CBC', name: 'CBC' }, { heard: 'بوتاسيوم', name: 'Potassium' }, { heard: 'Blood sugar', name: 'Blood sugar' }],
    medications: [{ heard: '', name: 'Panadol', dose: '500' }] }], said);
  assert.deepEqual(out.tests, ['CBC', 'Potassium']);
  assert.deepEqual(out.medications, []);
});

test('a dose that was not said, or a name read from Arabic letters, is flagged', () => {
  const said = 'هنكتب Augmentin الف وأوجمنتيل خمسة و Concor';
  const out = readDictation([{ medications: [
    { heard: 'Augmentin', name: 'Augmentin', dose: 'الف' }, { heard: 'Concor', name: 'Concor', dose: '10' }, { heard: 'أوجمنتيل', name: 'Ogmentil', dose: '5' },
  ] }], said);
  assert.equal(out.medications[0].dose, '1000');
  assert.deepEqual(out.check, [{ drug: 'Concor' }, { drug: 'Ogmentil' }]);
});

test('the doctor\'s brand is kept and a strength that went missing is flagged', () => {
  const said = 'هنكتب Zithromax 200 خمسة مللي مرة في اليوم و Brufen 600 بعد الاكل';
  const out = readDictation([{ medications: [
    { heard: 'Zithromax', name: 'Azithromycin', dose: '5 مللي', frequency: 'مرة في اليوم' }, { heard: 'Brufen 600', name: 'Ibuprofen', dose: '600' },
  ] }], said);
  assert.deepEqual(out.medications.map((m) => m.name), ['Zithromax', 'Brufen']);
  assert.deepEqual(out.check, [{ drug: 'Zithromax' }]);
});

test('vitals must be possible numbers that were said', () => {
  const said = 'الضغط ١٣٠ على ٨٥ والنبض 92 والحرارة 38.5';
  assert.deepEqual(readDictation([{ vitals: { bp: '130/85', hr: '92', temp: '38.5', spo2: '98', weight: '' } }], said).vitals, { bp: '130/85', hr: '92', temp: '38.5' });
  assert.deepEqual(readDictation([{ vitals: { bp: '85/130', hr: '9', temp: '92' } }], 'ارقام 85 130 9 92').vitals, {});
});

test('vitals are read from the words even when the model skips them', () => {
  assert.deepEqual(readDictation([{}], 'الضغط 130 على 85 والنبض 92 والحرارة 38.5 و SpO2 96 والوزن 70 كيلو').vitals, { bp: '130/85', hr: '92', temp: '38.5', spo2: '96', weight: '70' });
});

test('a drug duration or a conditional return is not a follow-up', () => {
  const days = (said) => readDictation([{ followUpDays: 3 }], said).followUpDays;
  assert.equal(days('Brufen تلات ايام'), null);
  assert.equal(days('لو السخونية ما نزلتش بعد يومين يرجع'), null);
  assert.equal(days('ويجيلي بعد تلات ايام'), 3);
});

test('a plan that only repeats the prescription is left empty', () => {
  const medications = [{ heard: 'Brufen', name: 'Brufen', dose: '600', frequency: 'كل 8 ساعات' }];
  const plan = (text) => readDictation([{ medications, plan: text }], 'هياخد Brufen 600 كل 8 ساعات ويقلل القهوة والملح').plan;
  assert.equal(plan('هياخد Brufen 600 كل 8 ساعات'), '');
  assert.equal(plan('هياخد Brufen ويقلل القهوة والملح'), 'هياخد Brufen ويقلل القهوة والملح');
});

test('words that reached no section are shown to the doctor', () => {
  const parts = [{ complaint: 'سخونية من امبارح', diagnosis: 'Acute Tonsillitis', medications: [{ heard: 'Zithromax', name: 'Zithromax', dose: '200' }] }];
  assert.deepEqual(readDictation(parts, 'سخونية من امبارح والوزن 20 كيلو التشخيص Acute Tonsillitis عنده حساسية بنسلين هنكتب Zithromax 200').check, [{ said: 'عنده حساسية بنسلين هنكتب' }]);
  assert.deepEqual(readDictation(parts, 'عنده سخونية من امبارح التشخيص Acute Tonsillitis وهنكتب Zithromax 200').check, []);
});

test('text that was never said or lost its denial is flagged', () => {
  const said = 'عنده صداع مفيش Chest pain ومفيش murmur';
  assert.equal(faithful('صداع مفيش Chest pain', said), true);
  assert.equal(faithful('Chest pain وصداع', said), false);
  assert.equal(faithful('ارتفاع في درجة الحرارة مع قيء', said), false);
  assert.equal(faithful('', said), true);
});

test('long dictations are split and joined without losing words', async () => {
  const words = Array.from({ length: 2000 }, (_, i) => `كلمة${i}`).join(' ');
  const parts = splitTranscript(words);
  assert.ok(parts.every((p) => p.length <= 3800));
  assert.equal(parts.join(' '), words);
  const res = await dictationToReport({ transcript: `${words} ويجي بعد اسبوع` }, async () => ({ success: true, data: { plan: 'كلمة1', followUpDays: 7 } }));
  assert.equal(res.data.followUpDays, 7);
});

test('one failed answer is tried again, then the whole dictation fails instead of losing a section', async () => {
  let calls = 0;
  const once = await dictationToReport({ transcript: 'صداع' }, async () => { calls += 1; return calls === 1 ? { success: false } : { success: true, data: {} }; }, { wait: 1 });
  assert.equal(once.success, true);
  const never = await dictationToReport({ transcript: 'صداع' }, async (q) => (q.instructions.some((x) => x.startsWith('medications =')) ? { success: false, error: 'x' } : { success: true, data: {} }), { wait: 1 });
  assert.deepEqual(never, { success: false, error: 'x' });
});

test('the recogniser gets at most 100 words to expect', () => {
  const list = dictationWords(drugs);
  assert.ok(list.length <= 100 && list.includes('Concor') && list.includes('CBC'));
});
