import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFinanceReport, prepareFinanceData } from '../mobile_app/src/lib/financeReport.js';
import { buildExpense, cairoToday, parseAmount } from '../lib/finance/expense.js';

const context = { doctorUid: 'd1', today: '2026-12-24' };
const input = { amount: '١٬٥٠٠٫٥', category: 'rent', date: '2026-12-24', clinicId: 'a', note: ' شهر ديسمبر ' };

test('amounts accept Arabic digits and refuse anything unclear', () => {
  assert.deepEqual(['250', '1,500', '١٢٣', '0.5', '19.99'].map(parseAmount), [25000, 150000, 12300, 50, 1999]);
  for (const text of ['', '0', '-5', '12,5', '1.234', 'abc', '1e5', null]) assert.equal(parseAmount(text), null, String(text));
});

test('a stored expense reads back as the row shown after saving', () => {
  const { record, row, errors } = buildExpense(input, context);
  assert.deepEqual(errors, []);
  assert.deepEqual(record, { doctorUid: 'd1', clinicId: 'a', date: '2026-12-24', amount: 1500.5, category: 'rent', note: 'شهر ديسمبر', createdBy: 'd1' });
  const general = buildExpense({ ...input, clinicId: null, note: '' }, context);
  for (const built of [{ record, row }, general]) {
    assert.deepEqual(prepareFinanceData([], [{ ...built.record, id: 'x' }], []).expenses[0], { ...built.row, id: 'x' });
  }
  const report = buildFinanceReport(prepareFinanceData([], [{ ...record, id: 'x' }], []), { days: 1, now: new Date('2026-12-24T10:00:00Z') });
  assert.equal(report.spent, 150050);
});

test('every wrong field is named and nothing is built', () => {
  const built = buildExpense({ amount: '0', category: 'toString', date: '2026-12-25', clinicId: undefined }, context);
  assert.deepEqual(built, { errors: ['amount', 'category', 'date', 'clinic'] });
  assert.deepEqual(buildExpense({ ...input, date: '2026-02-30' }, context).errors, ['date']);
  assert.deepEqual(buildExpense({ ...input, date: '' }, context).errors, ['date']);
});

test('today follows Cairo, not UTC', () => {
  assert.equal(cairoToday(new Date('2026-12-24T22:30:00Z')), '2026-12-25');
});
