// Server-side chat call to Fanar for Ask Shafy.
// The "Fanar" alias routes some prompts to a web-search model that ignores the supplied data,
// so routes that must answer from given data pin this chat model.
export const GROUNDED_FANAR_MODEL = 'Fanar-C-2-27B';
// The only Fanar model that can call tools (8K-token context).
export const TOOLS_FANAR_MODEL = 'Fanar-2.0-Tools';
const FANAR_URL = 'https://api.fanar.qa/v1/chat/completions';

export async function fanarChat(messages, { max_tokens = 900, temperature = 0.2, response_format, timeoutMs = 50000, model = GROUNDED_FANAR_MODEL, tools } = {}) {
  const key = (process.env.FANAR_API_KEY || '').trim();
  if (!key) return { ok: false, status: 500, data: { error: { message: 'Missing FANAR_API_KEY' } } };
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const org = (process.env.FANAR_ORG || '').trim();
  if (org) headers['X-Organization'] = org;
  const body = { model, messages, max_tokens, temperature };
  if (tools) body.tools = tools;
  if (response_format) body.response_format = response_format;
  try {
    const r = await fetch(FANAR_URL, {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: e?.name === 'TimeoutError' ? 504 : 503, data: { error: { message: 'AI provider did not respond in time' } } };
  }
}

export const replyText = (resp) => String(resp?.data?.choices?.[0]?.message?.content || '').trim();
