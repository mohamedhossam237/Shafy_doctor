// POST /api/visit-session — text of a recorded visit session (no audio is ever sent here).
// { action: 'speakers', phrases: [{ text }] }          → { phrases: [{ text, speaker }] }
// { action: 'report',   phrases: [{ text, speaker }] } → { report }
import { fanarChat, replyText } from '@/lib/askShafy/aiChat';
import { verifyFirebaseIdToken } from '@/lib/askShafy/firebaseServer';
import { SPEAKERS, buildReport, labelSpeakers } from '@/lib/session/report';

export const config = { maxDuration: 60, api: { bodyParser: { sizeLimit: '1mb' } } };
const MAX_PHRASES = 600;

async function chat(messages, options) {
  const resp = await fanarChat(messages, options);
  if (!resp.ok) throw Object.assign(new Error('AI provider unavailable'), { status: resp.status === 429 ? 429 : 502 });
  return replyText(resp);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const token = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Missing sign-in' });
  try {
    await verifyFirebaseIdToken(token);
  } catch (e) {
    return res.status(e?.status === 500 ? 500 : 401).json({ error: 'Invalid or expired sign-in' });
  }

  const { action, phrases: input } = req.body || {};
  if (!Array.isArray(input) || !input.length) return res.status(400).json({ error: 'phrases are required' });
  if (input.length > MAX_PHRASES) return res.status(413).json({ error: 'Session is too long' });
  // Line numbers must match the caller's list, so nothing is filtered out.
  const phrases = input.map((p) => ({
    text: String(p?.text || '').replace(/\s+/g, ' ').trim().slice(0, 1500),
    speaker: SPEAKERS.includes(p?.speaker) ? p.speaker : 'unclear',
  }));

  try {
    if (action === 'speakers') return res.status(200).json({ phrases: await labelSpeakers(phrases, chat) });
    if (action === 'report') return res.status(200).json({ report: await buildReport(phrases, chat) });
    return res.status(400).json({ error: 'Unknown action' });
  } catch (e) {
    console.error('[visit-session]', action, 'failed:', e?.status || e?.name);
    return res.status(e?.status || 502).json({ error: 'AI is temporarily unavailable' });
  }
}
