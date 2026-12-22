import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDay, parseTime, storedPhone } from '../lib/agent/values.js';
import { checkArgs, nextFieldValue } from '../lib/agent/tools.js';
import { runAgent, wantsAction } from '../lib/agent/run.js';

const NOW = new Date('2026-12-22T10:00:00Z'); // Tuesday noon in Cairo
const patients = [
  { _id: 'p1', name: 'محمد علي حسن', age: 45, phone: '+201001112233', allergies: 'بنسلين' },
  { _id: 'p2', name: 'منى إبراهيم', age: 30, phone: '+201002223344' },
  { _id: 'p3', name: 'أحمد سمير', age: 50, phone: '+201003334455' },
  { _id: 'p4', name: 'أحمد سمير', age: 9, phone: '+201004445566' },
];
const appointments = [
  { _id: 'a1', patientId: 'p2', patientName: 'منى إبراهيم', date: '2026-12-22', time: '18:00', status: 'confirmed' },
  { _id: 'a2', patientId: 'p1', patientName: 'محمد علي حسن', date: '2026-12-22', time: '09:00', status: 'completed' },
  { _id: 'a3', patientId: 'p2', patientName: 'منى إبراهيم', date: '2026-12-23', time: '17:00', status: 'confirmed' },
];
const hours = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'sat'].map((d) => [d, { open: true, start: '16:00', end: '21:00' }]));
const doctor = { clinics: [{ id: 'c1', name_ar: 'المعادي', active: true, working_hours: { ...hours, fri: { open: false } } }] };
const data = { patients: async () => patients, appointments: async () => appointments, reportsOf: async () => [], doctor: async () => doctor };
const call = (name, args) => ({ id: name, type: 'function', function: { name, arguments: JSON.stringify(args) } });

/** Plays scripted model turns and records the tool results it was given. */
function play(turns, extra = {}) {
  let i = 0;
  const seen = [];
  return runAgent({
    message: 'x', now: NOW, data, ...extra,
    callModel: async (messages) => { seen.push(messages.map((m) => ({ ...m }))); return turns[Math.min(i++, turns.length - 1)]; },
  }).then((r) => ({ ...r, seen }));
}

test('reads dates and times the way people write them', () => {
  assert.equal(parseDay('٢٠٢٦-١٢-٢٥', NOW), '2026-12-25');
  assert.equal(parseDay('بكرة', NOW), '2026-12-23');
  assert.equal(parseDay('بعد بكرة', NOW), '2026-12-24');
  assert.equal(parseDay('الخميس', NOW), '2026-12-24');
  assert.equal(parseDay('التلات', NOW), '2026-12-29');
  assert.equal(parseDay('2026-02-31', NOW), null);
  assert.equal(parseTime('5 مساءً'), '17:00');
  assert.equal(parseTime('٥:٣٠ م'), '17:30');
  assert.equal(parseTime('17:00'), '17:00');
  assert.equal(parseTime('10 الصبح'), '10:00');
  assert.equal(parseTime('بعدين'), null);
  assert.equal(storedPhone('٠١٠٠٠٠٠٠٠٠٠'), '+201000000000');
  assert.equal(storedPhone('123'), null);
});

test('only action requests go to the agent', () => {
  for (const m of ['احجز لمحمد بكرة', 'الغي ميعاد منى', 'ضيفي مريضة جديدة', 'وأجل ميعاده', 'فيه مواعيد فاضية بكرة؟', 'إيه المواعيد الفاضية بكرة؟', 'قدّم ميعاد منى', 'book Mona tomorrow']) assert.equal(wantsAction(m), true, m);
  for (const m of ['إيه أعراض الأنيميا؟', 'دخلي كام الشهر ده؟', 'اكتب رسالة واتساب تذكير لمرضى بكرة', 'اعمل ملخص لحالة محمد', 'مين عنده مواعيد النهارده؟']) assert.equal(wantsAction(m), false, m);
  assert.equal(wantsAction('الساعة 5', [{ role: 'assistant', agent: true, text: 'الساعة كام؟' }]), true);
  assert.equal(wantsAction('الساعة 5', [{ role: 'assistant', text: 'أهلا' }]), false);
});

test('the server finds the patient by name and proposes the booking', async () => {
  const r = await play([{ tool_calls: [call('book_appointment', { patient: 'مدام منى إبراهيم', date: 'بكرة', time: '18:00' })] }], { message: 'احجز لمنى إبراهيم بكرة الساعة 6 مساء' });
  assert.deepEqual(r.proposals[0].args, { date: '2026-12-23', time: '18:00', visitType: 'checkup', clinicId: 'c1' });
  assert.equal(r.proposals[0].target.patientId, 'p2');
  assert.equal(r.text, '', 'the model never gets to claim it was done');
  assert.equal(r.seen.length, 1, 'one model call is enough');
});

test('an unknown patient is reported, never replaced by an id', async () => {
  const r = await play([{ tool_calls: [call('book_appointment', { patient: 'كريم فؤاد', date: '2026-12-23', time: '18:00' })] }], { message: 'احجز لكريم فؤاد بكرة 6' });
  assert.equal(r.proposals.length, 0);
  assert.match(r.text, /مالقيتش/);
});

test('two patients with the same name: the doctor chooses, nothing is proposed', async () => {
  const turn = [{ tool_calls: [call('book_appointment', { patient: 'احمد سمير', date: '2026-12-23', time: '18:00' })] }];
  const message = 'احجز لأحمد سمير بكرة 6';
  const r = await play(turn, { message });
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(r.choices.map((c) => [c.age, c.phoneEnd]), [[50, '4455'], [9, '5566']]);
  const chosen = await play(turn, { message, selectedPatientId: 'p4' });
  assert.deepEqual([chosen.proposals[0].target.patientId, chosen.proposals[0].target.age], ['p4', 9]);
  const other = await play([{ tool_calls: [call('cancel_appointment', { patient: 'محمد علي' })] }], { message: 'الغي ميعاد محمد علي', selectedPatientId: 'p4' });
  assert.equal(other.proposals.length, 0, 'an earlier choice is not applied to a different name');
});

test('refuses taken and past slots, warns outside working hours, reads 5 as evening', async () => {
  const book = (time, date = '2026-12-23', message = `احجز لمحمد علي الساعة ${Number(time.slice(0, 2)) % 12 || 12}`) => play([{ tool_calls: [call('book_appointment', { patient: 'محمد علي', date, time })] }], { message });
  assert.match((await book('17:00')).text, /محجوز.*الفاضي/);
  assert.match((await book('09:00', '2026-12-22')).text, /فات/);
  assert.equal((await book('10:00')).proposals[0].warning, 'outside_hours');
  assert.equal((await book('07:00')).proposals[0].args.time, '19:00');
  assert.equal((await book('07:00', '2026-12-23', 'احجز لمحمد علي 7 الصبح')).proposals[0].args.time, '07:00');
});

test('a time the doctor never said becomes a question', async () => {
  const r = await play([{ tool_calls: [call('book_appointment', { patient: 'منى', date: '2026-12-24', time: '18:00' })] }], { message: 'احجز لمنى يوم الخميس' });
  assert.equal(r.proposals.length, 0);
  assert.equal(r.text, 'الساعة كام؟');
  const free = await play([{ tool_calls: [call('book_appointment', { patient: 'منى', date: '2026-12-24', time: '09:00' })] }], { message: 'احجز لمنى أول ميعاد فاضي يوم الخميس' });
  assert.equal(free.proposals[0].args.time, '16:00', 'the first free slot comes from the clinic hours');
});

test('cancel and move find the open appointment, and ask when there are several', async () => {
  const several = await play([{ tool_calls: [call('cancel_appointment', { patient: 'منى' })] }], { message: 'الغي ميعاد منى' });
  assert.match(several.text, /أكتر من ميعاد/);
  const today = await play([{ tool_calls: [call('cancel_appointment', { patient: 'منى', currentDate: '2026-12-22' })] }], { message: 'الغي ميعاد منى النهارده' });
  assert.equal(today.proposals[0].target.appointmentId, 'a1');
  const done = await play([{ tool_calls: [call('cancel_appointment', { patient: 'محمد علي' })] }], { message: 'الغي ميعاد محمد علي' });
  assert.match(done.text, /مفيش ميعاد جاي/, 'a completed appointment is not offered');
  const move = await play([{ tool_calls: [call('reschedule_appointment', { patient: 'منى', currentDate: '2026-12-23', date: '2026-12-23', time: '17:00' })] }], { message: 'انقل منى 5' });
  assert.equal(move.proposals.length, 1, 'its own slot does not count as taken');
});

test('adding an allergy keeps the old one', () => {
  const { args } = checkArgs('update_patient', { field: 'allergies', value: 'سلفا' }, NOW);
  assert.equal(args.mode, 'add');
  assert.equal(nextFieldValue('بنسلين', args), 'بنسلين، سلفا');
  assert.deepEqual(nextFieldValue(['بنسلين'], args), ['بنسلين', 'سلفا']);
  assert.equal(nextFieldValue('سلفا', args), 'سلفا');
  assert.equal(nextFieldValue('', args), 'سلفا');
  assert.equal(checkArgs('update_patient', { field: 'registeredBy', value: 'x' }, NOW).error, 'bad_field');
  assert.equal(checkArgs('update_patient', { field: 'constructor', value: 'x' }, NOW).error, 'bad_field');
});

test('an existing patient is not added twice', async () => {
  const r = await play([{ tool_calls: [call('add_patient', { name: 'مني ابراهيم', phone: '01009998877' })] }], { message: 'ضيف منى إبراهيم 01009998877' });
  assert.match(r.text, /بالفعل/);
});

test('a message for nobody in particular goes to the normal chat', async () => {
  assert.equal((await play([{ tool_calls: [call('draft_whatsapp', { patient: 'المريض', message: 'x' })] }], { message: 'اكتب مسودة واتساب للتذكير بالمراجعة' })).handled, false);
});

test('booking someone who already has an appointment is flagged', async () => {
  const r = await play([{ tool_calls: [call('book_appointment', { patient: 'منى', date: '2026-12-24', time: '18:00' })] }], { message: 'احجز لمنى الخميس 6' });
  assert.equal(r.proposals[0].warning, 'has_upcoming');
});

test('made-up people and phones are refused', async () => {
  const add = (args, message) => play([{ tool_calls: [call('add_patient', args)] }], { message });
  assert.match((await add({ name: 'محمد علي', phone: '0123456789', age: 35 }, 'ضيف مريض جديد')).text, /اسم المريض ورقم/);
  assert.match((await add({ name: 'سارة أحمد', phone: '01234567890' }, 'ضيف سارة أحمد')).text, /رقم التليفون/);
  const ok = await add({ name: 'سارة أحمد', phone: '01000000000', age: '30' }, 'ضيف سارة أحمد ٠١٠٠٠٠٠٠٠٠٠');
  assert.deepEqual([ok.proposals[0].args.phone, ok.proposals[0].args.age], ['+201000000000', null]);
});

test('a drug written differently from the doctor\'s words is flagged', async () => {
  const rx = (name) => play([{ tool_calls: [call('draft_report', { patient: 'منى', medications: [{ name, dose: '1 جم' }] })] }], { message: 'اكتب روشتة لمنى أوجمنتين 1 جم' });
  assert.equal((await rx('أوجمنتين')).proposals[0].warning, null);
  assert.equal((await rx('أموكسيل')).proposals[0].warning, 'check_medicine');
});

test('stops after five rounds', async () => {
  const r = await play([{ tool_calls: [call('list_appointments', { date: 'بكرة' })] }]);
  assert.equal(r.seen.length, 5);
  assert.equal(r.proposals.length, 0);
});

test('an answer without tools goes back to the normal chat, a question stays', async () => {
  assert.equal((await play([{ content: 'الأنيميا هي نقص الحديد.' }])).handled, false);
  assert.equal((await play([{ content: 'الساعة كام؟' }])).handled, true);
});

test('saved records use the app fields and the AI stamp', async () => {
  const { bookingPayload, patientPayload, patientUpdate, whatsappUrl } = await import('../lib/agent/payloads.js');
  const aiAction = { type: 'x', confirmedBy: 'd1', at: 'T' };
  const b = bookingPayload({ args: { date: '2026-12-23', time: '18:00', visitType: 'followup', clinicId: 'c1' }, uid: 'd1', doctor: { checkupPrice: 300, followUpPrice: 100 }, patient: patients[0], patientId: 'p1', stamp: 'T', aiAction });
  assert.deepEqual([b.doctorId, b.doctorUID, b.patientId, b.patientUid, b.totalAmount, b.status, b.appointmentType], ['d1', 'd1', 'p1', 'p1', 100, 'confirmed', 'followup']);
  assert.equal(b.aiAction, aiAction);
  assert.deepEqual(patientPayload({ args: { name: 'x', phone: '+20100', age: null }, uid: 'd1', stamp: 'T', aiAction }).associatedDoctors, ['d1']);
  assert.equal(patientUpdate({ args: { field: 'allergies', value: 'سلفا', mode: 'add' }, current: 'بنسلين', uid: 'd1', stamp: 'T', aiAction }).allergies, 'بنسلين، سلفا');
  assert.match(whatsappUrl('01001112233', 'أهلا'), /^https:\/\/wa\.me\/201001112233\?text=/);
});

test('checking a card again after an edit gives the same values', () => {
  const first = checkArgs('book_appointment', { date: '2026-12-23', time: '18:00', type: 'followup', clinicId: 'c2' }, NOW).args;
  assert.deepEqual(checkArgs('book_appointment', first, NOW).args, first);
  const add = checkArgs('add_patient', { name: 'سارة أحمد', phone: '01000000000', age: '30' }, NOW).args;
  assert.deepEqual(checkArgs('add_patient', add, NOW).args, add);
});

test('a missed appointment can be marked today, never ahead of time', async () => {
  const mark = (currentDate, status = 'no_show') => play([{ tool_calls: [call('set_appointment_status', { patient: 'منى', status, currentDate })] }], { message: 'منى ماجتش' });
  const today = await mark('2026-12-22');
  assert.deepEqual([today.proposals[0].target.appointmentId, today.proposals[0].args], ['a1', { status: 'no_show' }]);
  assert.match((await mark('2026-12-23')).text, /لسه/);
  assert.match((await mark('2026-12-22', 'confirmed')).text, /متأكد بالفعل/);
  assert.equal(wantsAction('منى ماجتش النهارده'), true);
  assert.equal(checkArgs('set_appointment_status', { status: 'completed' }, NOW).error, 'bad_status');
});

test('opens a page or a patient file without proposing a change', async () => {
  const file = await play([{ tool_calls: [call('open_page', { page: 'patient', patient: 'منى' })] }], { message: 'افتح ملف منى' });
  assert.deepEqual([file.links[0].href, file.proposals.length, file.text], ['/patients/p2', 0, '']);
  const page = await play([{ tool_calls: [call('open_page', { page: 'finance' })] }], { message: 'افتح المالية' });
  assert.equal(page.links[0].href, '/finance/daily');
  const same = await play([{ tool_calls: [call('open_page', { page: 'patient', patient: 'احمد سمير' })] }], { message: 'افتح ملف أحمد سمير' });
  assert.equal(same.choices.length, 2);
});

test('the steps shown are lookups that happened, and older apps are not offered new actions', async () => {
  const booking = [{ tool_calls: [call('book_appointment', { patient: 'محمد علي', date: '2026-12-23', time: '18:00' })] }];
  const r = await play(booking, { message: 'احجز لمحمد علي بكرة 6' });
  assert.equal(r.steps.length, 2);
  assert.match(r.steps[0], /محمد علي حسن/);
  assert.match(r.steps[1], /2026-12-23/);
  let offered;
  const old = await runAgent({ message: 'افتح المالية', now: NOW, data, newerTools: false, callModel: async (_, tools) => { offered = tools.map((x) => x.function.name); return { tool_calls: [call('open_page', { page: 'finance' })] }; } });
  assert.equal(offered.includes('open_page'), false);
  assert.equal(old.links.length, 0);
});
