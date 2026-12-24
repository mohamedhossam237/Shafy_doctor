import test from 'node:test';
import assert from 'node:assert/strict';
import { handNote, inactive, noteWithReport, savesReportOnly, visitToday } from '../lib/visit/target.js';

const today = '2026-12-24';

test('a finished or old visit saves only its report', () => {
  assert.equal(savesReportOnly({ status: 'completed', date: today }, today), true);
  assert.equal(savesReportOnly({ status: 'confirmed', queueStatus: 'done', date: today }, today), true);
  assert.equal(savesReportOnly({ status: 'confirmed', date: '2026-12-20' }, today), true);
  assert.equal(savesReportOnly({ status: 'confirmed', date: today }, today), false);
  assert.equal(savesReportOnly({ status: 'confirmed', date: '2026-12-30' }, today), false);
});

test('an old visit can be finished once the patient is in', () => {
  assert.equal(savesReportOnly({ status: 'confirmed', queueStatus: 'in_room', date: '2026-12-20' }, today), false);
});

test('a cancelled or missed visit is not the one a new report opens', () => {
  const row = { id: 'a', doctorId: 'd', patientId: 'p', date: today, status: 'no_show' };
  assert.equal(inactive(row), true);
  assert.equal(visitToday([row], { doctorUid: 'd', patientId: 'p', date: today }), null);
  assert.equal(visitToday([{ ...row, status: 'confirmed' }], { doctorUid: 'd', patientId: 'p', date: today }).id, 'a');
});

test('saving a report keeps the note the doctor typed by hand, however often it is saved', () => {
  const own = handNote('حساس من البنسلين', null);
  const first = { diagnosis: 'التهاب حلق', plan: 'راحة' };
  const note = noteWithReport(first, own);
  assert.equal(note, 'التهاب حلق\nراحة\nحساس من البنسلين');
  assert.equal(handNote(note, first), own);
  const second = { diagnosis: 'التهاب لوز', plan: '' };
  assert.equal(noteWithReport(second, handNote(note, first)), 'التهاب لوز\nحساس من البنسلين');
  assert.equal(handNote('التهاب حلق\nراحة', first), '');
  assert.equal(handNote(note, { diagnosis: '', plan: '' }), note);
});
