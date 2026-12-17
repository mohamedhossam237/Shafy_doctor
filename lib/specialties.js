// Specialty workspaces for non-dental doctors (cardiology, ophthalmology, internal medicine).
// Dental has its own, much larger module in lib/dental.js; this file is the lightweight, data-driven
// counterpart: one config object per specialty drives detection, accent colours, the visit-screen
// panel, note templates and prescription presets. Adding a specialty = adding one entry to SPECIALTIES.

export const SPECIALTY_KEYS = ['cardiology', 'ophthalmology', 'internal'];

// Matches Arabic/English specialty names stored on the doctor profile.
const DETECT = {
  cardiology: /(قلب|قسطرة|cardio|cardiac|heart)/i,
  ophthalmology: /(عيون|عين|رمد|ophthalm|eye)/i,
  internal: /(باطن|باطنة|internal medicine|internist|general medicine|\binternal\b)/i,
};

/**
 * Returns 'cardiology' | 'ophthalmology' | 'internal' | null.
 * An explicit `practiceType` chosen in Settings wins over text detection; 'general' opts out.
 */
export function detectSpecialty(profile) {
  if (!profile) return null;
  const explicit = profile.practiceType;
  if (SPECIALTY_KEYS.includes(explicit)) return explicit;
  if (explicit === 'general' || explicit === 'dental' || profile.isDentist === true) return null;
  const text = [
    profile.specialty_key, profile.specialty_ar, profile.specialty_en, profile.specialty,
    profile.speciality, profile.specialtyName, profile.category,
  ].filter((v) => typeof v === 'string').join(' ');
  return SPECIALTY_KEYS.find((key) => DETECT[key].test(text)) || null;
}

// ── Field helpers ───────────────────────────────────────
const sel = (...pairs) => pairs.map(([value, ar, en]) => ({ value, ar, en }));
const text = (key, ar, en, extra = {}) => ({ key, type: 'text', ar, en, ...extra });
const num = (key, ar, en, unit, extra = {}) => ({ key, type: 'number', ar, en, unit, ...extra });
const select = (key, ar, en, options, extra = {}) => ({ key, type: 'select', ar, en, options, ...extra });
const multi = (key, ar, en, options, extra = {}) => ({ key, type: 'multi', ar, en, options, ...extra });

const n = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const x = Number(String(v).replace(',', '.'));
  return Number.isFinite(x) ? x : null;
};

// ── Cardiology ──────────────────────────────────────────
const cardiology = {
  key: 'cardiology',
  ar: 'القلب والأوعية الدموية', en: 'Cardiology',
  panelAr: 'القلب', panelEn: 'Cardiac',
  brandAr: 'شافي للقلب', brandEn: 'Shafy Cardiology',
  clinicAr: 'عيادة القلب', clinicEn: 'Cardiology Clinic',
  color: '#be123c',
  trackKeys: ['ef', 'rate', 'qtc'],
  problemSystem: 'heart',
  sections: [
    { key: 'symptoms', ar: 'الأعراض', en: 'Symptoms', fields: [
      select('chestPain', 'ألم الصدر', 'Chest pain', sel(
        ['none', 'لا يوجد', 'None'], ['typical', 'ذبحة نموذجية', 'Typical angina'],
        ['atypical', 'غير نموذجي', 'Atypical'], ['noncardiac', 'غير قلبي', 'Non-cardiac'])),
      select('nyha', 'تصنيف NYHA', 'NYHA class', sel(['I', 'I', 'I'], ['II', 'II', 'II'], ['III', 'III', 'III'], ['IV', 'IV', 'IV'])),
      multi('sx', 'أعراض أخرى', 'Other symptoms', sel(
        ['palpitations', 'خفقان', 'Palpitations'], ['syncope', 'إغماء', 'Syncope'], ['dyspnea', 'ضيق نفس', 'Dyspnea'],
        ['orthopnea', 'ضيق نفس عند الاستلقاء', 'Orthopnea'], ['edema', 'ورم بالقدمين', 'Leg edema'], ['claudication', 'ألم عند المشي', 'Claudication'])),
    ] },
    { key: 'risk', ar: 'عوامل الخطورة', en: 'Risk factors', fields: [
      multi('factors', 'عوامل الخطورة', 'Risk factors', sel(
        ['htn', 'ضغط', 'Hypertension'], ['dm', 'سكر', 'Diabetes'], ['smoking', 'تدخين', 'Smoking'],
        ['lipids', 'دهون', 'Dyslipidemia'], ['family', 'تاريخ عائلي', 'Family history'], ['ckd', 'فشل كلوي', 'CKD'], ['obesity', 'سمنة', 'Obesity'])),
    ] },
    { key: 'exam', ar: 'الفحص', en: 'Examination', fields: [
      text('sounds', 'أصوات القلب', 'Heart sounds', { placeholder: 'S1 S2 طبيعية' }),
      text('murmur', 'نفخة', 'Murmur', { placeholder: 'لا يوجد / Systolic 2/6 apex' }),
      text('jvp', 'الوريد الوداجي JVP', 'JVP', {}),
      text('chest', 'الصدر', 'Chest', { placeholder: 'Clear / Basal crepitations' }),
    ] },
    { key: 'ecg', ar: 'رسم القلب ECG', en: 'ECG', fields: [
      select('rhythm', 'الإيقاع', 'Rhythm', sel(
        ['sinus', 'جيبي منتظم', 'Sinus'], ['af', 'رجفان أذيني', 'Atrial fibrillation'], ['flutter', 'رفرفة أذينية', 'Flutter'], ['other', 'آخر', 'Other'])),
      num('rate', 'المعدل', 'Rate', 'bpm'),
      num('qtc', 'QTc', 'QTc', 'ms'),
      text('st', 'ST-T / التغيرات', 'ST-T changes', { placeholder: 'No acute changes' }),
    ] },
    { key: 'echo', ar: 'الإيكو', en: 'Echo', fields: [
      num('ef', 'الكسر القذفي EF', 'EF', '%'),
      text('lv', 'البطين الأيسر', 'LV', { placeholder: 'Normal size, no RWMA' }),
      text('valves', 'الصمامات', 'Valves', { placeholder: 'Mild MR' }),
      num('pasp', 'ضغط الشريان الرئوي', 'PASP', 'mmHg'),
    ] },
  ],
  flags(v, ar) {
    const out = [];
    const ef = n(v.ef); const rate = n(v.rate); const qtc = n(v.qtc);
    if (ef !== null && ef < 40) out.push({ level: 'error', text: ar ? `EF ${ef}% — ضعف شديد (HFrEF)` : `EF ${ef}% — reduced (HFrEF)` });
    else if (ef !== null && ef < 50) out.push({ level: 'warning', text: ar ? `EF ${ef}% — ضعف خفيف` : `EF ${ef}% — mildly reduced` });
    if (rate !== null && rate > 100) out.push({ level: 'warning', text: ar ? `نبض سريع ${rate}` : `Tachycardia ${rate}` });
    if (rate !== null && rate < 50) out.push({ level: 'warning', text: ar ? `نبض بطيء ${rate}` : `Bradycardia ${rate}` });
    if (qtc !== null && qtc > 450) out.push({ level: 'warning', text: ar ? `QTc ${qtc} طويل — راجع الأدوية` : `QTc ${qtc} prolonged — review drugs` });
    if (v.rhythm === 'af' || v.rhythm === 'flutter') out.push({ level: 'info', text: ar ? 'قيّم CHA₂DS₂-VASc' : 'Assess CHA₂DS₂-VASc' });
    if (v.chestPain === 'typical') out.push({ level: 'warning', text: ar ? 'ذبحة نموذجية — فكّر في اختبار إجهاد/قسطرة' : 'Typical angina — consider stress test / angiography' });
    return out;
  },
  templates: [
    { key: 'htn', ar: 'متابعة ضغط', en: 'Hypertension follow-up', followDays: 14,
      complaint: 'متابعة ارتفاع ضغط الدم. صداع / دوخة: . الالتزام بالأدوية: .',
      findings: 'الضغط : ، النبض . أصوات القلب طبيعية، لا نفخات. الصدر سليم. لا ورم بالقدمين.',
      diagnosis: 'ارتفاع ضغط الدم أساسي — مسيطر عليه / غير مسيطر.',
      plan: 'الاستمرار على العلاج / تعديل الجرعة: . تقليل الملح، رياضة منتظمة. قياس الضغط بالمنزل وتسجيله. متابعة بعد أسبوعين-4 أسابيع.' },
    { key: 'chestpain', ar: 'ألم صدر', en: 'Chest pain', followDays: 7,
      complaint: 'ألم بالصدر منذ ، طبيعته ، يزيد مع المجهود / الراحة، يمتد إلى .',
      findings: 'الضغط ، النبض . أصوات القلب . الصدر . ECG: .',
      diagnosis: 'ألم صدر — قلبي المنشأ محتمل / غير قلبي.',
      plan: 'ECG وتحاليل إنزيمات القلب عند الحاجة. اختبار مجهود / إيكو. أسبيرين حسب التقييم. التوجه للطوارئ إذا زاد الألم أو ظهر عرق/ضيق نفس.' },
    { key: 'hf', ar: 'قصور القلب', en: 'Heart failure', followDays: 14,
      complaint: 'متابعة قصور القلب. ضيق نفس عند المجهود / الاستلقاء: . تورم القدمين: .',
      findings: 'NYHA class . الوزن . JVP . الصدر . ورم القدمين . EF بآخر إيكو: %.',
      diagnosis: 'قصور القلب — HFrEF / HFpEF، مستقر / غير مستقر.',
      plan: 'تعديل مدرّات البول والعلاج الدوائي حسب الحالة. تقليل الملح والسوائل، وزن يومي، مراجعة الكرياتينين والبوتاسيوم.' },
    { key: 'af', ar: 'رجفان أذيني', en: 'Atrial fibrillation', followDays: 14,
      complaint: 'خفقان / إرهاق / اكتشاف رجفان بالصدفة.',
      findings: 'النبض غير منتظم، معدله . الضغط . ECG: رجفان أذيني بمعدل بطيني .',
      diagnosis: 'رجفان أذيني — CHA₂DS₂-VASc: ، HAS-BLED: .',
      plan: 'التحكم في المعدل/الإيقاع. مضاد تخثر حسب CHA₂DS₂-VASc وHAS-BLED مع مراجعة وظائف الكلى. إيكو وفحص الغدة الدرقية.' },
    { key: 'postmi', ar: 'بعد جلطة / دعامة', en: 'Post-MI / stent', followDays: 30,
      complaint: 'متابعة بعد جلطة قلبية / تركيب دعامات بتاريخ .',
      findings: 'الضغط ، النبض . لا ألم صدر حالياً. أصوات القلب . آخر إيكو EF %.',
      diagnosis: 'مرض الشريان التاجي بعد جلطة / دعامة.',
      plan: 'الاستمرار على مضادات الصفائح، ستاتين، حاصر بيتا حسب الحالة. هدف LDL ، تأهيل قلبي، إيقاف التدخين، متابعة.' },
  ],
  rx: [
    { key: 'htn', ar: 'ضغط مرتفع', en: 'Hypertension', meds: [
      { name: 'Amlor 5mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
      { name: 'Concor 5mg', dose: 'قرص', frequency: 'مرة يومياً صباحاً', duration: 'شهر' },
    ] },
    { key: 'secondary', ar: 'وقاية ثانوية', en: 'Secondary prevention', meds: [
      { name: 'Ascard 75mg', dose: 'قرص', frequency: 'مرة يومياً بعد الأكل', duration: 'شهر' },
      { name: 'Lipitor 40mg', dose: 'قرص', frequency: 'مرة يومياً مساءً', duration: 'شهر' },
      { name: 'Concor 2.5mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
    ] },
    { key: 'hf', ar: 'قصور القلب', en: 'Heart failure', meds: [
      { name: 'Concor 2.5mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
      { name: 'Aldactone 25mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
      { name: 'Lasix 40mg', dose: 'قرص', frequency: 'مرة يومياً صباحاً', duration: 'أسبوعين' },
    ] },
    { key: 'af', ar: 'رجفان أذيني', en: 'Atrial fibrillation', meds: [
      { name: 'Concor 5mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
      { name: 'Xarelto 20mg', dose: 'قرص', frequency: 'مرة يومياً مع العشاء', duration: 'شهر', notes: 'راجع وظائف الكلى قبل الجرعة' },
    ] },
  ],
};

// ── Ophthalmology ───────────────────────────────────────
const VA = sel(['6/6', '6/6', '6/6'], ['6/9', '6/9', '6/9'], ['6/12', '6/12', '6/12'], ['6/18', '6/18', '6/18'],
  ['6/24', '6/24', '6/24'], ['6/36', '6/36', '6/36'], ['6/60', '6/60', '6/60'], ['CF', 'عد أصابع CF', 'CF'],
  ['HM', 'حركة يد HM', 'HM'], ['PL', 'إدراك ضوء PL', 'PL'], ['NPL', 'لا إدراك ضوء NPL', 'NPL']);

const ophthalmology = {
  key: 'ophthalmology',
  ar: 'طب وجراحة العيون', en: 'Ophthalmology',
  panelAr: 'العيون', panelEn: 'Eye exam',
  brandAr: 'شافي للعيون', brandEn: 'Shafy Eye Care',
  clinicAr: 'عيادة العيون', clinicEn: 'Eye Clinic',
  color: '#0369a1',
  trackKeys: ['iopOD', 'iopOS', 'cdOD', 'cdOS'],
  sections: [
    { key: 'va', ar: 'حدة الإبصار', en: 'Visual acuity', fields: [
      select('uvaOD', 'بدون نظارة — يمين OD', 'UCVA OD', VA), select('uvaOS', 'بدون نظارة — يسار OS', 'UCVA OS', VA),
      select('bcvaOD', 'مع التصحيح — يمين OD', 'BCVA OD', VA), select('bcvaOS', 'مع التصحيح — يسار OS', 'BCVA OS', VA),
    ] },
    { key: 'refraction', ar: 'قياس النظر', en: 'Refraction', fields: [
      text('refOD', 'يمين OD', 'OD', { placeholder: '-2.00 / -0.50 × 180', ltr: true }),
      text('refOS', 'يسار OS', 'OS', { placeholder: '-1.75 / -0.75 × 10', ltr: true }),
      text('add', 'Add (القراءة)', 'Add', { placeholder: '+1.50', ltr: true }),
    ] },
    { key: 'iop', ar: 'ضغط العين', en: 'IOP', fields: [
      num('iopOD', 'يمين OD', 'OD', 'mmHg'), num('iopOS', 'يسار OS', 'OS', 'mmHg'),
      select('iopMethod', 'الطريقة', 'Method', sel(['nct', 'هواء NCT', 'NCT'], ['goldmann', 'Goldmann', 'Goldmann'], ['icare', 'iCare', 'iCare'])),
    ] },
    { key: 'anterior', ar: 'الجزء الأمامي (Slit lamp)', en: 'Anterior segment', fields: [
      text('anteriorOD', 'يمين OD', 'OD', { placeholder: 'ملتحمة هادئة، قرنية صافية، حجرة أمامية عميقة، عدسة صافية' }),
      text('anteriorOS', 'يسار OS', 'OS', { placeholder: 'ملتحمة هادئة، قرنية صافية، حجرة أمامية عميقة، عدسة صافية' }),
      text('pupils', 'الحدقة', 'Pupils', { placeholder: 'متساوية، تستجيب للضوء' }),
      text('motility', 'حركة العين', 'Motility', { placeholder: 'كاملة في كل الاتجاهات' }),
    ] },
    { key: 'fundus', ar: 'قاع العين', en: 'Fundus', fields: [
      num('cdOD', 'C/D يمين', 'C/D OD', '', { step: 0.1, max: 1 }), num('cdOS', 'C/D يسار', 'C/D OS', '', { step: 0.1, max: 1 }),
      text('fundusOD', 'يمين OD', 'OD', { placeholder: 'قرص بصري وردي، بقعة سليمة' }),
      text('fundusOS', 'يسار OS', 'OS', { placeholder: 'قرص بصري وردي، بقعة سليمة' }),
    ] },
  ],
  flags(v, ar) {
    const out = [];
    const od = n(v.iopOD); const os = n(v.iopOS);
    if ((od !== null && od > 21) || (os !== null && os > 21)) {
      out.push({ level: 'warning', text: ar ? `ضغط العين مرتفع (${od ?? '—'} / ${os ?? '—'}) — اشتباه جلوكوما` : `Raised IOP (${od ?? '—'} / ${os ?? '—'}) — glaucoma work-up` });
    }
    if (od !== null && os !== null && Math.abs(od - os) >= 5) out.push({ level: 'info', text: ar ? 'فرق ≥ 5 مم زئبق بين العينين' : 'Inter-eye IOP asymmetry ≥ 5 mmHg' });
    const cd = Math.max(n(v.cdOD) ?? 0, n(v.cdOS) ?? 0);
    if (cd >= 0.6) out.push({ level: 'warning', text: ar ? `C/D ${cd} — راجع العصب البصري / مجال الرؤية / OCT` : `C/D ${cd} — review optic nerve / fields / OCT` });
    const poor = ['CF', 'HM', 'PL', 'NPL', '6/60'];
    if (poor.includes(v.bcvaOD) || poor.includes(v.bcvaOS)) out.push({ level: 'error', text: ar ? 'حدة إبصار ضعيفة مع التصحيح — ابحث عن السبب' : 'Poor BCVA — look for the cause' });
    return out;
  },
  templates: [
    { key: 'refraction', ar: 'قياس نظر', en: 'Refraction', followDays: 30,
      complaint: 'ضعف في الرؤية عن بعد / قريب، صداع عند القراءة.',
      findings: 'حدة الإبصار بدون تصحيح: OD ، OS . مع التصحيح: OD ، OS . ضغط العين OD ، OS . الجزء الأمامي سليم. قاع العين سليم.',
      diagnosis: 'قصر نظر / طول نظر / استجماتيزم / ضعف نظر القراءة.',
      plan: 'وصف نظارة بالقياس الموضح. إعادة الفحص بعد سنة (أو 6 أشهر للأطفال).' },
    { key: 'redeye', ar: 'احمرار العين', en: 'Red eye', followDays: 7,
      complaint: 'احمرار / حكة / إفرازات بالعين منذ ، مع / بدون ألم أو ضعف رؤية.',
      findings: 'حدة الإبصار . الملتحمة محتقنة، الإفرازات . القرنية صافية / صبغة الفلورسين: . الحجرة الأمامية . ضغط العين .',
      diagnosis: 'التهاب الملتحمة بكتيري / فيروسي / تحسسي. جفاف العين.',
      plan: 'قطرة مناسبة، تجنب حك العين، نظافة اليدين. دموع صناعية. العودة فوراً عند ألم شديد أو ضعف رؤية.' },
    { key: 'dryeye', ar: 'جفاف العين', en: 'Dry eye', followDays: 30,
      complaint: 'حرقان / إحساس برمل / دموع زائدة، يزيد مع الشاشات.',
      findings: 'زمن تكسر الدموع TBUT: ثانية. صبغة الفلورسين: . الجفون والغدد الدهنية .',
      diagnosis: 'جفاف العين / خلل الغدد الدهنية بالجفن.',
      plan: 'دموع صناعية بدون مواد حافظة، كمادات دافئة وتدليك الجفن، قاعدة 20-20-20 مع الشاشات.' },
    { key: 'glaucoma', ar: 'متابعة جلوكوما', en: 'Glaucoma follow-up', followDays: 30,
      complaint: 'متابعة جلوكوما / ارتفاع ضغط العين. الالتزام بالقطرة: .',
      findings: 'ضغط العين OD ، OS . C/D OD ، OS . حدة الإبصار . زاوية الحجرة: .',
      diagnosis: 'جلوكوما زاوية مفتوحة / اشتباه جلوكوما — مسيطر / غير مسيطر.',
      plan: 'الاستمرار على القطرة / تعديل. مجال رؤية وOCT كل 6-12 شهر. متابعة بعد .' },
    { key: 'diabetic', ar: 'فحص سكر العين', en: 'Diabetic eye screening', followDays: 30,
      complaint: 'فحص دوري لقاع العين لمريض سكر منذ سنة.',
      findings: 'حدة الإبصار . قاع العين بعد توسيع الحدقة: نزيف / نضح / أوعية جديدة: . البقعة: .',
      diagnosis: 'لا اعتلال شبكية سكري / اعتلال غير تكاثري خفيف-متوسط-شديد / تكاثري. وذمة بقعية: .',
      plan: 'التحكم في السكر والضغط والدهون. OCT / فلوريسين حسب الحالة. المتابعة بعد .' },
  ],
  rx: [
    { key: 'bacterial', ar: 'التهاب ملتحمة بكتيري', en: 'Bacterial conjunctivitis', meds: [
      { name: 'Vigamox eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: '7 أيام' },
      { name: 'Systane Ultra eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: 'أسبوعين' },
    ] },
    { key: 'allergic', ar: 'حساسية العين', en: 'Allergic conjunctivitis', meds: [
      { name: 'Opatanol eye drops', dose: 'قطرة', frequency: 'مرتين يومياً', duration: 'أسبوعين' },
      { name: 'Systane Ultra eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: 'أسبوعين' },
    ] },
    { key: 'dry', ar: 'جفاف العين', en: 'Dry eye', meds: [
      { name: 'Hyalistil / Hylo-Comod eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: 'شهر' },
      { name: 'Lacrifresh eye gel', dose: 'جل', frequency: 'قبل النوم', duration: 'شهر' },
    ] },
    { key: 'glaucoma', ar: 'جلوكوما', en: 'Glaucoma', meds: [
      { name: 'Xalatan eye drops', dose: 'قطرة في العين المصابة', frequency: 'مرة يومياً مساءً', duration: 'شهر' },
    ] },
    { key: 'postop', ar: 'بعد عملية', en: 'Post-operative', meds: [
      { name: 'Tobradex eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: '10 أيام', notes: 'تنقيص تدريجي حسب الجراح' },
      { name: 'Systane Ultra eye drops', dose: 'قطرة', frequency: '4 مرات يومياً', duration: 'شهر' },
    ] },
  ],
};

// ── Internal medicine ───────────────────────────────────
const LAB_OPTIONS = sel(
  ['CBC', 'صورة دم CBC', 'CBC'], ['LFT', 'وظائف كبد', 'LFT'], ['KFT', 'وظائف كلى', 'KFT'], ['FBS', 'سكر صائم', 'FBS'],
  ['HbA1c', 'سكر تراكمي HbA1c', 'HbA1c'], ['Lipid profile', 'دهون', 'Lipid profile'], ['TSH', 'غدة درقية TSH', 'TSH'],
  ['Urine analysis', 'تحليل بول', 'Urine analysis'], ['Stool analysis', 'تحليل براز', 'Stool analysis'], ['CRP', 'CRP', 'CRP'],
  ['Ferritin', 'مخزون الحديد', 'Ferritin'], ['Vitamin D', 'فيتامين D', 'Vitamin D'], ['ECG', 'رسم قلب', 'ECG'],
  ['Abdominal US', 'موجات فوق صوتية على البطن', 'Abdominal US'], ['Chest X-ray', 'أشعة صدر', 'Chest X-ray'],
);

const internal = {
  key: 'internal',
  ar: 'الباطنة', en: 'Internal Medicine',
  panelAr: 'الباطنة', panelEn: 'Medical review',
  brandAr: 'شافي للباطنة', brandEn: 'Shafy Internal Medicine',
  clinicAr: 'عيادة الباطنة', clinicEn: 'Internal Medicine Clinic',
  color: '#4338ca',
  trackKeys: ['hba1c', 'fbs', 'ldl'],
  problemSystem: 'organ',
  labPanels: [
    { key: 'checkup', ar: 'كشف شامل', en: 'Check-up', items: ['CBC', 'FBS', 'HbA1c', 'Lipid profile', 'LFT', 'KFT', 'TSH', 'Vitamin D', 'Urine analysis', 'ECG'] },
    { key: 'diabetes', ar: 'متابعة سكر', en: 'Diabetes', items: ['FBS', 'HbA1c', 'KFT', 'Lipid profile', 'Urine analysis'] },
    { key: 'liver', ar: 'كبد', en: 'Liver', items: ['LFT', 'CBC', 'Abdominal US'] },
    { key: 'anemia', ar: 'أنيميا', en: 'Anemia', items: ['CBC', 'Ferritin', 'Stool analysis', 'KFT'] },
    { key: 'fever', ar: 'حرارة', en: 'Fever', items: ['CBC', 'CRP', 'Urine analysis', 'Chest X-ray'] },
  ],
  sections: [
    { key: 'problems', ar: 'قائمة المشاكل المزمنة', en: 'Problem list', fields: [
      multi('chronic', 'أمراض مزمنة', 'Chronic conditions', sel(
        ['HTN', 'ضغط', 'Hypertension'], ['DM', 'سكر', 'Diabetes'], ['IHD', 'قلب تاجي', 'IHD'], ['CKD', 'كلى', 'CKD'],
        ['Liver', 'كبد', 'Liver disease'], ['Thyroid', 'غدة درقية', 'Thyroid'], ['Asthma/COPD', 'ربو/COPD', 'Asthma/COPD'],
        ['Anemia', 'أنيميا', 'Anemia'], ['Gout', 'نقرس', 'Gout'], ['GERD', 'ارتجاع', 'GERD'])),
      text('otherProblems', 'مشاكل أخرى', 'Other problems', { placeholder: '' }),
    ] },
    { key: 'ros', ar: 'مراجعة الأجهزة', en: 'Review of systems', fields: [
      text('rosGeneral', 'عام', 'Constitutional', { placeholder: 'حرارة، فقدان وزن، تعرق ليلي' }),
      text('rosCvs', 'قلب وصدر', 'CVS / Resp', { placeholder: 'ألم صدر، ضيق نفس، كحة' }),
      text('rosGit', 'الجهاز الهضمي', 'GIT', { placeholder: 'حموضة، قيء، إسهال/إمساك، دم بالبراز' }),
      text('rosGu', 'بولي', 'GU', { placeholder: 'حرقان، تكرار، دم بالبول' }),
      text('rosNeuro', 'أعصاب', 'Neuro', { placeholder: 'صداع، دوخة، تنميل' }),
    ] },
    { key: 'exam', ar: 'الفحص', en: 'Examination', fields: [
      multi('general', 'عام', 'General', sel(
        ['pallor', 'شحوب', 'Pallor'], ['jaundice', 'صفراء', 'Jaundice'], ['cyanosis', 'زرقة', 'Cyanosis'],
        ['edema', 'ورم بالقدمين', 'Edema'], ['lymph', 'تضخم غدد', 'Lymphadenopathy'], ['clubbing', 'تعجر الأصابع', 'Clubbing'])),
      text('chest', 'الصدر', 'Chest', { placeholder: 'Clear bilateral air entry' }),
      text('heart', 'القلب', 'Heart', { placeholder: 'S1 S2 normal, no murmurs' }),
      text('abdomen', 'البطن', 'Abdomen', { placeholder: 'Soft, lax, no organomegaly' }),
      text('cns', 'الجهاز العصبي', 'CNS', { placeholder: 'Conscious, oriented, no focal deficit' }),
    ] },
    { key: 'metabolic', ar: 'مؤشرات التمثيل الغذائي', en: 'Metabolic', fields: [
      num('height', 'الطول', 'Height', 'cm'),
      num('fbs', 'سكر صائم', 'FBS', 'mg/dL'),
      num('hba1c', 'HbA1c', 'HbA1c', '%', { step: 0.1 }),
      num('ldl', 'LDL', 'LDL', 'mg/dL'),
    ] },
    { key: 'labs', ar: 'تحاليل وأشعة مطلوبة', en: 'Investigations to order', target: 'tests', fields: [
      multi('labs', 'اختر', 'Select', LAB_OPTIONS),
    ] },
  ],
  flags(v, ar, ctx = {}) {
    const out = [];
    const hba1c = n(v.hba1c); const fbs = n(v.fbs); const ldl = n(v.ldl);
    if (hba1c !== null) {
      if (hba1c >= 6.5) out.push({ level: 'warning', text: ar ? `HbA1c ${hba1c}% — في مدى السكري` : `HbA1c ${hba1c}% — diabetic range` });
      else if (hba1c >= 5.7) out.push({ level: 'info', text: ar ? `HbA1c ${hba1c}% — ما قبل السكري` : `HbA1c ${hba1c}% — prediabetes range` });
    }
    if (fbs !== null && fbs >= 126) out.push({ level: 'warning', text: ar ? `سكر صائم ${fbs} — مرتفع` : `FBS ${fbs} — elevated` });
    if (ldl !== null && ldl >= 160) out.push({ level: 'info', text: ar ? `LDL ${ldl} — مرتفع` : `LDL ${ldl} — high` });
    const height = n(v.height); const weight = n(ctx.weight);
    if (height && weight && height > 80) {
      const bmi = weight / ((height / 100) ** 2);
      const cls = bmi < 18.5 ? (ar ? 'نحافة' : 'underweight') : bmi < 25 ? (ar ? 'طبيعي' : 'normal') : bmi < 30 ? (ar ? 'زيادة وزن' : 'overweight') : (ar ? 'سمنة' : 'obese');
      out.push({ level: bmi >= 25 || bmi < 18.5 ? 'info' : 'success', text: `BMI ${bmi.toFixed(1)} — ${cls}` });
    }
    return out;
  },
  templates: [
    { key: 'chronic', ar: 'متابعة أمراض مزمنة', en: 'Chronic disease follow-up', followDays: 30,
      complaint: 'متابعة دورية للضغط / السكر. الالتزام بالأدوية: . أعراض جديدة: .',
      findings: 'الضغط ، النبض ، الوزن . الصدر سليم، القلب طبيعي، البطن لين. السكر: صائم / فاطر .',
      diagnosis: 'ضغط مرتفع / سكر نوع 2 — مسيطر عليه / غير مسيطر.',
      plan: 'الاستمرار على العلاج / تعديل: . حمية ورياضة. تحاليل: HbA1c، وظائف كلى، دهون. متابعة بعد شهر-3 أشهر.' },
    { key: 'dyspepsia', ar: 'حموضة / ارتجاع', en: 'Dyspepsia / GERD', followDays: 14,
      complaint: 'حموضة / حرقان بالمعدة / تجشؤ منذ ، يزيد بعد الأكل / بالليل.',
      findings: 'البطن لين، ألم بسيط في أعلى البطن، لا تضخم بالكبد/الطحال. علامات إنذار (فقدان وزن، قيء دموي، صعوبة بلع): لا.',
      diagnosis: 'عسر هضم / ارتجاع مريئي.',
      plan: 'مثبط بروتون لمدة 4-8 أسابيع، تجنب الوجبات الدسمة والأكل قبل النوم بساعتين. منظار / فحص هيليكوباكتر عند اللزوم.' },
    { key: 'fever', ar: 'حرارة وعدوى', en: 'Fever / infection', followDays: 3,
      complaint: 'ارتفاع درجة الحرارة منذ ، مع كحة / ألم حلق / ألم بطن / حرقان بول.',
      findings: 'الحرارة ، النبض ، الضغط . الحلق . الصدر . البطن . لا طفح جلدي، لا تيبس رقبة.',
      diagnosis: 'عدوى فيروسية بالجهاز التنفسي العلوي / التهاب بولي / عدوى أخرى.',
      plan: 'خافض للحرارة، سوائل وراحة. تحاليل: CBC، CRP، تحليل بول حسب الحالة. العودة عند استمرار الحرارة أكثر من 3 أيام.' },
    { key: 'anemia', ar: 'أنيميا / إرهاق', en: 'Anemia / fatigue', followDays: 14,
      complaint: 'إرهاق وشحوب / دوخة / خفقان منذ .',
      findings: 'شحوب بالملتحمة. النبض . القلب . البطن . لا تضخم غدد.',
      diagnosis: 'أنيميا — نقص حديد محتمل. يستبعد فقدان دم مزمن.',
      plan: 'CBC، ferritin، فيتامين B12، وظائف كلى وغدة. مكمل حديد مع متابعة الاستجابة. البحث عن مصدر النزف عند اللزوم.' },
    { key: 'checkup', ar: 'كشف شامل', en: 'Executive check-up', followDays: 7,
      complaint: 'فحص دوري شامل بدون شكوى.',
      findings: 'الضغط ، النبض ، الوزن ، الطول ، BMI . فحص الصدر والقلب والبطن والجهاز العصبي طبيعي.',
      diagnosis: 'لا توجد مشاكل نشطة / عوامل خطورة: .',
      plan: 'تحاليل: CBC، سكر صائم / HbA1c، دهون، وظائف كبد وكلى، TSH، فيتامين D. رسم قلب. المراجعة بالنتائج.' },
  ],
  rx: [
    { key: 'gerd', ar: 'ارتجاع / حموضة', en: 'GERD', meds: [
      { name: 'Nexium 40mg', dose: 'قرص', frequency: 'مرة يومياً قبل الفطار بنصف ساعة', duration: '4 أسابيع' },
      { name: 'Gaviscon', dose: '10 مل', frequency: 'بعد الأكل وقبل النوم عند اللزوم', duration: 'أسبوعين' },
    ] },
    { key: 'dm', ar: 'بداية سكر نوع 2', en: 'Type 2 diabetes start', meds: [
      { name: 'Glucophage 500mg', dose: 'قرص', frequency: 'مرتين يومياً بعد الأكل', duration: 'شهر', notes: 'تأكد من وظائف الكلى' },
    ] },
    { key: 'uri', ar: 'نزلة برد', en: 'Viral URI', meds: [
      { name: 'Panadol 500mg', dose: 'قرص', frequency: 'كل 6-8 ساعات عند اللزوم', duration: '3 أيام' },
      { name: 'Otrivin nasal spray', dose: 'بخة لكل فتحة', frequency: 'مرتين يومياً', duration: '3 أيام' },
    ] },
    { key: 'iron', ar: 'أنيميا نقص حديد', en: 'Iron deficiency', meds: [
      { name: 'Ferrofol', dose: 'كبسولة', frequency: 'مرة يومياً', duration: '3 أشهر' },
    ] },
    { key: 'htn', ar: 'ضغط مرتفع', en: 'Hypertension', meds: [
      { name: 'Amlor 5mg', dose: 'قرص', frequency: 'مرة يومياً', duration: 'شهر' },
    ] },
  ],
};

export const SPECIALTIES = { cardiology, ophthalmology, internal };

export function getSpecialty(key) {
  return SPECIALTIES[key] || null;
}

// ── Text helpers shared by the visit panel ──────────────
function optionLabel(field, value, ar) {
  const o = field.options?.find((x) => x.value === value);
  return o ? (ar ? o.ar : o.en) : value;
}

/** Formats one section's filled-in values as report lines (empty string when nothing was entered). */
export function describeSection(section, values, ar = true) {
  const parts = [];
  for (const field of section.fields) {
    const raw = values[field.key];
    if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && !raw.length)) continue;
    const label = ar ? field.ar : field.en;
    let shown;
    if (field.type === 'multi') shown = raw.map((x) => optionLabel(field, x, ar)).join(ar ? '، ' : ', ');
    else if (field.type === 'select') shown = optionLabel(field, raw, ar);
    else shown = field.unit ? `${raw} ${field.unit}` : String(raw);
    parts.push(`${label}: ${shown}`);
  }
  return parts.join(ar ? '، ' : ', ');
}

export function sectionHasValues(section, values) {
  return section.fields.some((f) => {
    const v = values[f.key];
    return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== '';
  });
}

// ── Visit history (trends) ──────────────────────────────
const ownsAppointment = (a, uid) => [a?.doctorId, a?.doctorUID, a?.doctorUid].includes(uid);

/** Appointments of this doctor that carry exam data for the specialty, newest first. */
export function specialtyVisits(appointments, specKey, doctorUid) {
  return (appointments || [])
    .filter((a) => a?.specialtyData?.key === specKey && a.specialtyData.values && ownsAppointment(a, doctorUid))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

/** Direction of change between the current and previous numeric value: 'up' | 'down' | 'same' | null. */
export function trendOf(current, previous) {
  const c = n(current); const p = n(previous);
  if (c === null || p === null) return null;
  return c > p ? 'up' : c < p ? 'down' : 'same';
}

// ── Prescription safety (deterministic rules, shown as warnings only) ──
const DRUG = {
  anticoag: /(xarelto|rivaroxaban|eliquis|apixaban|warfarin|marevan|pradaxa|dabigatran|clexane|enoxaparin)/i,
  antiplatelet: /(ascard|aspirin|aspocid|plavix|clopidogrel|brilinta|ticagrelor)/i,
  nsaid: /(brufen|ibuprofen|voltaren|diclofenac|cataflam|naproxen|ketolac|ketorolac|profen)/i,
  betaBlocker: /(concor|bisoprolol|atenolol|tenormin|propranolol|inderal|metoprolol|nebilet)/i,
  metformin: /(glucophage|metformin|cidophage)/i,
};

/** Returns [{level, text}] for risky combinations in a medication list. */
export function medAlerts(meds, { conditions = '', creatinine = null } = {}, ar = true) {
  const names = (meds || []).map((m) => String(m?.name || '')).filter(Boolean);
  const has = (re) => names.some((x) => re.test(x));
  const cond = String(conditions).toLowerCase();
  const out = [];
  if (has(DRUG.anticoag) && has(DRUG.antiplatelet)) {
    out.push({ level: 'warning', text: ar ? 'مضاد تخثر مع مضاد صفائح — خطر نزيف أعلى، تأكد من الضرورة' : 'Anticoagulant + antiplatelet — higher bleeding risk, confirm it is needed' });
  }
  if (has(DRUG.nsaid) && (has(DRUG.anticoag) || has(DRUG.antiplatelet))) {
    out.push({ level: 'warning', text: ar ? 'مسكن NSAID مع مميّعات — خطر نزيف بالمعدة' : 'NSAID with blood thinners — GI bleeding risk' });
  }
  if (has(DRUG.nsaid) && /(كلى|كلي|ckd|renal|قصور.*قلب|heart failure|chf)/.test(cond)) {
    out.push({ level: 'warning', text: ar ? 'NSAID مع مرض كلوي أو قصور قلب — يفضّل تجنبه' : 'NSAID with kidney disease / heart failure — better avoided' });
  }
  if (has(DRUG.betaBlocker) && /(ربو|asthma|copd|انسداد رئوي)/.test(cond)) {
    out.push({ level: 'warning', text: ar ? 'حاصر بيتا مع ربو/COPD — راجع نوعه وجرعته' : 'Beta-blocker with asthma/COPD — review agent and dose' });
  }
  if (has(DRUG.metformin) && ((creatinine !== null && Number(creatinine) >= 1.5) || /(كلى|كلي|ckd|renal)/.test(cond))) {
    out.push({ level: 'warning', text: ar ? 'ميتفورمين مع ضعف كلوي محتمل — افحص eGFR قبل الصرف' : 'Metformin with possible renal impairment — check eGFR first' });
  }
  return out;
}
