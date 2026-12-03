// Calls to the clinic's Cloud Functions (same endpoints the assistant and mobile apps use),
// plus the Shafy AI helpers the visit page needs.
import { jsonrepair } from 'jsonrepair';
import { auth } from '@/lib/firebase';

const FUNCTIONS_BASE = 'https://us-central1-shafy-b0d78.cloudfunctions.net';

/** POST to a Cloud Function as the signed-in user. Never throws: returns { success, message, ... }. */
export async function callClinicFunction(name, body) {
  const user = auth.currentUser;
  if (!user) return { success: false, message: 'not signed in' };
  try {
    const idToken = await user.getIdToken();
    const res = await fetch(`${FUNCTIONS_BASE}/${name}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) return { ...data, success: false, message: data?.message || `HTTP ${res.status}` };
    return data;
  } catch (e) {
    return { success: false, message: e?.message || 'network error' };
  }
}

/**
 * Doctor running late: push today's remaining appointments back by `minutes`
 * and WhatsApp the patients who haven't arrived their new time.
 * Resolves to { success, shifted, notified, failed[] }.
 */
export const delayToday = (minutes, notify = true) => callClinicFunction('delayDay', { minutes, notify });

/** POST /api/ask-shafy with the doctor's token. Returns { success, text, error }. */
export async function askShafy({ message, lang = 'ar', systemExtras = [], temperature, useServerContext = false, enableRag = false }) {
  try {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch('/api/ask-shafy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        message,
        lang,
        use_server_context: useServerContext,
        enable_rag: enableRag,
        system_extras: systemExtras,
        ...(typeof temperature === 'number' ? { temperature } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data?.text !== 'string') return { success: false, error: data?.error || `HTTP ${res.status}` };
    return { success: true, text: data.text.trim() };
  } catch (e) {
    return { success: false, error: e?.message || 'network error' };
  }
}

function extractJson(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(jsonrepair(s.slice(start, end + 1)));
  } catch {
    return null;
  }
}

/**
 * Voice dictation (Egyptian Arabic transcript) → structured visit report.
 * Returns { success, data: { complaint, findings, diagnosis, plan, medications[], tests[], followUpDays }, error }.
 */
export async function structureDictation({ transcript, patientName = '', patientContext = '', vitals = {} }) {
  const message = [
    'Speech-to-text transcript of a doctor dictating during a visit (Egyptian colloquial Arabic, may mix English):',
    transcript,
    '',
    `Patient: ${patientName || '-'}`,
    patientContext ? `Patient background: ${patientContext}` : '',
    `Vitals already recorded: BP ${vitals.bp || '-'}, HR ${vitals.hr || '-'}, Temp ${vitals.temp || '-'}, SpO2 ${vitals.spo2 || '-'}`,
  ].filter(Boolean).join('\n');

  const res = await askShafy({
    message,
    lang: 'ar',
    temperature: 0.1,
    systemExtras: [
      'You are a clinical scribe for a physician in Egypt. The input is an automatic transcript of the doctor speaking in Egyptian Arabic (عامية مصرية), e.g. "عنده سخونية من يومين وكحة"، "هنكتب له أوجمنتين ألف مرتين في اليوم لمدة أسبوع".',
      'Drug and test names are often spoken in English or transliterated into Arabic letters (e.g. "بانادول" = Panadol, "سي بي سي" = CBC). Restore them to their standard English spelling. If a drug name is unclear, keep it as heard and add "(تأكد من الاسم)" in notes.',
      'Use ONLY information present in the transcript. Never invent findings, doses, durations or tests.',
      'Write free-text fields in clear Modern Standard / medical Arabic, keeping drug and test names in English.',
      'JSON schema: {"complaint": string, "findings": string, "diagnosis": string, "plan": string, "medications": [{"name": string, "dose": string, "frequency": string, "duration": string, "notes": string}], "tests": [{"name": string, "notes": string}], "followUpDays": number|null (only if the doctor said when to come back)}',
      'Use empty strings, empty arrays or null when something is not mentioned.',
      'Output ONLY valid JSON. No markdown, no code fences, no commentary.',
    ],
  });
  if (!res.success) return res;
  const data = extractJson(res.text);
  return data ? { success: true, data } : { success: false, error: 'unexpected reply' };
}

/** Short pre-visit clinical summary from the patient file. */
export async function summarizePatient({ patient, reports = [], appointments = [], lang = 'ar' }) {
  const p = patient || {};
  const core = {
    name: p.name || null, age: p.age || null, gender: p.gender || null, bloodType: p.bloodType || null,
    allergies: p.allergies || null,
    conditions: p.conditions || p.chronicDiseases || null,
    medications: p.medications || p.currentMedications || null,
    vitals: { bp: p.bloodPressure || null, hr: p.heartRate || null, temp: p.temperature || null, spo2: p.oxygenSaturation || null, weight: p.weight || null },
    flags: { diabetic: !!p.isDiabetic, smoker: !!p.isSmoker, pregnant: !!p.isPregnant },
    recentReports: reports.slice(0, 8).map((r) => ({
      date: r?.dateStr || r?.date || null,
      diagnosis: r?.diagnosis || null,
      chiefComplaint: r?.chiefComplaint || null,
      medications: (r?.medicationsList || []).map((m) => m?.name || m).slice(0, 6),
    })),
    recentAppointments: appointments.slice(0, 8).map((a) => ({ date: a?.date || null, status: a?.status || null, type: a?.appointmentType || a?.type || null })),
  };
  return askShafy({
    message: JSON.stringify(core),
    lang,
    temperature: 0.1,
    systemExtras: [
      'Use ONLY the JSON object provided by the user. Do NOT use any other context.',
      'Write a concise 5–7 line clinical summary with bullets: history, key findings, current meds/conditions/allergies, last visit, and suggested next steps / red flags. Avoid generic disclaimers.',
      'No speculation beyond the provided data.',
    ],
  });
}
