import test from 'node:test';
import assert from 'node:assert/strict';
import { createVisitDraft } from '../lib/visit/draft.js';
import { visitToday } from '../lib/visit/target.js';

function memory() {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}
// Same rules as the clinicVisitDraft function.
function service() {
  const s = { row: null, online: true, calls: [] };
  s.request = async (b) => {
    s.calls.push(b.action);
    if (!s.online) return { success: false, message: 'network' };
    const rev = s.row?.revision ?? 0;
    if (b.action === 'read') return { success: true, revision: rev, data: s.row?.data ?? null };
    if (b.revision !== rev) return { success: false, message: 'conflict' };
    if (b.action === 'discard') { s.row = null; return { success: true, revision: 0 }; }
    s.row = { revision: rev + 1, data: b.data };
    return { success: true, revision: rev + 1 };
  };
  return s;
}
const open = (s, storage, extra = {}) => {
  const seen = [];
  const d = createVisitDraft({ request: s?.request ?? null, storage, uid: 'u', visitId: 'a1', onStatus: (x) => seen.push(x), delay: 5, ...extra });
  return Object.assign(d, { seen });
};

test('typed work comes back on another device and is removed from this one once sent', async () => {
  const s = service(); const mine = memory();
  const a = open(s, mine);
  assert.equal(await a.load(), null);
  a.change({ form: 'x' }); assert.equal(mine.length, 1);
  await a.flush();
  assert.equal(mine.length, 0);
  assert.deepEqual(await open(s, memory()).load(), { form: 'x' });
});

test('offline work survives a reload and is sent later', async () => {
  const s = service(); const st = memory(); s.online = false;
  const a = open(s, st); await a.load(); a.change({ form: 'x' }); await a.flush();
  assert.equal(a.seen.at(-1), 'device');
  s.online = true;
  const b = open(s, st);
  assert.deepEqual(await b.load(), { form: 'x' });
  await b.flush();
  assert.deepEqual(s.row.data, { form: 'x' });
});

test('fields only the mobile app uses are kept', async () => {
  const s = service(); s.row = { revision: 3, data: { form: 'x', addedServices: [1], sendRx: false } };
  const a = open(s, memory()); await a.load(); a.change({ form: 'y' }); await a.flush();
  assert.deepEqual(s.row.data, { form: 'y', addedServices: [1], sendRx: false });
});

test('two devices: nothing is overwritten until the doctor chooses', async () => {
  for (const which of ['mine', 'theirs']) {
    const s = service(); const a = open(s, memory()); const b = open(s, memory());
    await a.load(); await b.load();
    a.change({ form: 'A' }); await a.flush();
    b.change({ form: 'B' }); await b.flush();
    assert.equal(b.seen.at(-1), 'conflict');
    b.change({ form: 'B2' }); await b.flush();
    assert.deepEqual(s.row.data, { form: 'A' });
    const got = b.resolve(which); await b.flush();
    assert.deepEqual(got, which === 'theirs' ? { form: 'A' } : null);
    assert.deepEqual(s.row.data, { form: which === 'theirs' ? 'A' : 'B2' });
  }
});

test('typing before the saved draft arrives does not lose either version', async () => {
  const s = service(); s.row = { revision: 2, data: { form: 'old' } };
  const a = open(s, memory());
  const loading = a.load(); a.change({ form: 'new' });
  assert.deepEqual(await loading, { form: 'new' });
  assert.equal(a.seen.at(-1), 'conflict');
  await a.flush();
  assert.deepEqual(s.row.data, { form: 'old' });
});

test('saving the report removes the draft, also when a send is under way', async () => {
  const s = service(); const st = memory();
  const a = open(s, st); await a.load(); a.change({ form: 'x' }); a.flush(); await a.clear();
  assert.equal(s.row, null); assert.equal(st.length, 0);
  a.change({ form: 'again' }); await a.flush();
  assert.deepEqual(s.row.data, { form: 'again' });
});

test('a report without an appointment stays on this device only', async () => {
  const st = memory(); const a = open(null, st, { visitId: 'report_p1' });
  await a.load(); a.change({ form: 'x' }); await a.flush();
  assert.equal(a.seen.at(-1), 'device');
  assert.deepEqual(await open(null, st, { visitId: 'report_p1' }).load(), { form: 'x' });
  assert.equal(await open(null, st, { visitId: 'report_p2' }).load(), null);
});

test('add report opens the right visit for the patient', () => {
  const at = { doctorUid: 'd', patientId: 'p', date: '2026-12-22' };
  const a = (id, extra) => ({ id, doctorId: 'd', patientId: 'p', date: '2026-12-22', time: '18:00', ...extra });
  assert.equal(visitToday([], at), null);
  assert.equal(visitToday([a('x', { status: 'cancelled' }), a('y', { status: 'no_show' }), a('o', { doctorId: 'other' }), a('q', { patientId: 'p2' }), a('z', { date: '2026-12-21' })], at), null);
  assert.equal(visitToday([a('done', { queueStatus: 'done' }), a('booked'), a('wait', { queueStatus: 'waiting' })], at).id, 'wait');
  assert.equal(visitToday([a('done', { status: 'completed' }), { ...a('booked'), patientId: null, patientUid: 'p', doctorId: null, doctorUID: 'd' }], at).id, 'booked');
});

test('opened offline, then online: same draft continues, and saving the report removes it', async () => {
  for (const end of ['send', 'clear', 'other']) {
    const s = service(); const st = memory();
    const a = open(s, st); await a.load(); a.change({ form: '1' }); await a.flush();
    s.online = false; a.change({ form: '2' }); await a.flush();
    const b = open(s, st); assert.deepEqual(await b.load(), { form: '2' });
    s.online = true;
    if (end === 'other') s.row = { revision: 9, data: { form: 'phone' } };
    if (end === 'send') { await b.flush(); assert.deepEqual(s.row.data, { form: '2' }); assert.ok(!b.seen.includes('conflict')); }
    else { await b.clear(); assert.deepEqual(s.row?.data, end === 'other' ? { form: 'phone' } : undefined); }
  }
});
