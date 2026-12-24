// The financial report as files: a CSV for spreadsheets and an A4 page for print / PDF.
import {
  FINANCE_ENTRY_TYPES, financeAgingRows, financeDay, financeMoney,
} from '../../mobile_app/src/lib/financeReport.js';
import { escapeDeep } from '../patientPrint.js';
import { averageVisit, change, collectionRate } from './insights.js';

export function paymentReviewDetail(entry, copy) {
  if (entry.kind !== 'paymentReview') return '';
  return [entry.paidAt ? '' : copy.missingPaymentDate, entry.received === null ? copy.missingPaymentAmount : '']
    .filter(Boolean).join(' · ');
}

export function financeCsv({ report, prior, open, clinicLabels, clinicLabel, expensesAvailable, copy, arabic }) {
  const t = (ar, en) => (arabic ? ar : en);
  const value = (amount) => (amount == null ? '' : amount / 100);
  const spent = (amount) => (expensesAvailable ? value(amount) : '');
  const rows = [
    [copy.period, report.startDate, report.endDate],
    [copy.clinic, clinicLabel],
    [t('العملة', 'Currency'), 'EGP'],
    [],
    ['', t('الفترة الحالية', 'This period'), t('الفترة السابقة', 'Previous period')],
    [copy.collected, value(report.collected), value(prior.collected)],
    [copy.spent, spent(report.spent), spent(prior.spent)],
    [copy.net, spent(report.net), spent(prior.net)],
    [copy.visits, report.visits, prior.visits],
    [copy.attended, report.attended, prior.attended],
    [copy.booked, value(report.booked), value(prior.booked)],
    [copy.extraFees, value(report.extraFees), value(prior.extraFees)],
    [copy.cancelledFees, value(report.cancelledFees), value(prior.cancelledFees)],
    [copy.noShowFees, value(report.noShowFees), value(prior.noShowFees)],
    [],
    [copy.untracked, value(report.untrackedAmount), report.untrackedCount],
    [copy.paymentReview, report.paymentReviewCount],
    [copy.unpriced, report.unpricedCount],
    [t('متبقي على زيارات الفترة', 'Outstanding for visits in the period'), value(report.outstanding)],
    [],
    [t('كل المتبقي حتى اليوم', 'All outstanding to date'), value(open.total)],
    ...financeAgingRows(open, arabic).map(([label, amount]) => [label, value(amount)]),
    [],
    [copy.services, copy.visits, copy.booked, copy.collected],
    ...report.services.map((row) => [row.label, row.visits, value(row.booked), value(row.collected)]),
    ...(expensesAvailable ? [[], [copy.categories],
      ...report.expenseCategories.map(([label, amount]) => [label, value(amount)])] : []),
    [],
    [copy.branches, copy.collected, copy.spent, copy.net],
    ...report.clinics.map((row) => [clinicLabels.get(row.id) ?? row.id, value(row.collected),
      spent(row.spent), spent(row.collected - row.spent)]),
    ...(report.dental.length ? [[], [copy.dental], [copy.dentalNote],
      ...report.dental.map(([label, amount]) => [label, value(amount)])] : []),
    [],
    [t('التاريخ', 'Date'), t('العملية', 'Activity'), copy.clinic, t('الاسم', 'Name'),
      t('الخدمة أو الفئة', 'Service or category'), t('المبلغ', 'Amount'), t('المرجع', 'Reference'), t('ملاحظة', 'Note')],
    ...report.entries.map((row) => [
      row.kind === 'paymentReview' ? row.paidAt : row.date, FINANCE_ENTRY_TYPES[row.kind][arabic ? 0 : 1],
      clinicLabels.get(row.clinic) ?? row.clinic, row.name, row.service, value(row.value), row.id,
      paymentReviewDetail(row, copy) || row.note,
    ]),
  ];
  // Text that a spreadsheet would run as a formula is quoted out.
  const cell = (item) => {
    if (typeof item === 'number') return String(item);
    const text = String(item ?? '');
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Totals only: no patient names, so the page can go to an accountant. */
export function financePrintHtml(input) {
  const { report, prior, open, summary, clinicLabel, clinicRows, doctorName, expensesAvailable, dentalPayments, copy, arabic, printedOn } = {
    ...input,
    report: escapeDeep(input.report),
    summary: escapeDeep(input.summary),
    clinicLabel: escapeDeep(input.clinicLabel),
    clinicRows: escapeDeep(input.clinicRows),
    doctorName: escapeDeep(input.doctorName || ''),
  };
  const t = (ar, en) => (arabic ? ar : en);
  const money = (amount) => financeMoney(amount, arabic);
  const number = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG');
  const known = (amount) => money(expensesAvailable ? amount : null);
  const compare = (current, previous) => {
    const { difference, percent } = change(current, previous);
    if (!difference) return t('بدون تغيير', 'No change');
    const size = !percent ? money(Math.abs(difference)) : number.format(Math.abs(percent)) + '%';
    return (difference > 0 ? '▲ ' : '▼ ') + size;
  };
  const table = (title, head, rows) => (rows.length ? `<section><h2>${title}</h2><table><thead><tr>${
    head.map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${
    rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></section>` : '');
  const main = (label, key, show = true) => [label, money(show ? report[key] : null), money(show ? prior[key] : null),
    show ? compare(report[key], prior[key]) : '—'];
  const rate = collectionRate(report);
  const day = (key) => financeDay(key, arabic, true);
  return `<!doctype html><html lang="${arabic ? 'ar' : 'en'}" dir="${arabic ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<title>${copy.title} ${report.startDate} ${report.endDate}</title><style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; }
body { font-family: Cairo, 'Segoe UI', Tahoma, Arial, sans-serif; color: #0f172a; margin: 0; font-size: 12px; line-height: 1.6; }
@media screen { body { max-width: 800px; margin: 24px auto; padding: 0 16px; } }
header { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #1d4ed8; padding-bottom: 10px; }
h1 { font-size: 20px; margin: 0; } h2 { font-size: 14px; margin: 18px 0 6px; }
.muted { color: #475569; } .net { font-size: 26px; font-weight: 800; margin: 14px 0 0; }
section { break-inside: avoid; }
table { width: 100%; border-collapse: collapse; } th, td { text-align: start; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
th { color: #475569; font-weight: 700; border-bottom-color: #94a3b8; }
</style></head><body>
<header><div><h1>${copy.title}</h1><div class="muted">${[doctorName, clinicLabel].filter(Boolean).join(' · ')}</div></div>
<div class="muted">${report.startDate === report.endDate ? day(report.endDate) : day(report.startDate) + ' – ' + day(report.endDate)}<br>${
  t('طُبع في', 'Printed on')} ${day(printedOn)}</div></header>
<div class="net">${t('الصافي', 'Net')}: ${known(report.net)}</div><div>${summary}</div>
${table(t('الملخص', 'Summary'), ['', t('الفترة الحالية', 'This period'), t('الفترة السابقة', 'Previous period'), t('التغيير', 'Change')], [
    main(t('التحصيل', 'Collections'), 'collected'),
    main(t('المصروفات', 'Expenses'), 'spent', expensesAvailable),
    main(t('الصافي', 'Net'), 'net', expensesAvailable),
  ])}
${table(t('مؤشرات الفترة', 'Period indicators'), ['', ''], [
    [t('نسبة التحصيل من زيارات الفترة', 'Collection rate for visits in the period'), rate === null ? '—' : number.format(rate) + '%'],
    [t('متوسط قيمة الزيارة', 'Average visit value'), money(averageVisit(report))],
    [copy.attended, number.format(report.attended)],
    [t('قيمة مواعيد الغياب والإلغاء', 'Value of no-shows and cancellations'), money(report.noShowFees + report.cancelledFees)],
    ...(dentalPayments ? [[t('دفعات خطط الأسنان (غير مضافة للصافي)', 'Dental plan payments (not in net)'), money(dentalPayments)]] : []),
  ])}
${expensesAvailable ? table(copy.categories, [t('الفئة', 'Category'), t('المبلغ', 'Amount')],
    report.expenseCategories.map(([label, amount]) => [label, money(amount)])) : ''}
${table(copy.services, [t('الخدمة', 'Service'), copy.visits, copy.booked, t('التحصيل', 'Collected')],
    report.services.map((row) => [row.label, number.format(row.visits), money(row.booked), money(row.collected)]))}
${clinicRows.length > 1 ? table(copy.branches, [copy.clinic, t('التحصيل', 'Collected'), t('المصروفات', 'Expenses'), t('الصافي', 'Net')],
    clinicRows.map((row) => [row.label, money(row.collected), known(row.spent), known(row.collected - row.spent)])) : ''}
${table(t('كل المتبقي حتى اليوم', 'All outstanding to date') + ': ' + money(open.total), [t('عمر الزيارة', 'Visit age'), t('المبلغ', 'Amount')],
    financeAgingRows(open, arabic).map(([label, amount]) => [label, money(amount)]))}
</body></html>`;
}
