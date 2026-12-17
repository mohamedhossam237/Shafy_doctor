// Printable spectacle prescription built from the ophthalmology exam values.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function printGlassesRx({ values = {}, patientName = '', doctorName = '', isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const row = (eye, ref, va) => `<tr><td>${eye}</td><td dir="ltr">${esc(ref) || '—'}</td><td dir="ltr">${esc(va) || '—'}</td></tr>`;
  const html = `<!doctype html><html dir="${isArabic ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${t('وصفة نظارة', 'Spectacle prescription')}</title>
<style>body{font-family:Cairo,Arial,sans-serif;margin:32px;color:#0f172a}h1{font-size:20px;color:#0369a1;margin:0 0 4px}
table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border:1px solid #cbd5e1;padding:10px;text-align:center}th{background:#f0f9ff}
.meta{color:#475569;margin-bottom:8px}</style></head><body>
<h1>${t('وصفة نظارة', 'Spectacle prescription')}</h1>
<div class="meta">${t('المريض', 'Patient')}: <b>${esc(patientName)}</b> · ${new Date().toLocaleDateString(isArabic ? 'ar-EG' : 'en-GB')}</div>
<table><tr><th></th><th>${t('القياس (Sph / Cyl × Axis)', 'Refraction (Sph / Cyl × Axis)')}</th><th>BCVA</th></tr>
${row('OD ' + t('يمين', 'Right'), values.refOD, values.bcvaOD)}${row('OS ' + t('يسار', 'Left'), values.refOS, values.bcvaOS)}</table>
${values.add ? `<p>${t('إضافة القراءة', 'Reading add')}: <b dir="ltr">${esc(values.add)}</b></p>` : ''}
<p style="margin-top:48px">${t('الطبيب', 'Doctor')}: ${esc(doctorName)}</p>
<script>window.onload=function(){window.print()}</script></body></html>`;
  const w = window.open('', '_blank', 'width=720,height=800');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  return true;
}
