// Regions, problem types and helpers for the interactive 3D heart (cardiology workspace).
export const HEART_REGIONS = {
  lv: { ar: 'البطين الأيسر', en: 'Left ventricle', group: 'chamber' },
  rv: { ar: 'البطين الأيمن', en: 'Right ventricle', group: 'chamber' },
  la: { ar: 'الأذين الأيسر', en: 'Left atrium', group: 'chamber' },
  ra: { ar: 'الأذين الأيمن', en: 'Right atrium', group: 'chamber' },
  septum: { ar: 'الحاجز بين البطينين', en: 'Septum', group: 'septum' },
  aorta: { ar: 'الأبهر (الأورطي)', en: 'Aorta', group: 'vessel' },
  pa: { ar: 'الشريان الرئوي', en: 'Pulmonary artery', group: 'vessel' },
  mitral: { ar: 'الصمام الميترالي', en: 'Mitral valve', group: 'valve' },
  aortic: { ar: 'الصمام الأورطي', en: 'Aortic valve', group: 'valve' },
  tricuspid: { ar: 'الصمام ثلاثي الشرفات', en: 'Tricuspid valve', group: 'valve' },
  pulmonic: { ar: 'الصمام الرئوي', en: 'Pulmonic valve', group: 'valve' },
  lad: { ar: 'الشريان التاجي الأمامي LAD', en: 'LAD', group: 'coronary' },
  lcx: { ar: 'الشريان التاجي الدائري LCx', en: 'LCx', group: 'coronary' },
  rca: { ar: 'الشريان التاجي الأيمن RCA', en: 'RCA', group: 'coronary' },
};

export const PROBLEM_TYPES = {
  dysfunction: { ar: 'ضعف انقباض', en: 'Systolic dysfunction' },
  dilation: { ar: 'توسع', en: 'Dilation' },
  hypertrophy: { ar: 'تضخم', en: 'Hypertrophy' },
  infarct: { ar: 'جلطة / ندبة', en: 'Infarct / scar' },
  thrombus: { ar: 'خثرة', en: 'Thrombus' },
  stenosis: { ar: 'تضيّق', en: 'Stenosis' },
  regurg: { ar: 'ارتجاع', en: 'Regurgitation' },
  occlusion: { ar: 'انسداد', en: 'Occlusion' },
  stent: { ar: 'دعامة', en: 'Stent' },
  defect: { ar: 'فتحة / عيب', en: 'Defect' },
  dissection: { ar: 'انفصال جداري', en: 'Dissection' },
};

export const TYPES_BY_GROUP = {
  chamber: ['dysfunction', 'dilation', 'hypertrophy', 'infarct', 'thrombus'],
  septum: ['hypertrophy', 'defect', 'infarct'],
  vessel: ['dilation', 'stenosis', 'dissection'],
  valve: ['stenosis', 'regurg'],
  coronary: ['stenosis', 'occlusion', 'stent'],
};

export const SEVERITY = {
  mild: { ar: 'خفيف', en: 'Mild', color: '#f59e0b' },
  moderate: { ar: 'متوسط', en: 'Moderate', color: '#f97316' },
  severe: { ar: 'شديد', en: 'Severe', color: '#dc2626' },
};

export const problemLabel = (p, ar = true) => {
  const lang = ar ? 'ar' : 'en';
  const note = p.note ? ` (${p.note})` : '';
  return `${HEART_REGIONS[p.region]?.[lang] || p.region} — ${PROBLEM_TYPES[p.type]?.[lang] || p.type} ${SEVERITY[p.severity]?.[lang] || ''}${note}`.replace(/\s+/g, ' ');
};

/** Type + severity + note, without the region name (used inside the 3D tooltip). */
export const problemDetail = (p, ar = true) => {
  const lang = ar ? 'ar' : 'en';
  return [PROBLEM_TYPES[p.type]?.[lang] || p.type, p.resolved ? (ar ? '✓ عولجت' : '✓ treated') : SEVERITY[p.severity]?.[lang], p.note ? `(${p.note})` : ''].filter(Boolean).join(' ');
};

export function describeHeartProblems(problems, ar = true) {
  return (problems || []).map((p) => problemLabel(p, ar)).join(ar ? '؛ ' : '; ');
}

/** Problems the existing exam values already imply (offered as one-tap suggestions). */
export function suggestHeartProblems(values, current = []) {
  const has = (region, type) => current.some((p) => p.region === region && p.type === type);
  const out = [];
  const ef = Number(values?.ef);
  if (Number.isFinite(ef) && values.ef !== '' && ef < 50 && !has('lv', 'dysfunction')) {
    out.push({ region: 'lv', type: 'dysfunction', severity: ef < 30 ? 'severe' : ef < 40 ? 'moderate' : 'mild', note: `EF ${ef}%` });
  }
  return out;
}
