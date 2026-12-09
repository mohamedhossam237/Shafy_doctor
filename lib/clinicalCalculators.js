// Evidence-based clinical calculators with patient auto-fill and specialty-aware ordering.
// Pure deterministic clinical math (zero AI hallucination risk, works 100% offline).

export function parseBP(bpStr) {
  const m = String(bpStr || '').match(/(\d{2,3})\s*[/\\-]\s*(\d{2,3})/);
  if (!m) return { sbp: null, dbp: null };
  const sbp = Number(m[1]);
  const dbp = Number(m[2]);
  if (sbp < 50 || sbp > 300 || dbp < 20 || dbp > 200) return { sbp: null, dbp: null };
  return { sbp, dbp };
}

export function parseNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const m = String(val).replace(/,/g, '.').match(/-?\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

const listToLower = (v) =>
  (Array.isArray(v) ? v.join(' ') : String(v || '')).toLowerCase();

export function derivePatientDefaults({ patient = {}, vitals = {}, latestCreatinine = null } = {}) {
  const age = parseNum(patient?.age);
  const gRaw = String(patient?.gender || patient?.sex || '').toLowerCase();
  const isFemale = gRaw === 'female' || gRaw === 'f' || gRaw.includes('أنث') || gRaw.includes('انث');
  const weight = parseNum(vitals?.weight || vitals?.vitalsWEIGHT || patient?.weight);
  const height = parseNum(vitals?.height || vitals?.vitalsHEIGHT || patient?.height);
  const bp = parseBP(vitals?.bp || vitals?.vitalsBP || patient?.bloodPressure);

  const condText = listToLower([patient?.conditions, patient?.chronicDiseases, patient?.diagnosis]);
  const medText = listToLower([patient?.medications, patient?.currentMedications]);

  const hasHTN =
    /ضغط|hypertens|htn/.test(condText) ||
    (bp.sbp !== null && bp.sbp >= 140) ||
    (bp.dbp !== null && bp.dbp >= 90);
  const hasDiabetes = !!patient?.isDiabetic || /سكر|diabet|dm/.test(condText);
  const hasCHF = /قصور.*قلب|فشل.*قلب|heart failure|chf|hfref|hfpef/.test(condText);
  const hasStroke = /جلط.*مخ|سكت.*دماغ|stroke|tia|cva/.test(condText);
  const hasVascular = /شرايين|ذبح|قسطر|دعام|mi\b|cad|pad|myocardial|ischemic/.test(condText);
  const hasRenal = /كلى|كلوي|renal|ckd|dialysis/.test(condText);
  const hasLiver = /كبد|تليف|liver|cirrhos|hepat/.test(condText);
  const hasBleedingDrugs = /aspirin|aspocid|jusprin|plavix|clopidogrel|brilique|cataflam|brufen|voltaren|nsaid/.test(medText);
  const uncontrolledHTN = bp.sbp !== null && bp.sbp > 160;

  return {
    age: age !== null ? String(age) : '',
    isFemale,
    weight: weight !== null ? String(weight) : '',
    height: height !== null ? String(height) : '',
    sbp: bp.sbp !== null ? String(bp.sbp) : '',
    dbp: bp.dbp !== null ? String(bp.dbp) : '',
    creatinine: latestCreatinine !== null && latestCreatinine !== undefined ? String(latestCreatinine) : '',
    hasHTN,
    uncontrolledHTN,
    hasDiabetes,
    hasCHF,
    hasStroke,
    hasVascular,
    hasRenal,
    hasLiver,
    hasBleedingDrugs,
    drinksAlcohol: !!patient?.drinksAlcohol,
  };
}

const CHA2DS2_STROKE_RISK = ['0.2%', '0.6%', '2.2%', '3.2%', '4.8%', '7.2%', '9.7%', '11.2%', '10.8%', '12.2%'];

export function calcCHA2DS2VASc({ age, isFemale, chf, htn, stroke, vascular, diabetes }) {
  const ageNum = parseNum(age) || 0;
  let score = 0;
  if (chf) score += 1;
  if (htn) score += 1;
  if (ageNum >= 75) score += 2;
  else if (ageNum >= 65) score += 1;
  if (diabetes) score += 1;
  if (stroke) score += 2;
  if (vascular) score += 1;
  if (isFemale) score += 1;

  const nonSexScore = score - (isFemale ? 1 : 0);
  let level = 'low';
  let levelAr = 'خطر منخفض';
  let color = '#16a34a';
  let recommendation = 'لا يُوصى عادةً بمضاد تجلط فموي — راجع عوامل الخطورة دورياً.';

  if (nonSexScore >= 2) {
    level = 'high';
    levelAr = 'خطر مرتفع — يُنصح بمضاد تجلط';
    color = '#dc2626';
    recommendation = 'يُوصى بمضاد تجلط فموي (DOAC مثل Apixaban / Rivaroxaban أو Warfarin) بعد تقييم HAS-BLED.';
  } else if (nonSexScore === 1) {
    level = 'moderate';
    levelAr = 'خطر متوسط — يُنظر في مضاد التجلط';
    color = '#d97706';
    recommendation = 'يُدرس بدء مضاد تجلط فموي (Class IIa) حسب تفضيل المريض وخطر النزيف.';
  }

  const annualRisk = CHA2DS2_STROKE_RISK[Math.min(score, 9)];
  return {
    id: 'cha2ds2vasc',
    name: 'CHA₂DS₂-VASc',
    scoreText: `${score} / 9`,
    value: score,
    subMetric: `خطر السكتة السنوي ≈ ${annualRisk}`,
    level,
    levelAr,
    color,
    recommendation,
    reportLine: `CHA2DS2-VASc: ${score}/9 (${levelAr}، خطر سنوي ~${annualRisk})`,
  };
}

export function calcHASBLED({ uncontrolledHTN, renal, liver, stroke, bleeding, labileINR, age, drugs, alcohol }) {
  const ageNum = parseNum(age) || 0;
  let score = 0;
  if (uncontrolledHTN) score += 1;
  if (renal) score += 1;
  if (liver) score += 1;
  if (stroke) score += 1;
  if (bleeding) score += 1;
  if (labileINR) score += 1;
  if (ageNum > 65) score += 1;
  if (drugs) score += 1;
  if (alcohol) score += 1;

  let level = 'low';
  let levelAr = 'خطر نزيف منخفض';
  let color = '#16a34a';
  let recommendation = 'خطر النزيف منخفض — يمكن الاستمرار في مضاد التجلط مع المتابعة الروتينية.';

  if (score >= 3) {
    level = 'high';
    levelAr = 'خطر نزيف مرتفع (≥ 3)';
    color = '#dc2626';
    recommendation = 'لا يمنع مضاد التجلط وحده، لكن يتطلب ضبط الضغط، إيقاف المسكنات غير الضرورية، ومتابعة أقرب.';
  } else if (score === 2) {
    level = 'moderate';
    levelAr = 'خطر نزيف متوسط';
    color = '#d97706';
    recommendation = 'راجع الأدوية المتداخلة واضبط الضغط ووظائف الكلى بانتظام.';
  }

  return {
    id: 'hasbled',
    name: 'HAS-BLED',
    scoreText: `${score} / 9`,
    value: score,
    subMetric: score >= 3 ? 'يتطلب تعديل عوامل النزيف ومتابعة دقيقة' : 'مستوى أمان مقبول لمضادات التجلط',
    level,
    levelAr,
    color,
    recommendation,
    reportLine: `HAS-BLED: ${score}/9 (${levelAr})`,
  };
}

export function calcEGFR({ creatinine, age, isFemale }) {
  const scr = parseNum(creatinine);
  const ageNum = parseNum(age);
  if (!scr || scr <= 0 || !ageNum || ageNum < 18) return null;

  const kappa = isFemale ? 0.7 : 0.9;
  const alpha = isFemale ? -0.241 : -0.302;
  const ratio = scr / kappa;
  const minPart = Math.pow(Math.min(ratio, 1), alpha);
  const maxPart = Math.pow(Math.max(ratio, 1), -1.2);
  const agePart = Math.pow(0.9938, ageNum);
  const sexFactor = isFemale ? 1.012 : 1;

  const egfr = Math.round(142 * minPart * maxPart * agePart * sexFactor);

  let stage = 'G1';
  let levelAr = 'وظائف كلى طبيعية (G1)';
  let color = '#16a34a';
  let recommendation = 'وظائف كلى طبيعية — لا حاجة لتعديل جرعات الأدوية الكلوية.';

  if (egfr < 15) {
    stage = 'G5';
    levelAr = 'فشل كلوي (Stage G5)';
    color = '#dc2626';
    recommendation = 'تجنب Metformin وNSAIDs والصبغات — تحويل فوري لاستشاري كلى وتعديل كل الجرعات.';
  } else if (egfr < 30) {
    stage = 'G4';
    levelAr = 'قصور كلوي شديد (Stage G4)';
    color = '#dc2626';
    recommendation = 'أوقف Metformin وتجنب NSAIDs — راجع جرعات المضادات الحيوية ومضادات التجلط (DOACs).';
  } else if (egfr < 45) {
    stage = 'G3b';
    levelAr = 'انخفاض متوسط-شديد (Stage G3b)';
    color = '#ea580c';
    recommendation = 'خفّض جرعات Metformin وSitagliptin وDOACs حسب البروتوكول وتجنب NSAIDs.';
  } else if (egfr < 60) {
    stage = 'G3a';
    levelAr = 'انخفاض خفيف-متوسط (Stage G3a)';
    color = '#d97706';
    recommendation = 'تابع الكرياتينين والبول الزلالي (ACR) وراجع الأدوية المؤثرة على الكلى.';
  } else if (egfr < 90) {
    stage = 'G2';
    levelAr = 'انخفاض طفيف (Stage G2)';
    color = '#0284c7';
    recommendation = 'طبيعي غالباً إلا مع وجود زلال بالبول أو أمراض كلى — استمر بالمتابعة.';
  }

  return {
    id: 'egfr',
    name: 'eGFR (CKD-EPI 2021)',
    scoreText: `${egfr} mL/min`,
    value: egfr,
    subMetric: `${stage} • Creatinine ${scr} mg/dL`,
    level: egfr < 45 ? 'high' : egfr < 60 ? 'moderate' : 'low',
    levelAr,
    color,
    recommendation,
    reportLine: `eGFR (CKD-EPI): ${egfr} mL/min/1.73m² (${stage} - Cr ${scr} mg/dL)`,
  };
}

export function calcBMI({ weight, height }) {
  const w = parseNum(weight);
  const h = parseNum(height);
  if (!w || w <= 0 || !h || h <= 0) return null;

  const hm = h > 3 ? h / 100 : h;
  const hCm = hm * 100;
  const bmi = Number((w / (hm * hm)).toFixed(1));
  const bsa = Number(Math.sqrt((hCm * w) / 3600).toFixed(2));
  const idealMin = Math.round(18.5 * hm * hm);
  const idealMax = Math.round(24.9 * hm * hm);

  let levelAr = 'وزن طبيعي';
  let color = '#16a34a';
  let recommendation = `الوزن المثالي المقترح: ${idealMin}–${idealMax} كجم.`;

  if (bmi < 18.5) {
    levelAr = 'نقص في الوزن';
    color = '#0284c7';
    recommendation = `تقييم التغذية والغدة الدرقية — الوزن المثالي: ${idealMin}–${idealMax} كجم.`;
  } else if (bmi < 25) {
    levelAr = 'وزن طبيعي';
    color = '#16a34a';
  } else if (bmi < 30) {
    levelAr = 'زيادة في الوزن';
    color = '#d97706';
    recommendation = `تعديل نمط الحياة والنشاط البدني — الوزن المثالي: ${idealMin}–${idealMax} كجم.`;
  } else if (bmi < 35) {
    levelAr = 'سمنة درجة أولى';
    color = '#ea580c';
    recommendation = `خطة إنقاص وزن + فحص السكر والدهون والضغط — الوزن المثالي: ${idealMin}–${idealMax} كجم.`;
  } else {
    levelAr = bmi >= 40 ? 'سمنة مفرطة (درجة ثالثة)' : 'سمنة درجة ثانية';
    color = '#dc2626';
    recommendation = 'تقييم شامل للمضاعفات الأيضية والقلبية وخيارات إنقاص الوزن الطبية.';
  }

  return {
    id: 'bmi',
    name: 'BMI & BSA',
    scoreText: `${bmi} kg/m²`,
    value: bmi,
    subMetric: `BSA: ${bsa} m² • مثالي: ${idealMin}–${idealMax} كجم`,
    level: bmi >= 30 ? 'high' : bmi >= 25 ? 'moderate' : 'low',
    levelAr,
    color,
    recommendation,
    reportLine: `BMI: ${bmi} kg/m² (${levelAr}) | BSA: ${bsa} m²`,
  };
}

export function calcMAP({ sbp, dbp }) {
  const s = parseNum(sbp);
  const d = parseNum(dbp);
  if (!s || !d || s <= d) return null;

  const map = Math.round((s + 2 * d) / 3);
  const pp = Math.round(s - d);

  let levelAr = 'ضغط شرياني متوسط طبيعي';
  let color = '#16a34a';
  let recommendation = 'التروية الدموية للأعضاء الحيوية ضمن النطاق الطبيعي (70–100 mmHg).';

  if (map < 65) {
    levelAr = 'هبوط حاد (MAP < 65)';
    color = '#dc2626';
    recommendation = 'خطر نقص تروية الأعضاء — تقييم عاجل للسوائل والسبب.';
  } else if (map > 110) {
    levelAr = 'ارتفاع ملحوظ (MAP > 110)';
    color = '#dc2626';
    recommendation = 'ضغط مرتفع — راجع خطة خافضات الضغط وأعراض الأعضاء المستهدفة.';
  } else if (map > 100) {
    levelAr = 'ارتفاع بسيط في MAP';
    color = '#d97706';
    recommendation = 'متابعة قراءات الضغط المنزلي وتعديل نمط الحياة.';
  }

  return {
    id: 'map',
    name: 'MAP & ضغط النبض',
    scoreText: `${map} mmHg`,
    value: map,
    subMetric: `Pulse Pressure: ${pp} mmHg (${s}/${d})`,
    level: map < 65 || map > 110 ? 'high' : map > 100 ? 'moderate' : 'low',
    levelAr,
    color,
    recommendation,
    reportLine: `MAP: ${map} mmHg (BP ${s}/${d}، PP ${pp} mmHg)`,
  };
}

export const CALCULATOR_META = [
  { id: 'cha2ds2vasc', shortLabel: 'CHA₂DS₂-VASc', group: 'cardio' },
  { id: 'hasbled', shortLabel: 'HAS-BLED', group: 'cardio' },
  { id: 'egfr', shortLabel: 'eGFR', group: 'renal' },
  { id: 'bmi', shortLabel: 'BMI / BSA', group: 'general' },
  { id: 'map', shortLabel: 'MAP', group: 'cardio' },
];

export function getOrderedCalculators(specialty = '') {
  const s = String(specialty || '').toLowerCase();
  const isCardio = /قلب|cardio|أوعية|اوعيه|باطن|internal/.test(s);
  const isRenal = /كلى|كلي|nephro|مسالك|urolog/.test(s);
  const isEndo = /غدد|سكر|تغذ|endo|diabet|nutri|اطفال|أطفال|pediat/.test(s);

  if (isRenal) {
    return ['egfr', 'map', 'bmi', 'cha2ds2vasc', 'hasbled'].map((id) =>
      CALCULATOR_META.find((c) => c.id === id)
    );
  }
  if (isEndo) {
    return ['bmi', 'egfr', 'map', 'cha2ds2vasc', 'hasbled'].map((id) =>
      CALCULATOR_META.find((c) => c.id === id)
    );
  }
  if (isCardio || !s) return CALCULATOR_META;
  return ['bmi', 'egfr', 'map', 'cha2ds2vasc', 'hasbled'].map((id) =>
    CALCULATOR_META.find((c) => c.id === id)
  );
}
