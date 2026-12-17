// POST /api/cardiac-report-ai  { kind: 'ecg' | 'echo', image: 'data:image/jpeg;base64,...', lang }
// Reads the printed text of an ECG strip / echo report (OCR) and has Shafy AI turn it into structured
// fields. It does NOT interpret waveforms: the doctor must confirm everything before using it.
import Tesseract from 'tesseract.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export const config = { api: { bodyParser: { sizeLimit: '8mb' } }, maxDuration: 120 };

const FANAR_BASE = 'https://api.fanar.qa/v1';
const PROJECT_ID = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

const REGIONS = 'lv, rv, la, ra, septum, aorta, pa, mitral, aortic, tricuspid, pulmonic, lad, lcx, rca';
const TYPES = 'dysfunction, dilation, hypertrophy, infarct, thrombus, stenosis, regurg, occlusion, stent, defect, dissection';

const PROMPTS = {
  echo: `You read OCR text of an echocardiography report. Return ONLY JSON:
{"ef": number|null, "lv": string, "valves": string, "pasp": number|null, "summary": string,
 "problems": [{"region": one of [${REGIONS}], "type": one of [${TYPES}], "severity": "mild"|"moderate"|"severe", "note": string}]}
Rules: use only what is written in the text; null/empty when absent; never invent values. "summary" is 1-3 short lines in the report's language.
List a problem only if the text states it (e.g. "moderate MR" -> mitral/regurg/moderate).`,
  ecg: `You read OCR text printed on an ECG tracing (machine measurements / interpretation). Return ONLY JSON:
{"rhythm": "sinus"|"af"|"flutter"|"other"|null, "rate": number|null, "qtc": number|null, "st": string, "summary": string, "problems": []}
Rules: use only what is written in the text; null/empty when absent; never invent values. "summary" is 1-3 short lines in the report's language.`,
};

function parseJson(text) {
  const cleaned = String(text || '').replace(/```json/gi, '').replace(/```/g, '');
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

const REGION_SET = new Set(REGIONS.split(', '));
const TYPE_SET = new Set(TYPES.split(', '));

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Missing token' });
    await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT_ID}`, audience: PROJECT_ID })
      .catch(() => { throw Object.assign(new Error('Invalid token'), { status: 401 }); });

    const key = (process.env.FANAR_API_KEY || '').trim();
    if (!key) return res.status(500).json({ error: 'AI is not configured' });

    const { kind, image } = req.body || {};
    const match = /^data:image\/(png|jpe?g|webp);base64,(.+)$/i.exec(image || '');
    if (!PROMPTS[kind] || !match) return res.status(400).json({ error: 'Invalid request' });

    const worker = await Tesseract.createWorker('eng+ara', 1);
    let text = '';
    try {
      const out = await Promise.race([
        worker.recognize(Buffer.from(match[2], 'base64')),
        new Promise((_, rej) => setTimeout(() => rej(new Error('OCR timeout')), 45000)),
      ]);
      text = out.data.text || '';
    } finally {
      await worker.terminate().catch(() => {});
    }
    if (text.trim().length < 15) return res.status(422).json({ error: 'no_text', message: 'لم أستطع قراءة نص واضح في الصورة' });

    const resp = await fetch(`${FANAR_BASE}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'Fanar',
        temperature: 0.1,
        max_tokens: 700,
        messages: [{ role: 'system', content: PROMPTS[kind] }, { role: 'user', content: text.slice(0, 6000) }],
      }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) return res.status(502).json({ error: 'ai_failed' });
    const parsed = parseJson(data?.choices?.[0]?.message?.content);
    if (!parsed) return res.status(502).json({ error: 'ai_unreadable' });

    const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
    const problems = (Array.isArray(parsed.problems) ? parsed.problems : [])
      .filter((p) => REGION_SET.has(p?.region) && TYPE_SET.has(p?.type))
      .map((p) => ({ region: p.region, type: p.type, severity: ['mild', 'moderate', 'severe'].includes(p.severity) ? p.severity : 'moderate', note: String(p.note || '').slice(0, 160) }))
      .slice(0, 8);
    const fields = kind === 'echo'
      ? { ef: num(parsed.ef), lv: String(parsed.lv || ''), valves: String(parsed.valves || ''), pasp: num(parsed.pasp) }
      : { rhythm: ['sinus', 'af', 'flutter', 'other'].includes(parsed.rhythm) ? parsed.rhythm : null, rate: num(parsed.rate), qtc: num(parsed.qtc), st: String(parsed.st || '') };
    return res.status(200).json({ ok: true, fields, summary: String(parsed.summary || ''), problems, rawText: text.slice(0, 2000) });
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.status === 401 ? 'Invalid or expired token' : 'Server error' });
  }
}
