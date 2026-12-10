import { labelOf, planFinance } from '@/lib/dental';

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function planItems(records) {
  return records.filter((r) => r.kind === 'plans' && r.status !== 'declined')
    .sort((a, b) => String(a.phase || '').localeCompare(String(b.phase || '')));
}

export function quoteText({ records, patientName, doctorName }) {
  const items = planItems(records);
  const fin = planFinance(records);
  const lines = items.map((r, i) => `${i + 1}. ${r.procedure}${r.tooth ? ` (سن ${r.tooth})` : ''} — ${fmt(r.estimate)} ج.م`);
  return [
    `عرض سعر خطة علاج الأسنان 🦷`,
    patientName ? `المريض: ${patientName}` : '',
    '',
    ...lines,
    '',
    `الإجمالي: ${fmt(fin.total)} ج.م`,
    fin.paid ? `المدفوع: ${fmt(fin.paid)} ج.م • الباقي: ${fmt(fin.remaining)} ج.م` : '',
    doctorName ? `\nد. ${doctorName}` : '',
  ].filter((l) => l !== null).join('\n').replace(/\n{3,}/g, '\n\n');
}

export function printQuote({ records, patientName, doctorName, clinicName }) {
  const items = planItems(records);
  const fin = planFinance(records);
  const rows = items.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.procedure)}</td><td>${esc(r.tooth || '—')}</td><td>${esc(r.phase || '')}</td><td>${esc(labelOf('plans', 'status', r.status))}</td><td class="n">${fmt(r.estimate)}</td></tr>`).join('');
  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8" />
<style>
body{font-family:sans-serif;color:#0f172a;padding:28px}
h1{color:#0e7490;margin:0 0 4px;font-size:22px} .sub{color:#64748b;margin:0 0 18px}
table{width:100%;border-collapse:collapse;font-size:13px} th{background:#ecfeff;color:#134e4a;text-align:right;padding:8px}
td{padding:8px;border-bottom:1px solid #e2e8f0} td.n{text-align:left;font-weight:bold}
.tot{margin-top:16px;font-size:15px} .tot b{color:#0e7490} .foot{margin-top:28px;color:#94a3b8;font-size:11px}
</style></head><body>
<h1>عرض سعر خطة علاج الأسنان</h1>
<p class="sub">${esc(patientName || '')}${clinicName ? ' • ' + esc(clinicName) : ''} • ${new Date().toLocaleDateString('ar-EG')}</p>
<table><thead><tr><th>#</th><th>الإجراء</th><th>السن</th><th>المرحلة</th><th>الحالة</th><th>السعر (ج.م)</th></tr></thead><tbody>${rows}</tbody></table>
<p class="tot">الإجمالي: <b>${fmt(fin.total)} ج.م</b>${fin.paid ? ` • المدفوع: ${fmt(fin.paid)} • الباقي: <b>${fmt(fin.remaining)} ج.م</b>` : ''}</p>
${doctorName ? `<p>د. ${esc(doctorName)}</p>` : ''}
<p class="foot">الأسعار تقديرية وقد تتغير حسب ما يظهر أثناء العلاج.</p>
</body></html>`;
  const popup = window.open('', '_blank');
  if (!popup) throw new Error('اسمح بفتح نافذة الطباعة لحفظ العرض بصيغة PDF');
  popup.opener = null;
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
}
