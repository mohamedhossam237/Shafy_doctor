// Trusted medical sources for Ask Shafy, with citable excerpts:
// - MedlinePlus health topics (U.S. National Library of Medicine)
// - Europe PMC: peer-reviewed reviews, meta-analyses and practice guidelines (abstracts, linked to PubMed)
// - openFDA drug labels (official prescribing information, linked to DailyMed)
import { fanarChat, replyText } from './aiChat';

const cache = new Map();
async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.value;
  const value = await load().catch(() => null);
  if (value) cache.set(key, { value, at: Date.now() });
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return value;
}

const decodeEntities = (s) => String(s || '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const stripHtml = (s) => decodeEntities(decodeEntities(s)).replace(/<\/(p|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*/g, '\n').trim();
const clip = (s, n) => (s.length > n ? `${s.slice(0, n)}…` : s);

const PLAN_PROMPT = `You prepare literature searches for a physician's assistant.
Read the doctor's latest question (Arabic or English; earlier turns are given for context) and reply with ONLY a JSON object:
{"medical": boolean, "topic": string, "query": string, "drugs": string[]}
- medical: true when answering needs medical knowledge (diseases, symptoms, diagnosis, tests, treatment, drugs, guidelines, dosing). false for questions only about the clinic's own patients, schedule, money, messages or the app.
- topic: the main condition, test or drug in plain English, 1-4 words (e.g. "type 2 diabetes", "iron deficiency anemia", "HbA1c test"). Empty if not medical.
- query: an English search query of 2-6 key medical terms (e.g. "type 2 diabetes first-line therapy"). Empty if not medical.
- drugs: English generic names of medicines the question is about (e.g. ["metformin"]); Egyptian brand names converted to the generic. Empty array if none.
topic, query and drugs MUST be written in English even when the question is in Arabic.
Example: "إيه الخطوة الجاية في علاج الضغط والسكر؟" -> {"medical": true, "topic": "hypertension diabetes", "query": "hypertension type 2 diabetes treatment", "drugs": []}
Example: "جرعة الجلوكوفاج كام؟" -> {"medical": true, "topic": "metformin", "query": "metformin dosing", "drugs": ["metformin"]}`;

async function askForPlan(messages) {
  const resp = await fanarChat(messages, { max_tokens: 120, temperature: 0, timeoutMs: 12000 });
  if (!resp.ok) return null;
  const raw = replyText(resp);
  try { return JSON.parse(raw); } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* ignore */ } }
  }
  return null;
}
const hasArabic = (p) => /[؀-ۿ]/.test(`${p?.topic || ''} ${p?.query || ''}`);

/** Classifies the question and produces English search terms. Fails soft to { medical: false }. */
export async function planMedicalSearch(message, history = []) {
  const recent = history.slice(-4).map((t) => `${t.role === 'user' ? 'Doctor' : 'Assistant'}: ${String(t.text || '').slice(0, 300)}`).join('\n');
  const messages = [
    { role: 'system', content: PLAN_PROMPT },
    { role: 'user', content: `${recent ? `Earlier turns:\n${recent}\n\n` : ''}Latest question:\n${String(message).slice(0, 1500)}` },
  ];
  let plan = await askForPlan(messages);
  if (plan?.medical && hasArabic(plan)) {
    plan = await askForPlan([...messages, { role: 'assistant', content: JSON.stringify(plan) },
      { role: 'user', content: 'Rewrite topic, query and drugs as English medical terms. Reply with the JSON object only.' }]);
  }
  if (!plan || typeof plan !== 'object' || hasArabic(plan)) return { medical: false, failed: true };
  const cleanTerm = (s, n) => String(s || '').replace(/[^\p{L}\p{N} ,.'+/-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  return {
    medical: Boolean(plan.medical),
    topic: cleanTerm(plan.topic, 60),
    query: cleanTerm(plan.query, 120),
    drugs: (Array.isArray(plan.drugs) ? plan.drugs : []).map((d) => cleanTerm(d, 40)).filter((d) => /^[a-z0-9 -]{3,}$/i.test(d)).slice(0, 2),
  };
}

async function medlinePlus(topic) {
  if (!topic) return [];
  // "headache red flags" has no topic page, "headache" does: drop trailing words until one matches.
  const words = topic.split(' ').filter((w) => !/^(in|of|for|during|and|the|with|adults?|children)$/i.test(w));
  for (let n = Math.min(words.length, 4); n >= 1; n--) {
    const docs = await medlinePlusTopic(words.slice(0, n).join(' '));
    if (docs.length) return docs;
  }
  return [];
}

async function medlinePlusTopic(topic) {
  if (topic.length < 3) return [];
  return (await cached(`mp:${topic.toLowerCase()}`, async () => {
    const params = new URLSearchParams({ db: 'healthTopics', term: topic, retmax: '5' });
    const r = await fetch(`https://wsearch.nlm.nih.gov/ws/query?${params}`, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    const xml = await r.text();
    const stems = topic.toLowerCase().split(' ').filter((w) => w.length > 2).map((w) => w.slice(0, 5));
    // Documents are not listed in rank order; the title (or an alternative title) must name the topic.
    const docs = [...xml.matchAll(/<document([^>]*)>([\s\S]*?)<\/document>/g)].map(([, attrs, body]) => {
      const fields = (name) => [...body.matchAll(new RegExp(`<content name="${name}">([\\s\\S]*?)</content>`, 'g'))].map((m) => stripHtml(m[1]));
      return {
        rank: Number((attrs.match(/rank="(\d+)"/) || [])[1] ?? 99),
        url: (attrs.match(/url="([^"]+)"/) || [])[1] || '',
        title: fields('title')[0] || '',
        names: [...fields('title'), ...fields('altTitle')].join(' ').toLowerCase(),
        text: clip(fields('FullSummary')[0] || '', 1500),
      };
    }).filter((d) => d.url && d.title && d.text && stems.every((s) => d.names.includes(s)))
      .sort((a, b) => a.rank - b.rank)
      .map(({ title, url, text }) => ({ title, url, text }));
    return docs.length ? docs.slice(0, 1).map((d) => ({ ...d, source: 'MedlinePlus (U.S. National Library of Medicine)' })) : null;
  })) || [];
}

const GUIDELINE_TYPES = '(PUB_TYPE:"guideline" OR PUB_TYPE:"practice guideline" OR PUB_TYPE:"consensus statement")';
const REVIEW_TYPES = '(PUB_TYPE:"review" OR PUB_TYPE:"systematic-review" OR PUB_TYPE:"meta-analysis")';

async function europePmcSearch(q, pageSize) {
  const year = new Date().getFullYear();
  const params = new URLSearchParams({
    query: `${q} AND HAS_ABSTRACT:y AND LANG:eng AND FIRST_PDATE:[${year - 7}-01-01 TO ${year}-12-31]`,
    format: 'json', resultType: 'core', pageSize: String(pageSize),
  });
  const r = await fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params}`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) return [];
  return (await r.json())?.resultList?.result || [];
}

/** Practice guidelines whose title names the topic first, then reviews and meta-analyses. */
async function europePmc(topic, query) {
  if (!topic && !query) return [];
  return (await cached(`epmc:${topic}|${query}`.toLowerCase(), async () => {
    const inTitle = topic ? `TITLE:(${topic.split(' ').map((w) => `"${w}"`).join(' AND ')})` : '';
    const [guidelines, reviews] = await Promise.all([
      inTitle ? europePmcSearch(`${inTitle} AND ${GUIDELINE_TYPES}`, 2).catch(() => []) : [],
      europePmcSearch(`(${query || topic})${inTitle ? ` AND ${inTitle}` : ''} AND ${REVIEW_TYPES}`, 3)
        .then((rows) => (rows.length || !inTitle ? rows : europePmcSearch(`(${query}) AND ${REVIEW_TYPES}`, 3)))
        .catch(() => []),
    ]);
    const seen = new Set();
    const results = [...guidelines, ...reviews].filter((x) => !seen.has(x.id) && seen.add(x.id));
    const docs = results.map((x) => ({
      title: stripHtml(x.title || '').replace(/\.$/, ''),
      url: x.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${x.pmid}/` : x.doi ? `https://doi.org/${x.doi}` : `https://europepmc.org/article/${x.source}/${x.id}`,
      source: `${x.journalInfo?.journal?.title || x.bookOrReportDetails?.publisher || 'Peer-reviewed review'}${x.pubYear ? `, ${x.pubYear}` : ''}`,
      text: clip(stripHtml(x.abstractText || ''), 1100),
    })).filter((d) => d.title && d.text);
    return docs.length ? docs.slice(0, 3) : null;
  })) || [];
}

const LABEL_SECTIONS = [
  ['boxed_warning', 'Boxed warning', 400],
  ['indications_and_usage', 'Indications', 500],
  ['dosage_and_administration', 'Dosage', 700],
  ['contraindications', 'Contraindications', 400],
  ['warnings_and_cautions', 'Warnings', 500],
  ['warnings', 'Warnings', 500],
  ['drug_interactions', 'Interactions', 400],
  ['pregnancy', 'Pregnancy', 300],
  ['adverse_reactions', 'Adverse reactions', 300],
];

async function fdaLabel(drug) {
  return (await cached(`fda:${drug.toLowerCase()}`, async () => {
    const params = new URLSearchParams({ search: `openfda.generic_name:"${drug}"`, limit: '5' });
    const r = await fetch(`https://api.fda.gov/drug/label.json?${params}`, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    const labels = (await r.json())?.results || [];
    // Prefer the single-ingredient label.
    const label = labels.sort((a, b) => String(a.openfda?.generic_name?.[0] || 'zzzz').length - String(b.openfda?.generic_name?.[0] || 'zzzz').length)[0];
    if (!label) return null;
    const seen = new Set();
    const parts = [];
    for (const [key, name, n] of LABEL_SECTIONS) {
      const value = label[key]?.[0];
      if (!value || seen.has(name)) continue;
      seen.add(name);
      parts.push(`${name}: ${clip(stripHtml(value).replace(/^\d+(\.\d+)?\s+[A-Z &]+\s+/, ''), n)}`);
    }
    if (!parts.length) return null;
    const generic = label.openfda?.generic_name?.[0] || drug;
    return [{
      title: `${generic.toLowerCase()} — FDA prescribing information`,
      url: label.set_id ? `https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=${label.set_id}` : 'https://open.fda.gov/apis/drug/label/',
      source: 'U.S. FDA drug label (DailyMed)',
      text: parts.join('\n'),
    }];
  })) || [];
}

/**
 * Trusted excerpts for a medical question.
 * Returns { text, sources: [{ title, url, source }] } or null when nothing was found.
 */
export async function trustedSourcesFor(plan) {
  if (!plan?.medical) return null;
  const groups = await Promise.all([
    ...plan.drugs.map((d) => fdaLabel(d)),
    medlinePlus(plan.topic),
    europePmc(plan.topic, plan.query),
  ].map((p) => p.catch(() => [])));
  const docs = [];
  for (const d of groups.flat()) if (!docs.some((x) => x.url === d.url)) docs.push(d);
  if (!docs.length) return null;
  const top = docs.slice(0, 6);
  return {
    text: top.map((d, i) => `[${i + 1}] ${d.title} — ${d.source}\n${d.text}`).join('\n\n'),
    sources: top.map(({ title, url, source }) => ({ title, url, source })),
  };
}
