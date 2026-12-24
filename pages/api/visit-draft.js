// Visit drafts for the web app. The clinicVisitDraft Cloud Function refuses direct browser calls (no CORS),
// so this forwards them with the doctor's own token; the function checks the token and who owns the visit.
const DRAFT_URL = 'https://us-central1-shafy-b0d78.cloudfunctions.net/clinicVisitDraft';

export const config = { api: { bodyParser: { sizeLimit: '1mb' } } };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'method' });
  const authorization = String(req.headers.authorization || '');
  if (!/^Bearer \S+$/.test(authorization)) return res.status(401).json({ success: false, message: 'auth' });
  const { action, appointmentId, revision, data } = req.body || {};
  try {
    const upstream = await fetch(DRAFT_URL, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, appointmentId, revision, data }),
      signal: AbortSignal.timeout(8000),
    });
    const result = await upstream.json();
    return res.status(upstream.status).json(result);
  } catch {
    return res.status(502).json({ success: false, message: 'unavailable' });
  }
}
