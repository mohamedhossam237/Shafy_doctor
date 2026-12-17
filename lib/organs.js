// Organs, problem types and helpers for the interactive 3D body (internal-medicine workspace).
export const ORGANS = {
  thyroid: { ar: 'الغدة الدرقية', en: 'Thyroid' },
  rlung: { ar: 'الرئة اليمنى', en: 'Right lung' },
  llung: { ar: 'الرئة اليسرى', en: 'Left lung' },
  heart: { ar: 'القلب', en: 'Heart' },
  liver: { ar: 'الكبد', en: 'Liver' },
  gallbladder: { ar: 'المرارة', en: 'Gallbladder' },
  stomach: { ar: 'المعدة', en: 'Stomach' },
  spleen: { ar: 'الطحال', en: 'Spleen' },
  pancreas: { ar: 'البنكرياس', en: 'Pancreas' },
  rkidney: { ar: 'الكلية اليمنى', en: 'Right kidney' },
  lkidney: { ar: 'الكلية اليسرى', en: 'Left kidney' },
  intestine: { ar: 'الأمعاء الدقيقة', en: 'Small intestine' },
  colon: { ar: 'القولون', en: 'Colon' },
  bladder: { ar: 'المثانة', en: 'Bladder' },
};

export const ORGAN_PROBLEMS = {
  inflammation: { ar: 'التهاب', en: 'Inflammation' },
  infection: { ar: 'عدوى', en: 'Infection' },
  mass: { ar: 'ورم / كتلة', en: 'Mass' },
  nodule: { ar: 'عقدة', en: 'Nodule' },
  enlargement: { ar: 'تضخم', en: 'Enlargement' },
  stone: { ar: 'حصوات', en: 'Stones' },
  fibrosis: { ar: 'تليف', en: 'Fibrosis' },
  steatosis: { ar: 'دهون', en: 'Steatosis' },
  ulcer: { ar: 'قرحة', en: 'Ulcer' },
  failure: { ar: 'قصور وظيفي', en: 'Failure' },
  effusion: { ar: 'انصباب / ماء', en: 'Effusion' },
  obstruction: { ar: 'انسداد', en: 'Obstruction' },
  bleeding: { ar: 'نزيف', en: 'Bleeding' },
};

export const PROBLEMS_BY_ORGAN = {
  thyroid: ['nodule', 'enlargement', 'inflammation'],
  rlung: ['infection', 'effusion', 'mass', 'fibrosis', 'obstruction'],
  llung: ['infection', 'effusion', 'mass', 'fibrosis', 'obstruction'],
  heart: ['failure', 'enlargement', 'effusion'],
  liver: ['enlargement', 'steatosis', 'fibrosis', 'inflammation', 'mass'],
  gallbladder: ['stone', 'inflammation'],
  stomach: ['ulcer', 'inflammation', 'mass', 'bleeding'],
  spleen: ['enlargement'],
  pancreas: ['inflammation', 'mass'],
  rkidney: ['stone', 'failure', 'infection', 'mass'],
  lkidney: ['stone', 'failure', 'infection', 'mass'],
  intestine: ['inflammation', 'obstruction', 'mass', 'bleeding'],
  colon: ['inflammation', 'obstruction', 'mass', 'bleeding'],
  bladder: ['stone', 'infection', 'mass'],
};

export const ORGAN_SEVERITY = {
  mild: { ar: 'خفيف', en: 'Mild', color: '#f59e0b' },
  moderate: { ar: 'متوسط', en: 'Moderate', color: '#f97316' },
  severe: { ar: 'شديد', en: 'Severe', color: '#dc2626' },
};

export const organDetail = (p, ar = true) => {
  const lang = ar ? 'ar' : 'en';
  return [ORGAN_PROBLEMS[p.type]?.[lang] || p.type, p.resolved ? (ar ? '✓ عولجت' : '✓ treated') : ORGAN_SEVERITY[p.severity]?.[lang], p.note ? `(${p.note})` : ''].filter(Boolean).join(' ');
};
export const organLabel = (p, ar = true) => `${ORGANS[p.organ]?.[ar ? 'ar' : 'en'] || p.organ} — ${organDetail(p, ar)}`;
export const describeOrganProblems = (list, ar = true) => (list || []).map((p) => organLabel(p, ar)).join(ar ? '؛ ' : '; ');

/** One-tap suggestions implied by what the doctor already typed/selected in the exam. */
export function suggestOrganProblems(values, current = []) {
  const has = (organ, type) => current.some((p) => p.organ === organ && p.type === type);
  const out = [];
  const add = (organ, type, severity, note) => { if (!has(organ, type) && !out.some((o) => o.organ === organ && o.type === type)) out.push({ organ, type, severity, note }); };
  const abdomen = String(values?.abdomen || '');
  if (/hepatomegaly|enlarged liver|تضخم.{0,6}كبد/i.test(abdomen)) add('liver', 'enlargement', 'mild', '');
  if (/splenomegaly|enlarged spleen|تضخم.{0,6}طحال/i.test(abdomen)) add('spleen', 'enlargement', 'mild', '');
  if (/goit|تضخم.{0,8}(غدة|درقية)/i.test(`${values?.otherProblems || ''} ${values?.chest || ''}`)) add('thyroid', 'enlargement', 'mild', '');
  const chronic = Array.isArray(values?.chronic) ? values.chronic : [];
  if (chronic.includes('CKD')) { add('rkidney', 'failure', 'moderate', 'CKD'); add('lkidney', 'failure', 'moderate', 'CKD'); }
  if (chronic.includes('Asthma/COPD')) { add('rlung', 'obstruction', 'mild', 'COPD/Asthma'); add('llung', 'obstruction', 'mild', 'COPD/Asthma'); }
  return out;
}
