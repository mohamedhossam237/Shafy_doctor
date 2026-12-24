import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFinanceReport, financeCopy, prepareFinanceData } from '../mobile_app/src/lib/financeReport.js';
import { averageVisit, change, collectionRate, filterEntries, headline, openBalances, priorReport } from '../lib/finance/insights.js';
import { financeCsv, financePrintHtml } from '../lib/finance/export.js';

const now = new Date('2026-12-24T10:00:00Z');
const visit = (id, date, extra) => ({ id, date, totalAmount: 300, status: 'completed', clinicId: 'a', patientName: 'أحمد', ...extra });
const paid = (date, amount = 300) => ({ paymentStatus: 'paid', paidAmount: amount, paidAt: date });
const data = prepareFinanceData([
  visit('1', '2026-12-20', { ...paid('2026-12-20'), patientId: 'p1' }),
  visit('2', '2026-12-21', { paymentStatus: 'partial', paidAmount: 100, paidAt: '2026-12-21', patientUid: 'p1' }),
  visit('3', '2026-08-01', { paymentStatus: 'unpaid', patientId: 'p1' }),
  visit('4', '2026-12-22', { paymentStatus: 'unpaid' }),
  visit('5', '2026-12-22', { paymentStatus: 'unpaid', clinicId: 'b' }),
  visit('6', '2026-12-22', {}),
  visit('7', '2026-12-14', paid('2026-12-14', 200)),
  visit('8', '2026-12-22', { status: 'no_show', paymentStatus: 'unpaid' }),
], [
  { id: 'e1', date: '2026-12-21', amount: 150, category: 'rent' },
  { id: 'e2', date: '2026-12-13', amount: 50, category: 'rent' },
], []);
const options = { days: 7, now };
const report = buildFinanceReport(data, options);
const prior = priorReport(data, report, options);

test('the preceding period is the same length and touches the current one', () => {
  assert.deepEqual([report.startDate, prior.startDate, prior.endDate], ['2026-12-18', '2026-12-11', '2026-12-17']);
  assert.deepEqual([report.net, prior.net], [25000, 15000]);
  assert.equal(prior.collected, report.priorCollected);
});

test('a percentage needs a positive earlier figure', () => {
  assert.deepEqual(change(150, 100), { difference: 50, percent: 50 });
  assert.equal(change(100, 0).percent, null);
  assert.equal(change(100, -50).percent, null);
});

test('collection rate leaves out visits with unknown payment', () => {
  // Known: visits 1, 2, 4, 5 = 1200, of which 800 is still owed.
  assert.equal(collectionRate(report), 33);
  assert.equal(collectionRate({ dueAmount: 0, outstanding: 0 }), null);
  assert.equal(collectionRate({ dueAmount: 100000, outstanding: 1 }), 99);
  assert.equal(averageVisit(report), 30000);
});

test('open balances cover all dates, group by patient id and never by name', () => {
  const open = openBalances(data, { now });
  assert.equal(open.total, 120000);
  assert.equal(open.visits, 5);
  assert.deepEqual(open.rows.map((row) => [row.key, row.total]), [['p:p1', 50000], ['v:7', 10000], ['v:4', 30000], ['v:5', 30000]]);
  assert.equal(open.rows[0].oldest, '2026-08-01');
  assert.equal(open.rows.reduce((sum, row) => sum + row.total, 0), open.total);
  assert.equal(openBalances(data, { now, clinic: 'b' }).total, 30000);
});

test('the sentence names the bigger change and its effect on net', () => {
  const text = headline(report, prior, { arabic: false });
  assert.match(text, /^Collections rose by .*200.* and net is up .*100/);
  assert.match(headline({ collected: 0, spent: 0 }, prior, { arabic: false }), /^No collections/);
  assert.doesNotMatch(headline(report, prior, { arabic: false, expensesAvailable: false }), /net/);
});

test('search ignores Arabic spelling variants and keeps the type filter', () => {
  assert.equal(filterEntries(report.entries, { search: 'احمد', kind: 'collected' }).length, 2);
  assert.equal(filterEntries(report.entries, { search: 'منى' }).length, 0);
});

test('files keep typed text as text and carry the page totals', () => {
  const risky = prepareFinanceData([
    visit('1', '2026-12-20', { ...paid('2026-12-20'), patientName: '=HYPERLINK("x")', procedure: '<img src=x>' }),
  ], [], []);
  const own = buildFinanceReport(risky, { ...options, arabic: false });
  const shared = {
    report: own, prior: priorReport(risky, own, options), open: openBalances(risky, { now, arabic: false }),
    clinicLabels: new Map([['a', 'Main']]), clinicLabel: 'Main', clinicRows: [], summary: 'ok',
    expensesAvailable: true, copy: financeCopy(false), arabic: false, printedOn: '2026-12-24',
  };
  assert.match(financeCsv(shared), /"'=HYPERLINK\(""x""\)"/);
  const html = financePrintHtml(shared);
  assert.ok(html.includes('&lt;img src=x&gt;') && !html.includes('<img'));
  assert.ok(!html.includes('HYPERLINK'));
  assert.match(html, /Net: EGP\s300/);
});

test('the Arabic sentence ends with one full stop', () => {
  assert.doesNotMatch(headline(report, prior), /\.[\u200E\u200F]*\.$/);
});
