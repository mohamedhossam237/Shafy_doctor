import test from 'node:test';
import assert from 'node:assert/strict';
import { genderLabel, measurements, patientAlerts, patientVisits, recorded } from '../lib/patientFile.js';

const today = '2026-12-24';

test('alerts show what is written and never a written "none"', () => {
  const texts = (p) => patientAlerts(p).map((a) => a.t);
  assert.deepEqual(texts({ allergies: 'بنسلين', conditions: 'ضغط', medications: ['Concor', 'Aspocid'] }),
    ['حساسية: بنسلين', 'أمراض مزمنة: ضغط', 'أدوية حالية: Concor، Aspocid']);
  assert.deepEqual(texts({ allergies: 'لا يوجد', conditions: ' لا ', medications: 'None' }), []);
  assert.deepEqual(texts({ conditions: 'سكر نوع تاني', isDiabetic: true }), ['أمراض مزمنة: سكر نوع تاني']);
  assert.deepEqual(texts(null), []);
});

test('a field nobody filled in is not the same as one written as none', () => {
  assert.equal(recorded('لا يوجد'), true);
  assert.equal(recorded(''), false);
  assert.equal(recorded(undefined), false);
  assert.equal(recorded([]), false);
  assert.equal(genderLabel({}), '');
  assert.equal(genderLabel({ gender: 'Male' }), 'ذكر');
});

test('measurements leave out what was not taken', () => {
  assert.deepEqual(measurements({ bloodPressure: '130/85', weight: 74 }), [['الضغط', '130/85'], ['الوزن', '74 كجم']]);
});

test('every visit shows once, newest first, with its report', () => {
  const { upcoming, past } = patientVisits({
    today,
    appointments: [
      { id: 'old', date: '2026-01-05', status: 'completed' },
      { id: 'next', date: '2026-12-30', time: '10:00', status: 'confirmed' },
      { id: 'later', date: '2026-12-24', time: '18:00', status: 'pending', doctorNote: 'بيخاف من الحقن' },
      { id: 'doneToday', date: '2026-12-24', status: 'completed', queueStatus: 'done' },
      { id: 'missed', date: '2026-11-01', status: 'no_show' },
      { id: 'cancelled', date: '2026-12-29', status: 'cancelled' },
    ],
    reports: [
      { id: 'r1', appointmentId: 'old', diagnosis: 'نزلة برد', dateStr: '2026-01-05', medicationsList: [{ name: 'Panadol' }] },
      { id: 'r2', diagnosis: 'متابعة', dateStr: '2026-06-01' },
    ],
  });
  assert.deepEqual(upcoming.map((a) => a.id), ['later', 'next']);
  assert.deepEqual(past.map((v) => v.id), ['cancelled', 'doneToday', 'missed', 'r2', 'old']);
  assert.equal(past.at(-1).diagnosis, 'نزلة برد');
  assert.equal(past.at(-1).meds[0].name, 'Panadol');
  assert.deepEqual(past.filter((v) => v.missed).map((v) => v.id), ['cancelled', 'missed']);
});

test('the file reads in English too', () => {
  assert.deepEqual(patientAlerts({ allergies: 'Penicillin', isPregnant: true }, false).map((a) => a.t), ['Allergy: Penicillin', 'Pregnant']);
  assert.deepEqual(measurements({ weight: 74 }, false), [['Weight', '74 kg']]);
  assert.equal(genderLabel({ gender: 'female' }, false), 'Female');
});
