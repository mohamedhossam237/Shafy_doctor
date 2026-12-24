import test from 'node:test';
import assert from 'node:assert/strict';
import { addMeds, applyTemplate, listTemplates, templateFrom, templateNamed } from '../lib/visit/templates.js';
import { pastVisits } from '../lib/visit/history.js';

const form = { complaint: 'كحة', findings: 'حلق محتقن', diagnosis: 'نزلة برد', plan: 'راحة' };

test('a template keeps the diagnosis and treatment, never the patient’s complaint or examination', () => {
  const saved = templateFrom({ name: ' برد ', form, meds: [{ name: 'Panadol', dose: '500' }, { name: ' ' }], tests: 'CBC, CRP' });
  assert.deepEqual(saved, {
    name: 'برد', diagnosis: 'نزلة برد', plan: 'راحة', tests: 'CBC، CRP',
    meds: [{ name: 'Panadol', dose: '500', frequency: '', duration: '', notes: '' }],
  });
  assert.equal(templateFrom({ name: 'x', form: { complaint: 'كحة' }, meds: [{ name: '' }], tests: '' }), null);
});

test('applying a template fills an empty report', () => {
  const out = applyTemplate({ form: { complaint: 'كحة', findings: '', diagnosis: '', plan: '' }, meds: [{ name: '' }], tests: '' },
    { diagnosis: 'نزلة برد', plan: 'راحة', tests: 'CBC', meds: [{ name: 'Panadol' }] });
  assert.equal(out.form.complaint, 'كحة');
  assert.equal(out.form.diagnosis, 'نزلة برد');
  assert.equal(out.tests, 'CBC');
  assert.deepEqual(out.meds.map((m) => m.name), ['Panadol']);
});

test('applying a template keeps what is written and applying it twice adds nothing', () => {
  const template = { diagnosis: 'ضغط', plan: 'تقليل الملح', tests: 'cbc، ECG', meds: [{ name: 'panadol', dose: '1000' }, { name: 'Concor' }] };
  const once = applyTemplate({ form, meds: [{ name: 'Panadol', dose: '500' }], tests: 'CBC' }, template);
  assert.equal(once.form.diagnosis, 'نزلة برد\nضغط');
  assert.equal(once.tests, 'CBC، ECG');
  assert.deepEqual(once.meds.map((m) => [m.name, m.dose]), [['Panadol', '500'], ['Concor', '']]);
  assert.deepEqual(applyTemplate(once, template), once);
});

test('repeating a treatment accepts old reports that stored drug names only', () => {
  assert.deepEqual(addMeds([], ['Augmentin', null, { dose: '5' }]).map((m) => m.name), ['Augmentin']);
});

test('templates list ignores broken entries and finds a name whatever its spacing', () => {
  const list = listTemplates({ b: { name: 'ضغط' }, a: { name: 'برد  شديد', meds: 'x' }, c: {}, d: null });
  assert.deepEqual(list.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(list[0].meds, []);
  assert.equal(templateNamed(list, ' برد شديد ').id, 'a');
  assert.deepEqual(listTemplates(undefined), []);
});

test('previous visits join each appointment with its report and leave out this visit', () => {
  const visits = pastVisits({
    today: '2026-05-10', currentId: 'now', currentReportId: 'r-now',
    appointments: [
      { id: 'now', date: '2026-05-10' }, { id: 'a1', date: '2026-05-01' }, { id: 'a2', date: '2026-04-01' },
      { id: 'a3', date: '2026-03-01', status: 'cancelled' }, { id: 'a4', date: '2026-06-01' }, { id: 'a5', date: '2026-05-10' },
    ],
    reports: [
      { id: 'r1', appointmentId: 'a1', dateStr: '2026-05-02', diagnosis: 'برد', medicationsList: [{ name: 'Panadol' }, {}] },
      { id: 'r2', date: '2026-04-01T09:00:00Z', diagnosis: 'ضغط' }, { id: 'r3', dateStr: '2026-04-15', diagnosis: 'سكر' },
      { id: 'r4', appointmentId: 'now', dateStr: '2026-05-10' }, { id: 'r-now', dateStr: '2026-05-10' },
    ],
  });
  assert.deepEqual(visits.map((v) => [v.id, v.diagnosis]), [['a1', 'برد'], ['r3', 'سكر'], ['a2', 'ضغط']]);
  assert.equal(visits[0].meds.length, 1);
});
