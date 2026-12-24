// What the financial reports page says about the numbers: comparison with the
// preceding period, open balances per patient, and the one-line summary.
import { buildFinanceReport, financeMoney } from '../../mobile_app/src/lib/financeReport.js';

const DAY = 86400000;
const shiftDay = (key, days) => new Date(Date.parse(key + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / DAY);

/** The same report for the period of equal length that ends the day before `report` starts. */
export function priorReport(data, report, options) {
  const days = daysBetween(report.startDate, report.endDate) + 1;
  return buildFinanceReport(data, { ...options, days, through: shiftDay(report.startDate, -1) });
}

/** Change between two amounts. `percent` is null when the earlier figure cannot be a base. */
export function change(current, previous) {
  const difference = current - previous;
  return { difference, percent: previous > 0 ? Math.round((difference / previous) * 100) : null };
}

/** Share of known fees on attended visits that has been received, 0-100, or null when unknown. */
export function collectionRate(report) {
  if (!report.dueAmount) return null;
  const rate = (1 - report.outstanding / report.dueAmount) * 100;
  // Never show 100% while something is still owed.
  return report.outstanding > 0 ? Math.min(99, Math.round(rate)) : 100;
}

export const averageVisit = (report) => (report.attendedPriced
  ? Math.round(report.attendedAmount / report.attendedPriced) : null);

/** Every open balance to date, whatever period is on screen. */
export function openBalances(data, { clinic = null, arabic = true, now = new Date() } = {}) {
  const report = buildFinanceReport(data, { days: 36500, clinic, arabic, now });
  const today = report.endDate;
  const patients = new Map();
  for (const entry of report.entries) {
    if (entry.kind !== 'outstanding') continue;
    // Two people can share a name, so a visit without a patient id stands alone.
    const key = entry.patientId ? 'p:' + entry.patientId : 'v:' + entry.id;
    const row = patients.get(key) ?? { key, name: '', total: 0, oldest: entry.date, visits: [] };
    row.name ||= entry.name;
    row.total += entry.value;
    if (entry.date < row.oldest) row.oldest = entry.date;
    row.visits.push(entry);
    patients.set(key, row);
  }
  const rows = [...patients.values()].map((row) => ({
    ...row,
    age: daysBetween(row.oldest, today),
    visits: row.visits.sort((a, b) => a.date.localeCompare(b.date)),
  })).sort((a, b) => a.oldest.localeCompare(b.oldest) || b.total - a.total);
  return {
    total: report.outstanding,
    visits: rows.reduce((sum, row) => sum + row.visits.length, 0),
    aging: report.aging,
    byClinic: new Map(report.clinics.map((row) => [row.id, row.outstanding])),
    rows,
  };
}

/** One plain sentence about the change that matters most in the period. */
export function headline(report, prior, { arabic = true, expensesAvailable = true } = {}) {
  const t = (ar, en) => (arabic ? ar : en);
  const money = (amount) => financeMoney(Math.abs(amount), arabic);
  if (!report.collected && !(expensesAvailable && report.spent)) {
    return t('مفيش تحصيل أو مصروفات مسجّلة في الفترة دي.', 'No collections or expenses recorded in this period.');
  }
  if (!prior.collected && !(expensesAvailable && prior.spent)) {
    return t('مفيش حركة مسجّلة في الفترة السابقة للمقارنة.', 'Nothing was recorded in the previous period to compare with.');
  }
  const income = report.collected - prior.collected;
  const spending = expensesAvailable ? report.spent - prior.spent : 0;
  if (!income && !spending) return t('نفس أرقام الفترة السابقة.', 'The same figures as the previous period.');
  const incomeText = income >= 0
    ? t(`التحصيل زاد ${money(income)}`, `Collections rose by ${money(income)}`)
    : t(`التحصيل قل ${money(income)}`, `Collections fell by ${money(income)}`);
  const spendingText = spending >= 0
    ? t(`المصروفات زادت ${money(spending)}`, `Expenses rose by ${money(spending)}`)
    : t(`المصروفات قلت ${money(spending)}`, `Expenses fell by ${money(spending)}`);
  const main = Math.abs(income) >= Math.abs(spending) ? incomeText : spendingText;
  if (!expensesAvailable) return main + t(' عن الفترة السابقة.', ' compared with the previous period.');
  const net = income - spending;
  const effect = net === 0 ? t('والصافي ثابت', 'so net is unchanged')
    : net > 0 ? t(`والصافي أعلى بـ ${money(net)}`, `and net is up ${money(net)}`)
      : t(`والصافي أقل بـ ${money(net)}`, `and net is down ${money(net)}`);
  // The Arabic currency sign already ends with a full stop.
  const text = main + t(' عن الفترة السابقة، ', ' compared with the previous period, ') + effect;
  return /\.[\u200E\u200F]*$/.test(text) ? text : text + '.';
}

const plain = (text) => String(text ?? '').toLowerCase().normalize('NFKD')
  .replace(/[\u064B-\u065F\u0670\u0300-\u036F\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

export function filterEntries(entries, { kind = 'all', search = '' } = {}) {
  const needle = plain(search);
  return entries.filter((entry) => (kind === 'all' || entry.kind === kind)
    && (!needle || plain(entry.name).includes(needle) || plain(entry.service).includes(needle)
      || plain(entry.note).includes(needle)));
}
