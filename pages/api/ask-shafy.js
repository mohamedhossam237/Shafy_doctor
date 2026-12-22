// /pages/api/ask-shafy.js
// Ask Shafy: chat grounded in the doctor's own records + trusted medical sources, plus translation, STT and TTS (Fanar).
// - Verifies Firebase ID tokens via JOSE against Google SecureToken JWKS
// - Reads the doctor's profile, patients, reports and appointments from Firestore REST with the doctor's ID token
// - Looks up any patient named in the question and sends their full history to the model
// - enable_rag: fetches MedlinePlus, Europe PMC reviews/guidelines and FDA drug labels and cites them as [n]
// - history: recent turns, so follow-up questions work
// - use_server_context=false: utility mode for other pages (only the caller's data, no clinic records)

// Node runtime: answers over the clinic data plus source lookups can take ~30s.
export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: '8mb' } } };

import { fanarChat, replyText, GROUNDED_FANAR_MODEL, TOOLS_FANAR_MODEL } from '@/lib/askShafy/aiChat';
import { addDays, buildDoctorContext, decodeFirestoreFields, matchPatients, whenOf } from '@/lib/askShafy/doctorContext';
import { planMedicalSearch, trustedSourcesFor } from '@/lib/askShafy/medicalKnowledge';
import { analyzeFinancialData, formatFinancialSummary } from '@/lib/agents/financialAgent';
import { runAgent, wantsAction } from '@/lib/agent/run';
import { FS_BASE, andFilter, dedupe, fieldFilter, getDocument, queryDocs, verifyFirebaseIdToken } from '@/lib/askShafy/firebaseServer';

// ====== Fanar setup ======
const FANAR_BASE = 'https://api.fanar.qa/v1';
const FANAR_ORG = (process.env.FANAR_ORG || '').trim();

function getFanarKey() {
  const key = (process.env.FANAR_API_KEY || '').trim();
  if (!key) throw new Error('Missing FANAR_API_KEY in environment');
  return key;
}
function commonAuthHeaders(extra = {}) {
  const h = { Authorization: `Bearer ${getFanarKey()}`, ...extra };
  if (FANAR_ORG) h['X-Organization'] = FANAR_ORG;
  return h;
}

// ====== TTS (Text-to-Speech) ======
/**
 * Generate speech from text using FANAR TTS API
 * @param {string} text - Text to convert to speech
 * @param {string} lang - Language ('ar' or 'en') to determine voice
 * @param {string} model - TTS model ('Fanar-Aura-TTS-2' or 'Fanar-Sadiq-TTS-1')
 * @returns {Promise<{ok: boolean, status: number, audioBlob?: Blob, error?: string}>}
 */
async function fanarTTS(text, lang = 'ar', model = 'Fanar-Aura-TTS-2') {
  if (!text || !text.trim()) {
    return { ok: false, status: 400, error: 'Text is required' };
  }

  // Select voice based on language
  // Arabic voices: Hamad (male, Gulf), Jasim (male), Huda (female), Noor (female)
  // English voices: Harry (male, British), Jake (male, American), Amelia (female, British), Emily (female, American)
  const voices = {
    ar: 'Hamad', // Default Arabic voice (male, Gulf accent)
    en: 'Harry', // Default English voice (male, British accent)
  };
  const voice = voices[lang] || voices.ar;

  try {
    const body = {
      model: model,
      input: text.trim(),
      voice: voice,
    };

    const r = await fetch(`${FANAR_BASE}/audio/speech`, {
      method: 'POST',
      headers: { ...commonAuthHeaders({ 'Content-Type': 'application/json' }) },
      body: JSON.stringify(body),
    });

    if (!r.ok) {
      const errorData = await r.json().catch(() => ({}));
      return {
        ok: false,
        status: r.status,
        error: errorData?.error?.message || errorData?.message || 'TTS request failed',
      };
    }

    // TTS returns audio blob (usually MP3)
    const audioBlob = await r.blob();
    return { ok: true, status: r.status, audioBlob };
  } catch (e) {
    return { ok: false, status: 500, error: e.message || 'TTS error' };
  }
}

// ====== STT (Speech-to-Text) ======
/**
 * Transcribe audio to text using FANAR STT API
 * @param {Blob|ArrayBuffer|Uint8Array} audioBlob - Audio file to transcribe
 * @param {string} model - STT model ('Fanar-Aura-STT-1' for short or 'Fanar-Aura-STT-LF-1' for long-form)
 * @param {string} format - Response format ('text', 'srt', or 'json')
 * @returns {Promise<{ok: boolean, status: number, text?: string, data?: any, error?: string}>}
 */
async function fanarSTT(audioBlob, model = 'Fanar-Aura-STT-1', format = 'text') {
  if (!audioBlob) {
    return { ok: false, status: 400, error: 'Audio file is required' };
  }

  try {
    // Create FormData for multipart/form-data
    const formData = new FormData();
    
    // Ensure we have a Blob
    let blobToSend;
    if (audioBlob instanceof Blob) {
      blobToSend = audioBlob;
    } else if (audioBlob instanceof ArrayBuffer || audioBlob instanceof Uint8Array) {
      // Convert ArrayBuffer/Uint8Array to Blob
      const buffer = audioBlob instanceof Uint8Array ? audioBlob.buffer : audioBlob;
      blobToSend = new Blob([buffer], { type: 'audio/wav' });
    } else {
      return { ok: false, status: 400, error: 'Invalid audio format' };
    }
    
    // Create a File from the Blob (FANAR API expects a file)
    const audioFile = new File([blobToSend], 'audio.wav', { type: blobToSend.type || 'audio/wav' });
    
    formData.append('file', audioFile);
    formData.append('model', model);
    if (format) formData.append('format', format);

    // Get headers without Content-Type (FormData will set it with boundary)
    const headers = { ...commonAuthHeaders() };
    delete headers['Content-Type'];

    const r = await fetch(`${FANAR_BASE}/audio/transcriptions`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (!r.ok) {
      const errorData = await r.json().catch(() => ({}));
      return {
        ok: false,
        status: r.status,
        error: errorData?.error?.message || errorData?.message || 'STT request failed',
      };
    }

    const contentType = r.headers.get('content-type') || '';
    
    if (format === 'json' || contentType.includes('application/json')) {
      const data = await r.json();
      return { ok: true, status: r.status, data, text: data?.text || data?.transcription || '' };
    } else {
      const text = await r.text();
      return { ok: true, status: r.status, text: text.trim() };
    }
  } catch (e) {
    return { ok: false, status: 500, error: e.message || 'STT error' };
  }
}

// ====== Helpers ======
function trimTo(str, max = 8000) {
  if (!str) return '';
  return str.length <= max ? str : str.slice(0, max) + '\n...[truncated]...';
}
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}
function extractJson(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch {} }
  return null;
}

// ====== Doctor data (read with the doctor's own ID token, so Firestore rules apply) ======
/**
 * Loads the doctor's profile, patients, reports and appointments and builds the context text.
 * Returns null when none of the clinic records could be read.
 */
async function loadDoctorContext({ uid, idToken, message }) {
  const doctorReq = fetch(`${FS_BASE}/documents/doctors/${uid}`, { headers: { Authorization: `Bearer ${idToken}` } })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // Firestore leaves out documents that lack the orderBy field, so every ordered query is paired with
  // an unordered one. Bookings made as date 'YYYY-MM-DD' + time (no appointmentDate) are also fetched
  // directly for the days around today (Egypt time).
  const today = whenOf(new Date()).key;
  const windowDays = Array.from({ length: 30 }, (_, i) => addDays(today, i - 15));
  const inDays = { fieldFilter: { field: { fieldPath: 'date' }, op: 'IN', value: { arrayValue: { values: windowDays.map((d) => ({ stringValue: d })) } } } };
  const reportQueries = [['doctorUID', 'date'], ['createdBy', 'createdAt']].flatMap(([field, orderField]) => [
    queryDocs(idToken, { collectionId: 'reports', where: fieldFilter(field, 'EQUAL', uid), orderField, limit: 300 }),
    queryDocs(idToken, { collectionId: 'reports', where: fieldFilter(field, 'EQUAL', uid), limit: 500 }),
  ]);
  const apptQueries = ['doctorUID', 'doctorId'].flatMap((field) => [
    queryDocs(idToken, { collectionId: 'appointments', where: andFilter(fieldFilter(field, 'EQUAL', uid), inDays), limit: 500 }),
    queryDocs(idToken, { collectionId: 'appointments', where: fieldFilter(field, 'EQUAL', uid), orderField: 'appointmentDate', limit: 500 }),
    queryDocs(idToken, { collectionId: 'appointments', where: fieldFilter(field, 'EQUAL', uid), limit: 1000 }),
  ]);
  const [doctorDoc, p1, p2, ...rest] = await Promise.all([
    doctorReq,
    queryDocs(idToken, { collectionId: 'patients', where: fieldFilter('registeredBy', 'EQUAL', uid), limit: 1000 }),
    queryDocs(idToken, { collectionId: 'patients', where: fieldFilter('associatedDoctors', 'ARRAY_CONTAINS', uid), limit: 1000 }),
    ...reportQueries,
    ...apptQueries,
  ]);
  const reportRows = rest.slice(0, reportQueries.length);
  const apptRows = rest.slice(reportQueries.length);
  if ([p1, p2, ...rest].every((x) => x === null)) return null;

  const doctor = doctorDoc?.fields ? decodeFirestoreFields(doctorDoc.fields) : {};
  const patients = dedupe([...(p1 || []), ...(p2 || [])]);
  let reports = dedupe(reportRows.flatMap((x) => x || []));
  const appointments = dedupe(apptRows.flatMap((x) => x || []));

  // A named patient may be older than the latest reports: fetch their own reports too.
  const ids = matchPatients(message, { patients, reports, appointments }).map((m) => m.id).filter(Boolean);
  if (ids.length) {
    const extra = await Promise.all(ids.flatMap((id) => [
      queryDocs(idToken, { collectionId: 'reports', where: andFilter(fieldFilter('doctorUID', 'EQUAL', uid), fieldFilter('patientID', 'EQUAL', id)), limit: 20 }),
      queryDocs(idToken, { collectionId: 'reports', where: andFilter(fieldFilter('createdBy', 'EQUAL', uid), fieldFilter('patientID', 'EQUAL', id)), limit: 20 }),
    ]));
    reports = dedupe([...reports, ...extra.flat().filter(Boolean)]);
  }

  let financialSummary = '';
  try {
    const clinics = Array.isArray(doctor.clinics) ? doctor.clinics.filter((c) => c && c.active !== false) : [];
    const prices = {
      checkupPrice: Number(doctor.checkupPrice || 0),
      followUpPrice: Number(doctor.followUpPrice || 0),
      extraServices: (Array.isArray(doctor.extraServices) ? doctor.extraServices : []).filter((s) => s && s.active !== false)
        .map((s) => ({ name: s.name_en || s.name_ar || s.name || '', price: Number(s.price || 0) })),
    };
    if (appointments.length) {
      const analysis = analyzeFinancialData(clinics, appointments, reports, 'en', prices);
      financialSummary = formatFinancialSummary(analysis, 'en', prices);
    }
  } catch (e) {
    console.warn('[ask-shafy] financial summary failed:', e?.message);
  }

  return buildDoctorContext({ doctor, patients, reports, appointments, message, financialSummary });
}

/** The doctor's own records for the agent, each loaded once per request and only when a tool needs it. */
function agentData({ uid, idToken }) {
  const once = (load) => { let p; return () => (p ||= load()); };
  const both = async (queries) => {
    const rows = await Promise.all(queries);
    if (rows.every((r) => r === null)) throw Object.assign(new Error('Clinic records could not be read'), { status: 503 });
    return dedupe(rows.flatMap((r) => r || []));
  };
  const today = whenOf(new Date()).key;
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 1));
  const inDays = { fieldFilter: { field: { fieldPath: 'date' }, op: 'IN', value: { arrayValue: { values: days.map((d) => ({ stringValue: d })) } } } };
  return {
    doctor: once(async () => (await getDocument(idToken, `doctors/${uid}`)) || {}),
    patients: once(async () => (await both([
      queryDocs(idToken, { collectionId: 'patients', where: fieldFilter('registeredBy', 'EQUAL', uid), limit: 2000 }),
      queryDocs(idToken, { collectionId: 'patients', where: fieldFilter('associatedDoctors', 'ARRAY_CONTAINS', uid), limit: 2000 }),
    ])).filter((p) => !p.mergedInto && !p.isMedicalRep)),
    // The next days are read directly, so a doctor with a long history never misses a booked slot.
    appointments: once(async () => {
      const near = await Promise.all(['doctorUID', 'doctorId'].map((f) => queryDocs(idToken, { collectionId: 'appointments', where: andFilter(fieldFilter(f, 'EQUAL', uid), inDays), limit: 1000 })));
      const all = await both(['doctorUID', 'doctorId'].map((f) => queryDocs(idToken, { collectionId: 'appointments', where: fieldFilter(f, 'EQUAL', uid), limit: 2000 })));
      return dedupe([...near.flatMap((x) => x || []), ...all]);
    }),
    reportsOf: async (patientId) => {
      const rows = await Promise.all(['doctorUID', 'createdBy'].map((f) => queryDocs(idToken, { collectionId: 'reports', where: andFilter(fieldFilter(f, 'EQUAL', uid), fieldFilter('patientID', 'EQUAL', patientId)), limit: 20 })));
      return dedupe(rows.flatMap((x) => x || [])).sort((a, b) => String(whenOf(b.date || b.createdAt)?.sort || '').localeCompare(String(whenOf(a.date || a.createdAt)?.sort || '')));
    },
  };
}

async function callAgentModel(messages, tools) {
  const resp = await fanarChat(messages, { model: TOOLS_FANAR_MODEL, tools, max_tokens: 900, temperature: 0, timeoutMs: 20000 });
  if (!resp.ok) throw Object.assign(new Error('Agent model unavailable'), { status: resp.status });
  return resp.data?.choices?.[0]?.message || {};
}

const ASSISTANT_SYSTEM = `
You are "Shafy AI" (شافي AI), the clinical assistant and smart secretary of a physician in Egypt. You only talk to the doctor, never to patients.

1. Language: reply in the language of the doctor's latest message (Egyptian/Modern Standard Arabic or English). Keep drug names, lab test names and units in English when that is clearer.

2. Clinic data rules (the DOCTOR DATA CONTEXT below comes from this doctor's own records):
   - Answer questions about the doctor's patients, appointments, reports, prescriptions, statistics, prices, income and profile ONLY from the DOCTOR DATA CONTEXT. Never invent names, numbers, dates, results or amounts.
   - If the context does not contain what is asked (an older record, a patient not found, a missing field), say so plainly and suggest where to look in the app (Patients, Appointments, Reports, Finance pages).
   - You have NO knowledge about any real person. Everything you say about a named person must come from the context; otherwise say they were not found in the records.
   - When summarising a patient, put allergies, abnormal results and risk flags first. Point out possible drug interactions or contraindications with the patient's conditions, allergies and current medications.

3. Medical knowledge rules:
   - When TRUSTED MEDICAL SOURCES are given, base the medical part of the answer on them and put the source number like [1] right after each fact taken from them. Ignore sources that do not address the question. Translate their content into the doctor's language.
   - If the sources do not cover the question, you may answer from established medical knowledge (major guidelines such as WHO, NICE, ADA, ESC, AHA, IDSA) but say clearly that this part is general knowledge, not from the attached sources. Never invent a citation, study, statistic or URL.
   - Give doses only as standard adult/pediatric ranges with the source, and remind the doctor to adjust for renal/hepatic function, age, pregnancy and interactions. Mention Egyptian brand names only when you are sure.
   - You support, not replace, clinical judgement. Flag red-flag symptoms and emergencies first.

4. Style:
   - Start with the direct answer, then the details. Be concise (usually under 250 words) unless the doctor asks for detail.
   - Use Markdown: short headings, bullet lists and **bold** for key values. No tables.
   - When asked to write a message (WhatsApp/SMS) for a patient, write it ready to copy, in simple Egyptian Arabic unless asked otherwise, without extra commentary.
   - If asked who you are: "I'm Shafy AI, the clinic's medical assistant and smart secretary." Never mention the underlying model or provider.
`.trim();

const UTILITY_SYSTEM = 'You are Shafy AI, a careful medical assistant for physicians in Egypt. Follow the instructions in the request exactly. Do not invent facts. If asked for JSON, output only valid JSON with no commentary or code fences.';

// Placed next to the question: the model follows it more reliably than the same rule in the system prompt.
const SOURCES_HINT = 'Base the medical facts on the TRUSTED MEDICAL SOURCES and cite them as [1], [2]… right after each fact. Say which part, if any, is general knowledge.';

// ====== Handler ======
async function handleRequest(req) {
  try {
    if (req.method === 'GET') {
      return json({ ok: true, route: '/api/ask-shafy', runtime: 'nodejs' });
    }
    if (req.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405);
    }

    // Auth: expect Firebase ID token in Authorization: Bearer <ID_TOKEN>
    const authz = req.headers.get('authorization') || '';
    const m = authz.match(/^Bearer\s+(.+)$/i);
    if (!m) return json({ error: 'Missing Authorization Bearer token' }, 401);
    const idToken = m[1];

    // Verify token
    let user;
    try {
      user = await verifyFirebaseIdToken(idToken);
    } catch (e) {
      if (e?.status === 500) throw e;
      return json({ error: 'Invalid or expired sign-in' }, 401);
    }

    // Parse body
    const body = await req.json();
    const {
      mode, // "translate_ar_to_en" | "stt" | undefined
      message,
      ocrTexts = [],
      doctorContext = '',
      localDocuments = [],          // [{ ref: 'D1', file, text }] passages the browser found in the doctor's own Word files
      lang = 'ar',
      history = [],

      // translation mode extras
      items,
      response_format,
      temperature,

      // RAG controls
      enable_rag = true,            // turn on/off citation fetch
      rag_query,                    // optional override for search query
      rag_limit = 6,                // how many citations to include
      rag_timeout_ms = 4000,        // timeout for search

      system_extras = [],
      instructions = [],

      // NEW: if false, we won't include any server/doctor-wide context
      use_server_context = true,

      // Set by the Ask Shafy chat: it can show confirmation cards, so action requests may be proposed.
      enable_actions = false,
      selected_patient_id = null,
      action_set = 1, // which actions the client can show
      context_patient_id = null, // the patient whose file the chat was opened from

      // TTS/STT controls
      audioBase64,                  // base64 encoded audio for STT
      audioMimeType = 'audio/wav',  // mime type for audio
      enable_tts = false,           // generate TTS audio for response
      stt_model = 'Fanar-Aura-STT-1', // STT model
      tts_model = 'Fanar-Aura-TTS-2', // TTS model
    } = body || {};

    // ===== STT (Speech-to-Text) branch =====
    if (mode === 'stt' || audioBase64) {
      if (!audioBase64) {
        return json({ error: 'audioBase64 is required for STT mode' }, 400);
      }

      try {
        // Decode base64 audio to ArrayBuffer
        const audioBuffer = Uint8Array.from(atob(audioBase64), c => c.charCodeAt(0)).buffer;
        const audioBlob = new Blob([audioBuffer], { type: audioMimeType });

        // Transcribe audio
        const sttResult = await fanarSTT(audioBlob, stt_model, 'text');

        if (!sttResult.ok) {
          return json({
            error: sttResult.error || 'STT request failed',
          }, sttResult.status || 502);
        }

        return json({
          ok: true,
          text: sttResult.text || '',
          stt_status: 'success',
        });
      } catch (e) {
        return json({ error: e.message || 'STT processing error' }, 500);
      }
    }

    // ===== Translation branch =====
    if (mode === 'translate_ar_to_en') {
      const bio_ar = String(items?.bio_ar || '');
      const qualifications_ar = String(items?.qualifications_ar || '');
      const university_ar = String(items?.university_ar || '');
      const specialty_ar = String(items?.specialty_ar || '');
      const subs_ar = Array.isArray(items?.subspecialties_ar)
        ? items.subspecialties_ar.filter(Boolean).map(String)
        : [];

      const sys = [
        'You are a professional bilingual (Arabic→English) medical translator.',
        'Translate the following Arabic profile fields into concise, professional English suitable for a physician profile in Egypt.',
        'Output ONLY valid JSON with this exact schema and keys:',
        '{"bio_en": string, "qualifications_en": string, "university_en": string, "specialty_en": string, "subspecialties_en": string[]}',
        'Preserve the original order of subspecialties. Avoid transliteration unless medically standard (e.g., "GERD", "ECG"). Do not add commentary or code fences.',
        ...system_extras,
        ...(Array.isArray(instructions) ? instructions : []),
      ].join('\n');

      const usr = [
        'FIELDS (Arabic):',
        `bio_ar: ${bio_ar || '-'}`,
        `qualifications_ar: ${qualifications_ar || '-'}`,
        `university_ar: ${university_ar || '-'}`,
        `specialty_ar: ${specialty_ar || '-'}`,
        'subspecialties_ar:',
        ...(subs_ar.length ? subs_ar.map((s, i) => `- ${i + 1}. ${s}`) : ['- (none)']),
      ].join('\n');

      const resp = await fanarChat(
        [
          { role: 'system', content: sys },
          { role: 'user', content: usr },
        ],
        { max_tokens: 500, temperature: typeof temperature === 'number' ? temperature : 0.1, response_format }
      );

      if (!resp.ok) {
        return json({
          error: resp.data?.error?.message || resp.data?.message || 'Fanar request failed',
          upstream: resp.data,
        }, resp.status || 502);
      }

      const raw = resp.data?.choices?.[0]?.message?.content ?? '';
      const parsed = extractJson(raw);
      if (!parsed || typeof parsed !== 'object') {
        return json({ error: 'Translator returned non-JSON or invalid JSON.', output: raw }, 502);
      }

      const translations = {
        bio_en: String(parsed.bio_en || '').trim(),
        qualifications_en: String(parsed.qualifications_en || '').trim(),
        university_en: String(parsed.university_en || '').trim(),
        specialty_en: String(parsed.specialty_en || '').trim(),
        subspecialties_en: Array.isArray(parsed.subspecialties_en)
          ? parsed.subspecialties_en.map((s) => String(s || '').trim())
          : [],
      };

      return json({ ok: true, translations });
    }

    // ===== Chat branch =====
    if (!message || typeof message !== 'string') {
      return json({ error: 'message is required' }, 400);
    }
    const isArabic = lang === 'ar';
    const userTextCore = trimTo(String(message || ''), 6000);
    const ocrCombined = trimTo(
      (Array.isArray(ocrTexts) ? ocrTexts : []).filter(Boolean).map((t, i) => `[#${i + 1}] ${String(t).trim()}`).join('\n\n'),
      6000
    );
    const userTextWithOcr = ocrCombined
      ? `${userTextCore}\n\n${isArabic ? 'نصوص مستخرجة من الصور المرفقة:' : 'Text extracted from attached images:'}\n${ocrCombined}`
      : userTextCore;
    const priorTurns = (Array.isArray(history) ? history : [])
      .filter((turn) => ['user', 'assistant'].includes(turn?.role) && typeof turn.text === 'string' && turn.text.trim())
      .slice(-12)
      .map((turn) => ({ role: turn.role, content: trimTo(turn.text, 3000) }));
    const extras = [
      ...(Array.isArray(system_extras) ? system_extras : []),
      ...(Array.isArray(instructions) ? instructions : []),
    ].filter(Boolean).join('\n');

    // ----- Utility calls from other pages (suggestions, titles, OCR parsing): only the caller's data -----
    if (!use_server_context) {
      const system = [UTILITY_SYSTEM, doctorContext && trimTo(String(doctorContext)), extras].filter(Boolean).join('\n\n');
      const resp = await fanarChat(
        [{ role: 'system', content: system }, ...priorTurns, { role: 'user', content: userTextWithOcr }],
        { max_tokens: 700, temperature: typeof temperature === 'number' ? temperature : 0.2 }
      );
      if (!resp.ok) return json({ error: 'AI provider is temporarily unavailable' }, 502);
      return json({ ok: true, model: GROUNDED_FANAR_MODEL, text: replyText(resp), citations: [], sources: [] });
    }

    // ----- Shafy agent: looks things up and proposes changes; the doctor confirms them on a card -----
    if (enable_actions && !ocrCombined && (selected_patient_id || wantsAction(userTextCore, Array.isArray(history) ? history : []))) {
      try {
        const out = await runAgent({
          message: userTextCore,
          history: (Array.isArray(history) ? history : []).filter((t) => ['user', 'assistant'].includes(t?.role) && typeof t.text === 'string' && t.text.trim()),
          selectedPatientId: selected_patient_id || context_patient_id ? String(selected_patient_id || context_patient_id) : null,
          callModel: callAgentModel,
          data: agentData({ uid: user.uid, idToken }),
          newerTools: Number(action_set) >= 2,
        });
        if (out.handled) return json({ ok: true, agent: true, text: out.text, steps: out.steps, proposals: out.proposals, links: out.links, choices: out.choices, sources: [], citations: [] });
      } catch (e) {
        console.error('[ask-shafy] agent failed:', e?.status || e?.name);
        return json({ error: isArabic ? 'شافي ماقدرش يجهّز العملية دلوقتي، ومفيش حاجة اتغيرت. جرّب تاني.' : 'Shafy could not prepare this action. Nothing was changed. Please try again.' }, 502);
      }
    }

    // ----- Ask Shafy: doctor's records + trusted medical sources -----
    const [ctx, knowledge] = await Promise.all([
      loadDoctorContext({ uid: user.uid, idToken, message: [userTextCore, ...priorTurns.filter((t) => t.role === 'user').slice(-2).map((t) => t.content)].join('\n') })
        .catch((e) => { console.error('[ask-shafy] doctor data failed:', e?.status || e?.name); return null; }),
      enable_rag
        ? planMedicalSearch(userTextCore, Array.isArray(history) ? history : [])
          .then((plan) => trustedSourcesFor(plan))
          .catch(() => null)
        : null,
    ]);

    // Passages from Word files on the doctor's device (searched in the browser; only these few are sent).
    const localDocs = (Array.isArray(localDocuments) ? localDocuments : [])
      .slice(0, 8)
      .map((d, i) => ({
        ref: /^D\d{1,2}$/.test(String(d?.ref || '')) ? String(d.ref) : `D${i + 1}`,
        file: trimTo(String(d?.file || ''), 200),
        text: trimTo(String(d?.text || ''), 1500),
      }))
      .filter((d) => d.text);
    const localDocsBlock = localDocs.length
      ? [
        isArabic
          ? 'مقتطفات من ملفات Word الخاصة بالطبيب على جهازه (بيانات مسموح استخدامها في الإجابة):'
          : "Excerpts from the doctor's own Word files on their device (data you may use in the answer):",
        ...localDocs.map((d) => `[${d.ref}] ${d.file}\n${d.text}`),
        isArabic
          ? 'لو السؤال عن محتوى هذه الملفات، أجب منها فقط واذكر رقم المقتطف بين قوسين مثل [D1] بعد كل معلومة مأخوذة منه. لا تذكر رقم مقتطف لم تستخدمه. لو المقتطفات لا تحتوي الإجابة، قل إنها غير موجودة في ملفاته.'
          : 'If the question is about these files, answer from them only and cite the excerpt number in brackets, like [D1], after each fact taken from it. Do not cite an excerpt you did not use. If the excerpts do not contain the answer, say it is not in their files.',
      ].join('\n\n')
      : '';

    const systemParts = [ASSISTANT_SYSTEM];
    if (ctx) systemParts.push(`*** DOCTOR DATA CONTEXT (private) ***\n${ctx.text}`);
    else systemParts.push("*** DOCTOR DATA COULD NOT BE LOADED ***\nIf the question is about the doctor's patients, appointments, reports or finances, say the clinic records cannot be reached right now and to try again. Do not guess any of it.");
    if (doctorContext) systemParts.push(`Additional context from the page (private):\n${trimTo(String(doctorContext))}`);
    if (localDocsBlock) systemParts.push(localDocsBlock);
    if (knowledge) systemParts.push(`*** TRUSTED MEDICAL SOURCES ***\n${knowledge.text}`);
    if (extras) systemParts.push(extras);

    const resp = await fanarChat(
      [
        { role: 'system', content: systemParts.join('\n\n') },
        ...priorTurns,
        { role: 'user', content: knowledge ? `${userTextWithOcr}\n\n(${SOURCES_HINT})` : userTextWithOcr },
      ],
      { max_tokens: 1200, temperature: typeof temperature === 'number' ? temperature : 0.2 }
    );
    if (!resp.ok) {
      console.error('[ask-shafy] model call failed:', resp.status);
      return json({ error: isArabic ? 'شافي غير متاح الآن، حاول مرة أخرى.' : 'Ask Shafy is temporarily unavailable.' }, 502);
    }
    const textOut = replyText(resp) || (isArabic ? 'لم أستطع توليد رد.' : 'Could not generate a response.');

    // Sources the answer actually cites keep their numbers; uncited ones are offered as further reading.
    const cited = new Set([...textOut.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1])));
    const sources = (knowledge?.sources || []).map((s, i) => ({ ...s, n: i + 1, cited: cited.has(i + 1) }));

    // Generate TTS audio if requested
    let ttsAudioBase64 = null;
    let ttsStatus = 'disabled';
    console.log('[ask-shafy] TTS requested:', enable_tts, 'Text length:', textOut?.length || 0);
    if (enable_tts && textOut) {
      try {
        const ttsResult = await fanarTTS(textOut, lang, tts_model);
        console.log('[ask-shafy] TTS result:', { ok: ttsResult.ok, hasBlob: !!ttsResult.audioBlob, error: ttsResult.error });
        if (ttsResult.ok && ttsResult.audioBlob) {
          // Convert audio blob to base64 for Edge runtime compatibility
          // Use chunked approach to avoid stack overflow with large files
          const arrayBuffer = await ttsResult.audioBlob.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);
          
          // Convert Uint8Array to base64 in chunks
          let binaryString = '';
          const chunkSize = 8192; // Process in 8KB chunks
          for (let i = 0; i < uint8Array.length; i += chunkSize) {
            const chunk = uint8Array.slice(i, i + chunkSize);
            binaryString += String.fromCharCode.apply(null, chunk);
          }
          
          ttsAudioBase64 = btoa(binaryString);
          ttsStatus = 'success';
          console.log('[ask-shafy] TTS base64 length:', ttsAudioBase64.length);
        } else {
          ttsStatus = 'error';
          console.error('[ask-shafy] TTS generation failed:', ttsResult.error, ttsResult.status);
        }
      } catch (e) {
        ttsStatus = 'error';
        console.error('TTS error:', e.message, e.stack);
      }
    } else if (!enable_tts) {
      ttsStatus = 'disabled';
    }

    const response = {
      ok: true,
      model: GROUNDED_FANAR_MODEL,
      text: textOut,
      tts_status: ttsStatus,
      stt_status: 'disabled',
      sources,
      citations: sources, // kept for older callers
      medical: Boolean(knowledge),
      data: ctx ? { ...ctx.counts, matchedPatients: ctx.matchedPatients } : null,
    };

    // Add TTS audio if generated
    if (ttsAudioBase64) {
      response.tts_audio_base64 = ttsAudioBase64;
      response.tts_audio_mime_type = 'audio/mpeg'; // MP3 from FANAR
    }
    return json(response);
  } catch (e) {
    const status = e?.status || 500;
    return json({ error: e?.message || 'Server error' }, status);
  }
}

// Next.js (Node) API route → the Fetch-style handler above.
export default async function handler(req, res) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
  }
  const webReq = {
    method: req.method,
    headers,
    json: async () => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}),
  };
  const out = await handleRequest(webReq);
  res.status(out.status);
  out.headers.forEach((value, key) => res.setHeader(key, value));
  res.send(Buffer.from(await out.arrayBuffer()));
}
