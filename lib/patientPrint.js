// The printable patient summary, and the date helpers the patient page shares with it.

export function toDate(val) {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'string') { const d = new Date(val); return Number.isNaN(d.getTime()) ? null : d; }
  if (val?.toDate) return val.toDate();
  if (typeof val === 'object' && 'seconds' in val) return new Date(val.seconds * 1000);
  try { return new Date(val); } catch { return null; }
}
const pad = (n) => String(n).padStart(2, '0');
export const toYMD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toLocalDateTimeInput = (val) => {
  const dt = toDate(val);
  if (!dt) return '';
  return `${toYMD(dt)}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
};

export function apptDate(appt) {
  if (appt?.appointmentDate) return toDate(appt.appointmentDate);
  if (appt?.date) {
    const [y, m, d] = String(appt.date).split('-').map((n) => parseInt(n, 10));
    const [hh = 0, mm = 0] = String(appt.time || '00:00').split(':').map((n) => parseInt(n, 10));
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0);
    }
  }
  return null;
}
export function fmtApptFull(appt) {
  const d = apptDate(appt);
  if (!d) return '—';
  return `${toYMD(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fmtNiceDateTime(d) {
  const dt = toDate(d);
  if (!dt) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'
  }).format(dt);
}
export function fmtNiceDate(d) {
  const dt = toDate(d);
  if (!dt) return '—';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: '2-digit' }).format(dt);
}
export const splitCsv = (v) =>
  Array.isArray(v) ? v : String(v || '').split(/[,،]/).map((s) => s.trim()).filter(Boolean);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text typed by people must stay text on the printed page. Dates and Firestore values pass untouched. */
export function escapeDeep(v) {
  if (typeof v === 'string') return v.replace(/[&<>"']/g, (c) => ENTITIES[c]);
  if (Array.isArray(v)) return v.map(escapeDeep);
  if (v && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, escapeDeep(x)]));
  return v;
}

export const patientPrintHtml = (data) => build(escapeDeep(data));

function build({ patient, reports, appointments: appts, externalLabs: xLabResults, summary: ai, doctorName: docName, lang }) {
  const t = (en, ar) => (lang === 'ar' ? ar : en);
  const today = new Date();
  const css = `
    <style>
      * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
      body { margin: 24px; color: #111; }
      h1,h2,h3 { margin: 0 0 6px; }
      h1 { font-size: 20px; }
      h2 { font-size: 16px; margin-top: 18px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
      .muted{ color:#666; }
      .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; }
      .box { border: 1px solid #e0e0e0; border-radius: 8px; padding: 12px; margin-top: 8px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #e6e6e6; padding: 8px; font-size: 12px; vertical-align: top; }
      th { background: #fafafa; text-align: left; }
      ul { margin: 6px 0 0 18px; }
      .header { display:flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
      .chip { display:inline-block; padding:2px 8px; border:1px solid #ccc; border-radius: 999px; font-size:11px; margin-right:6px;}
      .rtl { direction: rtl; text-align: right; }
    </style>
  `;
  const header = `
    <div class="header">
      <div>
        <h1>${t('Patient Summary Report', 'تقرير موجز للمريض')}</h1>
        <div class="muted">${t('Generated on', 'تم الإنشاء في')} ${today.toLocaleString()} ${docName ? `• ${t('by', 'بواسطة')} ${docName}` : ''}</div>
      </div>
      <div>
        <span class="chip">ID: ${patient?.id || '-'}</span>
        ${Number.isFinite(patient?.age) ? `<span class="chip">${t('Age', 'العمر')}: ${patient.age}</span>` : ''}
        ${patient?.gender ? `<span class="chip">${patient.gender}</span>` : ''}
        ${patient?.bloodType ? `<span class="chip">${patient.bloodType}</span>` : ''}
      </div>
    </div>
  `;
  const demographics = `
    <h2>${t('Patient', 'المريض')}</h2>
    <div class="grid">
      <div><strong>${t('Name', 'الاسم')}:</strong> ${patient?.name || t('Unnamed', 'بدون اسم')}</div>
      <div><strong>${t('Last visit', 'آخر زيارة')}:</strong> ${fmtNiceDate(patient?.lastVisit)}</div>
      <div><strong>${t('Phone', 'الهاتف')}:</strong> ${patient?.phone || '—'}</div>
      <div><strong>${t('Email', 'البريد')}:</strong> ${patient?.email || '—'}</div>
      <div style="grid-column: 1 / -1;"><strong>${t('Address', 'العنوان')}:</strong> ${patient?.address || '—'}</div>
    </div>
  `;
  const clinical = `
    <h2>${t('Clinical profile', 'الملف السريري')}</h2>
    <div class="grid">
      <div><strong>${t('Marital status', 'الحالة الاجتماعية')}:</strong> ${patient?.maritalStatus || t('Unspecified', 'غير محدد')}</div>
      <div><strong>${t('Blood type', 'فصيلة الدم')}:</strong> ${patient?.bloodType || '—'}</div>
      <div style="grid-column: 1 / -1;"><strong>${t('Allergies', 'الحساسيات')}:</strong> ${splitCsv(patient?.allergies).join(', ') || '—'}</div>
      <div style="grid-column: 1 / -1;"><strong>${t('Chronic conditions', 'الأمراض المزمنة')}:</strong> ${splitCsv(patient?.conditions).join(', ') || '—'}</div>
      <div style="grid-column: 1 / -1;"><strong>${t('Current medications', 'الأدوية الحالية')}:</strong> ${splitCsv(patient?.medications).join(', ') || '—'}</div>
    </div>
  `;
  const aiBlock = `
    <h2>${t('AI short report', 'ملخص ذكي مختصر')}</h2>
    <div class="box" style="white-space: pre-wrap;">${ai || t('No AI summary generated yet.', 'لا يوجد ملخص ذكي بعد.')}</div>
  `;

  const xlabRows = (xLabResults || []).map(l => `
    <tr>
      <td>${fmtNiceDateTime(l?.resultDate || l?.createdAt)}</td>
      <td>${l?.labId || '—'}</td>
      <td>${l?.resultValue || '—'}</td>
      <td>${l?.referenceRange || '—'}</td>
      <td>${l?.status || '—'}</td>
      <td>${Number.isFinite(l?.testCount) ? l.testCount : '—'}</td>
    </tr>
  `).join('');

  const reportsRows = (reports || []).map(r => {
    const isLab = String(r?.type || '').toLowerCase() === 'lab';
    return `
      <tr>
        <td>${fmtNiceDateTime(r?.date)}</td>
        <td>${isLab ? t('Lab', 'معملي') : t('Clinic', 'عيادة')}</td>
        <td>${r?.titleAr || r?.titleEn || r?.title || (isLab ? t('Lab Report', 'تقرير معملي') : t('Medical Report', 'تقرير طبي'))}</td>
        <td>${r?.diagnosis || '—'}</td>
        <td>${fmtNiceDateTime(r?.followUp) || '—'}</td>
      </tr>
    `;
  }).join('');

  const apptRows = (appts || []).map(a => `
    <tr>
      <td>${fmtApptFull(a)}</td>
      <td>${String(a?.status || 'pending')}</td>
    </tr>
  `).join('');

  const history = `
    <h2>${t('History', 'السجل')}</h2>
    <h3 style="margin-top:8px;">${t('External lab results', 'نتائج معامل خارجية')}</h3>
    <table>
      <thead>
        <tr>
          <th>${t('Date', 'التاريخ')}</th>
          <th>${t('Lab ID', 'معرف المعمل')}</th>
          <th>${t('Result value', 'النتيجة')}</th>
          <th>${t('Reference range', 'المعدل المرجعي')}</th>
          <th>${t('Status', 'الحالة')}</th>
          <th>${t('Tests', 'الاختبارات')}</th>
        </tr>
      </thead>
      <tbody>${xlabRows || `<tr><td colspan="6" class="muted">${t('No lab results', 'لا توجد نتائج معمل')}</td></tr>`}</tbody>
    </table>

    <h3 style="margin-top:12px;">${t('Reports', 'التقارير')}</h3>
    <table>
      <thead>
        <tr>
          <th>${t('Date', 'التاريخ')}</th>
          <th>${t('Type', 'النوع')}</th>
          <th>${t('Title', 'العنوان')}</th>
          <th>${t('Diagnosis', 'التشخيص')}</th>
          <th>${t('Follow-up', 'المتابعة')}</th>
        </tr>
      </thead>
      <tbody>${reportsRows || `<tr><td colspan="5" class="muted">${t('No reports', 'لا توجد تقارير')}</td></tr>`}</tbody>
    </table>

    <h3 style="margin-top:12px;">${t('Appointments', 'المواعيد')}</h3>
    <table>
      <thead>
        <tr>
          <th>${t('Date/Time', 'الوقت/التاريخ')}</th>
          <th>${t('Status', 'الحالة')}</th>
        </tr>
      </thead>
      <tbody>${apptRows || `<tr><td colspan="2" class="muted">${t('No appointments', 'لا توجد مواعيد')}</td></tr>`}</tbody>
    </table>
  `;
  const dirClass = lang === 'ar' ? 'rtl' : '';
  return `<!doctype html><html lang="${lang}">
    <head><meta charset="utf-8" /><title>${t('Patient Report', 'تقرير المريض')}</title>${css}</head>
    <body class="${dirClass}">
      ${header}
      ${demographics}
      ${clinical}
      ${aiBlock}
      ${history}
      <script>window.onload = () => { window.print(); }</script>
    </body>
  </html>`;
}
