// Calls to the clinic's Cloud Functions (same endpoints the assistant and mobile apps use),
// plus the Shafy AI helpers the visit page needs.
import { jsonrepair } from 'jsonrepair';
import { auth } from '@/lib/firebase';
import { EGYPTIAN_DRUGS } from '@/lib/egyptianDrugs';
import { dictationToReport } from '@/lib/visit/dictation';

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

/** Reads, saves or discards the unsaved work of a visit. Never throws: returns { success, revision, data, message }. */
export async function requestVisitDraft(body) {
  try {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch('/api/visit-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch (e) {
    return { success: false, message: e?.message || 'network error' };
  }
}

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

/** The doctor's dictation → report fields. See lib/visit/dictation.js for what `data` holds. */
export function structureDictation({ transcript }) {
  return dictationToReport({ transcript, drugs: EGYPTIAN_DRUGS }, async ({ message, instructions }) => {
    const res = await askShafy({ message, lang: 'ar', temperature: 0.1, systemExtras: instructions });
    if (!res.success) return res;
    const data = extractJson(res.text);
    return data ? { success: true, data } : { success: false, error: 'unexpected reply' };
  });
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
