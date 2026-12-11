// Dentist detection & dental module constants for Shafy Doctor web portal.
// Ported from the mobile app (C:\shafy_doctor_mobile\src\lib\dental.js).

// ── Who is a dentist ────────────────────────────────────
const DENTAL_RE = /(أسنان|اسنان|إسنان|تقويم الأسنان|\bdent|orthodont|endodont|periodont|prosthodont|maxillofacial)/i;

export function isDentistProfile(profile) {
  if (!profile) return false;
  if (profile.practiceType === 'general') return false;
  if (profile.isDentist === true || profile.practiceType === 'dental') return true;
  const text = [
    profile.specialty_ar, profile.specialty_en, profile.specialty, profile.speciality,
    profile.specialtyName, profile.category,
  ].filter((v) => typeof v === 'string').join(' ');
  return DENTAL_RE.test(text);
}

// ── Teeth (FDI) ─────────────────────────────────────────
export const adultTeeth = [1, 2, 3, 4].flatMap((q) => Array.from({ length: 8 }, (_, i) => String(q * 10 + i + 1)));
export const childTeeth = [5, 6, 7, 8].flatMap((q) => Array.from({ length: 5 }, (_, i) => String(q * 10 + i + 1)));
export const allTeeth = [...adultTeeth, ...childTeeth];

export function archRows(primary) {
  const teeth = primary ? childTeeth : adultTeeth;
  const n = primary ? 5 : 8;
  return {
    upper: [...teeth.slice(0, n)].reverse().concat(teeth.slice(n, n * 2)),
    lower: [...teeth.slice(n * 3)].reverse().concat(teeth.slice(n * 2, n * 3)),
  };
}

export const SURFACES = [
  { value: 'M', label: 'أنسي M' }, { value: 'D', label: 'وحشي D' }, { value: 'O', label: 'إطباقي O' },
  { value: 'I', label: 'قاطع I' }, { value: 'B', label: 'شدقي B' }, { value: 'L', label: 'لساني L' },
];

export const FINDINGS = {
  sound: { label: 'سليم', color: '#10b981' },
  caries: { label: 'تسوس', color: '#dc2626' },
  restoration: { label: 'حشو', color: '#2563eb' },
  missing: { label: 'مفقود', color: '#64748b' },
  fracture: { label: 'كسر', color: '#ea580c' },
  implant: { label: 'زرعة', color: '#7c3aed' },
  crown: { label: 'تاج', color: '#ca8a04' },
  'root canal': { label: 'علاج عصب', color: '#db2777' },
  bridge: { label: 'جسر', color: '#0891b2' },
  veneer: { label: 'فينير', color: '#0d9488' },
  sealant: { label: 'سيلانت', color: '#65a30d' },
  watch: { label: 'تحت الملاحظة', color: '#f59e0b' },
  other: { label: 'أخرى', color: '#475569' },
};

export const PERIO_SITES = ['MB', 'B', 'DB', 'ML', 'L', 'DL'];

const opts = (map) => Object.entries(map).map(([value, label]) => ({ value, label }));

const STATUS = {
  plans: opts({ proposed: 'مقترحة', accepted: 'موافق عليها', declined: 'مرفوضة', 'in progress': 'جارية', completed: 'منتهية' }),
  labs: opts({ requested: 'مطلوبة', sent: 'اتبعتت', received: 'وصلت', fitted: 'اتركبت', remake: 'إعادة', cancelled: 'ملغية' }),
  referrals: opts({ draft: 'مسودة', sent: 'اتبعتت', accepted: 'اتقبلت', closed: 'مقفولة' }),
  recalls: opts({ due: 'مستحقة', contacted: 'اتكلمنا معاه', booked: 'اتحجز', closed: 'مقفولة' }),
};

export const DENTAL_MODULES = {
  chart: {
    title: 'مخطط الأسنان', singular: 'نتيجة فحص', color: '#2563eb',
    fields: [
      { key: 'tooth', label: 'السن (FDI)', type: 'tooth' },
      { key: 'surfaces', label: 'الأسطح', type: 'surfaces', optional: true },
      { key: 'finding', label: 'النتيجة', type: 'select', options: opts(Object.fromEntries(Object.entries(FINDINGS).map(([k, v]) => [k, v.label]))) },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `السن ${r.tooth} • ${FINDINGS[r.finding]?.label || r.finding}`,
  },
  plans: {
    title: 'خطة العلاج', singular: 'بند في الخطة', color: '#7c3aed',
    fields: [
      { key: 'tooth', label: 'السن (FDI)', type: 'tooth', optional: true },
      { key: 'procedure', label: 'الإجراء', type: 'text' },
      { key: 'phase', label: 'المرحلة', type: 'text', optional: true, placeholder: 'مثال: المرحلة 1 - علاج عاجل' },
      { key: 'estimate', label: 'التكلفة التقديرية (ج.م)', type: 'number' },
      { key: 'status', label: 'الحالة', type: 'select', options: STATUS.plans, default: 'proposed' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `${r.procedure || '-'}${r.tooth ? ` • السن ${r.tooth}` : ''}`,
  },
  performed: {
    title: 'الإجراءات المنفذة', singular: 'إجراء', color: '#059669',
    fields: [
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'procedure', label: 'الإجراء', type: 'text' },
      { key: 'tooth', label: 'السن (FDI)', type: 'tooth', optional: true },
      { key: 'quantity', label: 'الكمية', type: 'number', default: '1' },
      { key: 'fee', label: 'السعر (ج.م)', type: 'number', optional: true },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `${r.procedure || '-'}${r.tooth ? ` • السن ${r.tooth}` : ''}`,
  },
  labs: {
    title: 'حالات المعمل', singular: 'حالة معمل', color: '#0891b2',
    fields: [
      { key: 'caseType', label: 'نوع الحالة', type: 'select', options: opts({ crown: 'تاج', bridge: 'جسر', denture: 'طقم', 'implant restoration': 'تركيبة على زرعة', aligner: 'تقويم شفاف', retainer: 'مثبت', other: 'أخرى' }) },
      { key: 'tooth', label: 'السن (FDI)', type: 'tooth', optional: true },
      { key: 'lab', label: 'اسم المعمل', type: 'text' },
      { key: 'due', label: 'ميعاد الاستلام', type: 'date' },
      { key: 'status', label: 'الحالة', type: 'select', options: STATUS.labs, default: 'requested' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `${labelOf('labs', 'caseType', r.caseType)} • ${r.lab || '-'}`,
  },
  imaging: {
    title: 'الأشعة', singular: 'أشعة', color: '#475569',
    fields: [
      { key: 'type', label: 'نوع الأشعة', type: 'select', options: opts({ periapical: 'Periapical', bitewing: 'Bitewing', panoramic: 'بانوراما', CBCT: 'CBCT', 'intraoral photo': 'صورة داخل الفم', other: 'أخرى' }) },
      { key: 'date', label: 'التاريخ', type: 'date' },
      { key: 'tooth', label: 'السن (FDI)', type: 'tooth', optional: true },
      { key: 'findings', label: 'النتائج', type: 'textarea' },
    ],
    title_of: (r) => `${labelOf('imaging', 'type', r.type)}${r.tooth ? ` • السن ${r.tooth}` : ''}`,
  },
  referrals: {
    title: 'التحويلات', singular: 'تحويل', color: '#b45309',
    fields: [
      { key: 'provider', label: 'الدكتور أو المكان', type: 'text' },
      { key: 'specialty', label: 'التخصص', type: 'text' },
      { key: 'date', label: 'تاريخ التحويل', type: 'date' },
      { key: 'reason', label: 'سبب التحويل', type: 'textarea' },
      { key: 'status', label: 'الحالة', type: 'select', options: STATUS.referrals, default: 'draft' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `${r.provider || '-'} • ${r.specialty || ''}`,
  },
  recalls: {
    title: 'المراجعات الدورية', singular: 'مراجعة', color: '#db2777',
    fields: [
      { key: 'due', label: 'ميعاد المراجعة', type: 'date' },
      { key: 'reason', label: 'السبب', type: 'select', options: opts({ 'routine exam': 'فحص دوري', hygiene: 'تنظيف', 'treatment follow-up': 'متابعة علاج', other: 'أخرى' }) },
      { key: 'status', label: 'الحالة', type: 'select', options: STATUS.recalls, default: 'due' },
      { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
    ],
    title_of: (r) => `${labelOf('recalls', 'reason', r.reason)} • ${r.due || ''}`,
  },
};

export const DENTAL_TABS = [
  { key: 'chart', label: 'المخطط' },
  { key: 'periodontal', label: 'اللثة' },
  { key: 'imaging', label: 'الأشعة' },
  { key: 'plans', label: 'خطة العلاج' },
  { key: 'performed', label: 'المنفذ' },
  { key: 'labs', label: 'المعمل' },
  { key: 'referrals', label: 'التحويلات' },
  { key: 'recalls', label: 'المراجعات' },
];

export function labelOf(kind, key, value) {
  const field = DENTAL_MODULES[kind]?.fields.find((f) => f.key === key);
  return field?.options?.find((o) => o.value === value)?.label || value || '-';
}

export const OPEN_STATUSES = {
  plans: ['proposed', 'accepted', 'in progress'],
  labs: ['requested', 'sent', 'received', 'remake'],
  referrals: ['draft', 'sent'],
  recalls: ['due', 'contacted'],
};

export const NOTE_TEMPLATES = [
  { key: 'exam', label: 'فحص شامل', complaint: 'فحص دوري.', findings: 'الفحص الخارجي: طبيعي. المفصل الفكي: لا طقطقة أو ألم. الأنسجة الرخوة: سليمة. نظافة الفم: \nتم تسجيل مخطط الأسنان وفحص اللثة.', diagnosis: '', plan: 'فحص شامل وتعليمات العناية بالفم.\nالتفريش مرتين يومياً بمعجون بالفلورايد وتنظيف ما بين الأسنان يومياً. العودة لاستكمال خطة العلاج.' },
  { key: 'filling', label: 'حشو تجميلي', complaint: 'حساسية / تسوس في السن .', findings: 'تسوس في السن ، الأسطح . السن حي ولا يوجد ألم عند الطرق.', diagnosis: 'تسوس في العاج.', plan: 'تخدير موضعي: . عازل مطاطي. إزالة التسوس وحشو كومبوزيت (اللون )، ضبط الإطباق والتلميع.\nتجنب المضغ على الجهة المخدرة حتى يزول التخدير. الحساسية البسيطة لأيام طبيعية؛ اتصل إذا استمر الألم.' },
  { key: 'extraction', label: 'خلع', complaint: 'ألم في السن .', findings: 'السن  غير قابل للترميم. تمت مراجعة الأشعة والتاريخ الطبي وأدوية السيولة.', diagnosis: '', plan: 'أخذ الموافقة. تخدير موضعي: . خلع بسيط للسن ، فحص التجويف وإيقاف النزيف بالشاش.\nاضغط على الشاش 30 دقيقة. لا مضمضة أو بصق أو تدخين أو مشروبات ساخنة لمدة 24 ساعة. كمادات باردة للتورم.' },
  { key: 'rct', label: 'علاج عصب', complaint: 'ألم تلقائي / مستمر في السن .', findings: 'السن : الطرق ، اختبار البرودة . الأشعة: .', diagnosis: 'التهاب لب غير عكوس / التهاب حول الذروة.', plan: 'تخدير موضعي: . عازل مطاطي. فتح، طول العمل ، تنظيف وتشكيل حتى ، غسيل بالهيبوكلوريت، حشو القنوات / حشوة دوائية. حشو مؤقت.\nألم بسيط لمدة 2–3 أيام متوقع؛ تناول المسكن الموصوف. تجنب الأكل الصلب على السن حتى التاج أو الحشو النهائي.' },
  { key: 'hygiene', label: 'تنظيف وتلميع', complaint: 'تنظيف دوري.', findings: 'بلاك وجير . نزيف عند السبر . تمت مراجعة مخطط اللثة.', diagnosis: 'التهاب لثة / التهاب دواعم مرحلة ، درجة .', plan: 'إزالة الجير فوق اللثة والتلميع وتعليمات العناية بالفم.\nقد تكون اللثة حساسة ليوم. التفريش مرتين يومياً وتنظيف ما بين الأسنان.' },
  { key: 'crown', label: 'تحضير تاج', complaint: 'تاج للسن  حسب الخطة.', findings: 'السن : .', diagnosis: '', plan: 'تخدير موضعي: . تحضير التاج، طبعة / مسح رقمي، اللون ، تثبيت تاج مؤقت. تم إنشاء حالة معمل.\nتجنب الأكل اللزج على التاج المؤقت. إذا سقط احتفظ به واتصل بالعيادة.' },
];

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dentalRecordTime(record) {
  const value = record.updatedAt ?? record.createdAt;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value?.seconds === 'number') return value.seconds * 1000 + (value.nanoseconds || 0) / 1e6;
  if (typeof value === 'number') return value;
  return Date.parse(value) || 0;
}

export function toothStates(records) {
  const chart = records.filter((record) => record.kind === 'chart' && record.tooth);
  chart.sort((a, b) => dentalRecordTime(a) - dentalRecordTime(b));
  return Object.fromEntries(chart.map((record) => [record.tooth, record]));
}

export const STATUS_COLORS = {
  proposed: '#64748b', accepted: '#2563eb', declined: '#94a3b8', 'in progress': '#d97706', completed: '#059669',
  requested: '#64748b', sent: '#2563eb', received: '#0891b2', fitted: '#059669', remake: '#dc2626', cancelled: '#94a3b8',
  draft: '#64748b', closed: '#94a3b8', due: '#d97706', contacted: '#2563eb', booked: '#059669',
};

DENTAL_MODULES.payments = {
  title: 'دفعات الخطة', singular: 'دفعة', color: '#059669',
  fields: [
    { key: 'amount', label: 'المبلغ (ج.م)', type: 'number' },
    { key: 'date', label: 'التاريخ', type: 'date' },
    { key: 'method', label: 'طريقة الدفع', type: 'select', default: 'cash', options: opts({ cash: 'كاش', card: 'كارت', transfer: 'تحويل / محفظة', instapay: 'InstaPay' }) },
    { key: 'notes', label: 'ملاحظات', type: 'textarea', optional: true },
  ],
  title_of: (r) => `${Number(r.amount || 0).toLocaleString('en-US')} ج.م • ${labelOf('payments', 'method', r.method)}`,
};

export function planFinance(records) {
  const items = records.filter((r) => r.kind === 'plans' && r.status !== 'declined');
  const total = items.reduce((s, r) => s + Number(r.estimate || 0), 0);
  const done = items.filter((r) => r.status === 'completed').reduce((s, r) => s + Number(r.estimate || 0), 0);
  const paid = records.filter((r) => r.kind === 'payments').reduce((s, r) => s + Number(r.amount || 0), 0);
  return { total, done, paid, remaining: Math.max(total - paid, 0), count: items.length, completed: items.filter((r) => r.status === 'completed').length };
}

export const DEFAULT_PROCEDURES = [
  { key: 'exam', label: 'كشف وتشخيص', price: 200, duration: 20, sessions: 1 },
  { key: 'scaling', label: 'تنظيف جير وتلميع', price: 500, duration: 40, sessions: 1, postOp: 'scaling' },
  { key: 'filling', label: 'حشو كومبوزيت', price: 700, duration: 40, sessions: 1, postOp: 'filling' },
  { key: 'amalgam', label: 'حشو أملغم', price: 400, duration: 30, sessions: 1, postOp: 'filling' },
  { key: 'rct', label: 'علاج عصب', price: 2000, duration: 60, sessions: 2, postOp: 'rct' },
  { key: 'extraction', label: 'خلع بسيط', price: 400, duration: 30, sessions: 1, postOp: 'extraction' },
  { key: 'surgical', label: 'خلع جراحي / ضرس عقل', price: 1500, duration: 60, sessions: 1, postOp: 'surgery' },
  { key: 'crown', label: 'تاج (طربوش)', price: 3000, duration: 60, sessions: 2, postOp: 'crown' },
  { key: 'bridge', label: 'جسر', price: 8000, duration: 60, sessions: 3, postOp: 'crown' },
  { key: 'implant', label: 'زرعة', price: 15000, duration: 90, sessions: 3, postOp: 'implant' },
  { key: 'denture', label: 'طقم', price: 6000, duration: 45, sessions: 4 },
  { key: 'ortho', label: 'تقويم (جلسة متابعة)', price: 800, duration: 30, sessions: 1, postOp: 'ortho' },
  { key: 'whitening', label: 'تبييض', price: 3000, duration: 60, sessions: 1, postOp: 'whitening' },
  { key: 'veneer', label: 'فينير', price: 4000, duration: 60, sessions: 2 },
  { key: 'pedo', label: 'علاج أطفال', price: 500, duration: 30, sessions: 1 },
];

export function doctorProcedures(doctor) {
  const custom = Array.isArray(doctor?.dentalProcedures) ? doctor.dentalProcedures : [];
  const byKey = Object.fromEntries(custom.map((p) => [p.key, p]));
  const merged = DEFAULT_PROCEDURES.map((p) => ({ ...p, ...(byKey[p.key] || {}) }));
  const extra = custom.filter((p) => !DEFAULT_PROCEDURES.some((d) => d.key === p.key));
  return [...merged, ...extra].filter((p) => p.active !== false);
}

export const procedureLabel = (appt) => appt?.procedure || '';

export function dentalAppointmentAmount(appointment) {
  for (const value of [appointment.totalAmount, appointment.totalCost, appointment.doctorPrice]) {
    if (value != null && value !== '' && Number.isFinite(Number(value)) && Number(value) >= 0) return Number(value);
  }
  return null;
}

export function revenueByDentalProcedure(appointments, getAmount) {
  const procedures = new Map();
  for (const appointment of appointments) {
    const { count, total } = procedures.get(appointment.procedure) || { count: 0, total: 0 };
    procedures.set(appointment.procedure, { count: count + 1, total: total + getAmount(appointment) });
  }
  return [...procedures].sort((a, b) => b[1].total - a[1].total);
}

export const POST_OP = {
  extraction: { title: 'بعد الخلع', text: 'تعليمات بعد الخلع 🦷\n• اضغط على الشاش 30 دقيقة.\n• ممنوع المضمضة أو البصق أو الشفاط أو التدخين 24 ساعة.\n• كمادات تلج من بره أول يوم.\n• أكل طري وبارد، وابعد عن الناحية دي.\n• من تاني يوم مضمضة بمياه دافية وملح بعد الأكل.\n• لو النزيف ما وقفش أو الورم زاد كلمنا فوراً.' },
  surgery: { title: 'بعد الجراحة', text: 'تعليمات بعد الجراحة 🦷\n• اضغط على الشاش ساعة.\n• كمادات تلج 15 دقيقة كل ساعة أول يوم.\n• خد المضاد الحيوي والمسكن في مواعيدهم.\n• ممنوع التدخين والمشروبات السخنة والشفاط 3 أيام.\n• نام وراسك مرفوعة أول ليلة.\n• فك الغرز بعد أسبوع.' },
  rct: { title: 'بعد علاج العصب', text: 'تعليمات بعد علاج العصب 🦷\n• ألم بسيط 2–3 أيام طبيعي، خد المسكن.\n• ابعد عن الأكل الناشف على السنة لحد الحشو النهائي / الطربوش.\n• لو الحشو المؤقت وقع أو حصل ورم كلمنا.\n• متنساش ميعاد الجلسة الجاية.' },
  filling: { title: 'بعد الحشو', text: 'تعليمات بعد الحشو 🦷\n• متاكلش لحد ما البنج يروح.\n• حساسية بسيطة لأيام طبيعية.\n• لو حسيت إن الحشو عالي وانت بتعض كلمنا نظبطه.' },
  scaling: { title: 'بعد التنظيف', text: 'تعليمات بعد التنظيف 🦷\n• اللثة ممكن تبقى حساسة يوم.\n• فرشة ناعمة مرتين في اليوم وخيط أسنان.\n• ابعد عن الشاي والقهوة والسجاير 24 ساعة.' },
  crown: { title: 'بعد الطربوش', text: 'تعليمات بعد التركيبة 🦷\n• ابعد عن الأكل اللزج والناشف على التركيبة المؤقتة.\n• لو المؤقت وقع احتفظ بيه وكلمنا.\n• نضف حوالين التركيبة بالخيط كويس.' },
  implant: { title: 'بعد الزرعة', text: 'تعليمات بعد الزرعة 🦷\n• كمادات تلج أول يوم.\n• المضاد الحيوي والمسكن والغسول في مواعيدهم.\n• أكل طري، وابعد عن مكان الزرعة.\n• ممنوع التدخين تماماً — بيأثر على نجاح الزرعة.\n• متابعة بعد أسبوع.' },
  ortho: { title: 'بعد شد التقويم', text: 'تعليمات التقويم 🦷\n• ألم بسيط يومين بعد الشد طبيعي.\n• ابعد عن الأكل الناشف واللزج.\n• استخدم فرشة التقويم بعد كل أكلة.\n• لو سلك بيجرح استخدم الشمع وكلمنا.' },
  whitening: { title: 'بعد التبييض', text: 'تعليمات بعد التبييض 🦷\n• 48 ساعة "نظام أبيض": ابعد عن الشاي والقهوة والكركديه والصلصة والسجاير.\n• حساسية بسيطة طبيعية.' },
};

export const RX_PRESETS = [
  { key: 'extraction', label: 'بعد الخلع', meds: [
    { name: 'Augmentin 1g', dose: 'قرص', frequency: 'كل 12 ساعة', duration: '5 أيام' },
    { name: 'Brufen 400mg', dose: 'قرص', frequency: 'كل 8 ساعات بعد الأكل', duration: '3 أيام' },
    { name: 'Hexitol mouthwash', dose: 'مضمضة', frequency: 'مرتين يومياً (من تاني يوم)', duration: 'أسبوع' },
  ] },
  { key: 'abscess', label: 'خراج / التهاب', meds: [
    { name: 'Augmentin 1g', dose: 'قرص', frequency: 'كل 12 ساعة', duration: '7 أيام' },
    { name: 'Flagyl 500mg', dose: 'قرص', frequency: 'كل 8 ساعات', duration: '7 أيام' },
    { name: 'Cataflam 50mg', dose: 'قرص', frequency: 'كل 8 ساعات بعد الأكل', duration: '3 أيام' },
  ] },
  { key: 'pain', label: 'ألم عصب', meds: [
    { name: 'Brufen 400mg', dose: 'قرص', frequency: 'كل 8 ساعات بعد الأكل', duration: '3 أيام' },
    { name: 'Panadol Extra', dose: 'قرص', frequency: 'عند اللزوم (بالتبادل)', duration: '3 أيام' },
  ] },
  { key: 'allergy', label: 'حساسية بنسلين', meds: [
    { name: 'Dalacin C 300mg', dose: 'كبسولة', frequency: 'كل 8 ساعات', duration: '5 أيام' },
    { name: 'Panadol Extra', dose: 'قرص', frequency: 'كل 8 ساعات', duration: '3 أيام' },
  ] },
  { key: 'perio', label: 'لثة', meds: [
    { name: 'Hexitol mouthwash', dose: 'مضمضة', frequency: 'مرتين يومياً', duration: 'أسبوعين' },
    { name: 'Flagyl 500mg', dose: 'قرص', frequency: 'كل 8 ساعات', duration: '7 أيام' },
    { name: 'Kenacomb orabase', dose: 'دهان', frequency: '3 مرات يومياً', duration: '5 أيام' },
  ] },
  { key: 'implant', label: 'زرعة / جراحة', meds: [
    { name: 'Augmentin 1g', dose: 'قرص', frequency: 'كل 12 ساعة', duration: '7 أيام' },
    { name: 'Cataflam 50mg', dose: 'قرص', frequency: 'كل 8 ساعات بعد الأكل', duration: '5 أيام' },
    { name: 'Hexitol mouthwash', dose: 'مضمضة', frequency: 'مرتين يومياً', duration: 'أسبوعين' },
    { name: 'Alphintern', dose: 'قرص', frequency: '3 مرات يومياً', duration: '5 أيام' },
  ] },
];

const txt = (v) => (Array.isArray(v) ? v.join(' ') : String(v || '')).toLowerCase();
export function dentalAlerts(patient = {}) {
  const meds = txt(patient.medications);
  const cond = txt(patient.conditions);
  const allergy = txt(patient.allergies);
  const out = [];
  if (/(warfarin|marevan|rivaroxaban|xarelto|apixaban|eliquis|dabigatran|pradaxa|clopidogrel|plavix|سيولة|ماريفان|اسبوسيد|aspirin|aspocid)/.test(meds)) out.push({ t: 'على أدوية سيولة: راجع مضاد التخثر وخطة الإجراء مع الطبيب المعالج عند الحاجة', c: '#dc2626' });
  if (/(alendronate|fosamax|zoledronic|aclasta|ibandronate|bonviva|denosumab|prolia|بايفوسفونيت)/.test(meds)) out.push({ t: 'بايفوسفونيت / Denosumab: راجع التاريخ الدوائي قبل تحديد خطة الإجراء', c: '#dc2626' });
  if (/(صمام|valve|endocarditis|التهاب الشغاف|prosthetic)/.test(cond)) out.push({ t: 'صمام صناعي / تاريخ التهاب شغاف: راجع الحاجة إلى الوقاية بالمضاد الحيوي حسب الحالة والإجراء', c: '#d97706' });
  if (patient.isDiabetic || /(سكر|diab)/.test(cond)) out.push({ t: 'سكري: راجع ضبط السكر والأدوية قبل الإجراء', c: '#d97706' });
  if (patient.isPregnant) out.push({ t: 'حامل: راجع مرحلة الحمل والتاريخ الطبي عند التخطيط للإجراء', c: '#db2777' });
  if (/(بنسلين|penicillin|amoxicillin|augmentin)/.test(allergy)) out.push({ t: 'حساسية بنسلين: راجع نوع الحساسية قبل اختيار الدواء', c: '#dc2626' });
  if (/(بنج|lidocaine|articaine|mepivacaine|مخدر|anesth)/.test(allergy)) out.push({ t: 'حساسية من البنج الموضعي: راجع النوع قبل الحقن', c: '#dc2626' });
  if (/(ضغط|hypertens)/.test(cond)) out.push({ t: 'ضغط: راجع قياس الضغط والتاريخ الدوائي قبل التخدير', c: '#d97706' });
  if (patient.isSmoker) out.push({ t: 'مدخن: خطر Dry socket وفشل الزرعة أعلى', c: '#64748b' });
  return out;
}

export const ANESTHETICS = [
  { key: 'lido', label: 'Lidocaine 2% + epi', mgPerMl: 20, mgPerKg: 7, maxMg: 500 },
  { key: 'arti', label: 'Articaine 4% + epi', mgPerMl: 40, mgPerKg: 7, maxMg: 500 },
  { key: 'mepi', label: 'Mepivacaine 3%', mgPerMl: 30, mgPerKg: 6.6, maxMg: 400 },
  { key: 'prilo', label: 'Prilocaine 3% (Citanest)', mgPerMl: 30, mgPerKg: 8, maxMg: 600 },
];
export const CARTRIDGE_ML = 1.8;

export function anestheticDose(key, weightKg, cartridges = 0) {
  const a = ANESTHETICS.find((x) => x.key === key) || ANESTHETICS[0];
  const w = Number(weightKg) || 0;
  const maxMg = w ? Math.min(a.mgPerKg * w, a.maxMg) : a.maxMg;
  const perCart = a.mgPerMl * CARTRIDGE_ML;
  const usedMg = Number(cartridges || 0) * perCart;
  return { maxMg: Math.round(maxMg), maxCartridges: Math.floor((maxMg / perCart) * 10) / 10, usedMg: Math.round(usedMg), over: usedMg > maxMg, weightKnown: !!w };
}
