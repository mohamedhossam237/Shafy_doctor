// Client-side Proactive AI helpers for the Shafy Doctor web app
// (Egyptian Drug Helper, Drug Safety Check, Lab OCR & Longitudinal Lab Trend).

import { auth } from '@/lib/firebase';

function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const obj = cleaned.match(/\{[\s\S]*\}/);
  if (obj) { try { return JSON.parse(obj[0]); } catch {} }
  const arr = cleaned.match(/\[[\s\S]*\]/);
  if (arr) { try { return JSON.parse(arr[0]); } catch {} }
  return null;
}

async function askShafyJsonWeb({ message, lang = 'ar', instructions = [], temperature = 0.1 }) {
  const user = auth.currentUser;
  if (!user) return { success: false, error: lang === 'ar' ? 'يرجى تسجيل الدخول أولاً.' : 'Please sign in first.' };

  let token;
  try {
    token = await user.getIdToken();
  } catch {
    return { success: false, error: lang === 'ar' ? 'انتهت الجلسة، أعد تسجيل الدخول.' : 'Session expired.' };
  }

  try {
    const r = await fetch('/api/ask-shafy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        message,
        lang,
        use_server_context: false,
        enable_rag: false,
        temperature,
        system_extras: [
          ...instructions,
          'Output ONLY valid JSON. No markdown, no code fences, no commentary.',
        ],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || typeof j.text !== 'string') {
      return { success: false, error: j?.error || (lang === 'ar' ? 'شافي AI غير متاح حالياً.' : 'Shafy AI unavailable.') };
    }
    const data = extractJson(j.text);
    if (!data) return { success: false, error: lang === 'ar' ? 'رد غير متوقع من شافي AI، حاول مرة أخرى.' : 'Unexpected AI response.' };
    return { success: true, data, text: j.text };
  } catch (e) {
    return { success: false, error: e?.message || (lang === 'ar' ? 'تعذر الاتصال بشافي AI.' : 'Connection failed.') };
  }
}

export async function checkMedicationSafetyWeb({
  drugName,
  patientAge = '',
  gender = '',
  conditions = '',
  allergies = '',
  currentMeds = '',
  pregnant = false,
  language = 'ar',
}) {
  const message = [
    `New medications: ${drugName}`,
    `Patient age: ${patientAge || 'unknown'}`,
    `Gender: ${gender || 'unknown'}${pregnant ? ' (pregnant)' : ''}`,
    `Known conditions: ${conditions || 'none recorded'}`,
    `Allergies: ${allergies || 'none recorded'}`,
    `Current medications: ${currentMeds || 'none recorded'}`,
  ].join('\n');

  return askShafyJsonWeb({
    message,
    lang: language,
    instructions: [
      'You are a clinical pharmacology assistant supporting a physician in Egypt.',
      'Check the new medications for drug-drug interactions (with each other and current meds), allergy cross-reactivity, contraindications with the listed conditions, age-related cautions and pregnancy risk.',
      'When suggesting safer alternatives, include well-known Egyptian market brand names when sure.',
      'Be specific and concise. Only flag clinically meaningful issues.',
      `Write warnings in ${language === 'ar' ? 'Arabic (keep drug names in English)' : 'English'}.`,
      'JSON schema: {"is_safe": boolean, "warnings": string[], "alternatives": string[], "summary": string}',
    ],
  });
}

export async function getEgyptianDrugAlternativesWeb({
  drugName,
  reason = 'shortage_or_interaction',
  patientContext = '',
  currentMeds = '',
  language = 'ar',
}) {
  const message = [
    `Drug requested: ${drugName}`,
    `Reason: ${reason}`,
    patientContext ? `Patient context: ${patientContext}` : '',
    currentMeds ? `Other prescribed / current meds: ${currentMeds}` : '',
  ].filter(Boolean).join('\n');

  return askShafyJsonWeb({
    message,
    lang: language,
    instructions: [
      'You are a clinical pharmacist in Egypt assisting a physician while writing a prescription.',
      'Identify the active ingredient (generic), standard adult doses/frequency, bioequivalent brands actually sold in the Egyptian pharmacy market (المثائل المصرية بنفس المادة الفعالة), and safer therapeutic alternatives if there is a shortage, allergy, or interaction with the listed patient conditions or current meds.',
      'Only mention Egyptian brands you are confident exist in Egypt. Never invent fake brand names.',
      `Write explanations and frequencies in ${language === 'ar' ? 'Arabic (keep drug/generic names in English)' : 'English'}.`,
      'JSON schema: {"generic": string, "commonDoses": string[], "suggestedFrequency": string, "bioequivalents": [{"brand": string, "note": string}], "therapeuticAlternatives": [{"brand": string, "generic": string, "dose": string, "reason": string}], "cautions": string[]}',
    ],
  });
}

export async function extractLabFromFileWeb({ file, patientId = 'temp' }) {
  const user = auth.currentUser;
  if (!user) return { success: false, error: 'يرجى تسجيل الدخول أولاً.' };
  if (!file) return { success: false, error: 'لم يتم اختيار ملف.' };

  let token;
  try {
    token = await user.getIdToken();
  } catch {
    return { success: false, error: 'انتهت الجلسة، أعد تسجيل الدخول.' };
  }

  const fd = new FormData();
  fd.append('patientId', String(patientId || 'temp'));
  fd.append('file', file);

  try {
    const r = await fetch('/api/intake-medical-file', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j?.ok === false) {
      return { success: false, error: j?.error || 'تعذر قراءة صورة التحليل.' };
    }
    const extracted = j?.extracted || {};
    const labResults = Array.isArray(extracted.labResults) ? extracted.labResults : [];
    let text = '';
    if (labResults.length > 0) {
      text = labResults
        .map((x) => `${x.test || ''}: ${x.value || ''}${x.unit ? ` ${x.unit}` : ''}${x.flag ? ` [${x.flag}]` : ''}`.trim())
        .filter(Boolean)
        .join('\n');
    } else if (extracted.clinicalSummary || extracted.findings || extracted.notes) {
      text = String(extracted.clinicalSummary || extracted.findings || extracted.notes).trim();
    }
    if (!text) {
      return { success: false, error: 'لم يتم استخراج أرقام واضحة من الصورة. جرّب صورة أوضح أو اكتب القيم يدوياً.' };
    }
    return { success: true, text, labResults };
  } catch (e) {
    return { success: false, error: e?.message || 'تعذر رفع الصورة.' };
  }
}

export async function analyzeLabTrendWeb({
  currentLabText,
  currentDate = '',
  historicalLabs = [],
  patientContext = '',
  language = 'ar',
}) {
  const historyBlock = (Array.isArray(historicalLabs) ? historicalLabs : [])
    .slice(0, 8)
    .map((h) => {
      const testsStr = Array.isArray(h.tests) && h.tests.length
        ? h.tests.map((t) => `${t.test}: ${t.value}${t.unit ? ` ${t.unit}` : ''}${t.flag ? ` [${t.flag}]` : ''}`).join(' | ')
        : h.rawText || '';
      return `[${h.date || 'تاريخ سابق'}] ${testsStr}`;
    })
    .filter(Boolean)
    .join('\n');

  const message = [
    `Patient: ${patientContext || '-'}`,
    `Current lab date: ${currentDate || 'Today'}`,
    `CURRENT LAB RESULTS:\n${currentLabText}`,
    '',
    historyBlock
      ? `PREVIOUS HISTORICAL LABS (newest first):\n${historyBlock}`
      : 'PREVIOUS HISTORICAL LABS: None recorded yet for this patient.',
  ].join('\n');

  return askShafyJsonWeb({
    message,
    lang: language,
    instructions: [
      'You are a clinical pathologist and internist assisting a physician in Egypt.',
      'Parse every lab test and numeric/qualitative value in CURRENT LAB RESULTS, and compare matching tests against PREVIOUS HISTORICAL LABS (match synonyms like Cr/Creatinine, FBS/Fasting glucose, Hgb/Hb, A1c/HbA1c, K/Potassium, etc.).',
      '1) headline: Write ONE crisp, natural Arabic clinical sentence summarizing the biggest changes (e.g. "HbA1c تحسّن من 9.1% لـ 7.4%، لكن الكرياتينين ارتفع من 1.1 لـ 1.5"). If no historical match exists, write ONE crisp Arabic sentence summarizing the key abnormal findings in the current lab.',
      '2) comparisons: For each notable test in the current lab, include previousValue & previousDate if present in history (else empty strings), currentValue, unit, direction ("improved" | "worsened" | "stable" | "new"), and a short Arabic clinical note.',
      '3) parsedCurrent: Clean array of ALL tests parsed from CURRENT LAB RESULTS with {test, value, unit, flag} ("high"|"low"|"normal"|"abnormal"|"") so they can be saved for future visits.',
      '4) recommendations: 2–4 concise Arabic clinical next steps for the physician.',
      'NEVER invent values or dates not present in the input.',
      'JSON schema: {"headline": string, "comparisons": [{"test": string, "previousValue": string, "previousDate": string, "currentValue": string, "unit": string, "direction": "improved"|"worsened"|"stable"|"new", "note": string}], "parsedCurrent": [{"test": string, "value": string, "unit": string, "flag": string}], "recommendations": string[]}',
    ],
  });
}
