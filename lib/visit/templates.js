// The doctor's own report templates («قوالبي»): a diagnosis with its treatment under a name.
// Kept as a map on the doctor's profile (doctors/{uid}.visitTemplates) so they follow the doctor to any device.
// The profile is not a patient record, so the complaint and examination are never part of a template.

const clean = (v) => String(v ?? '').trim();
const key = (v) => clean(v).replace(/\s+/g, ' ').toLowerCase();
const MED_FIELDS = ['name', 'dose', 'frequency', 'duration', 'notes'];

export const MAX_TEMPLATES = 40;

export const listTests = (text) => clean(text).split(/[،,\n]/).map(clean).filter(Boolean);

const toMed = (m) => {
  const source = typeof m === 'string' ? { name: m } : m || {};
  return Object.fromEntries(MED_FIELDS.map((f) => [f, clean(source[f])]));
};

/** The medications with the new ones added; a drug that is already written stays as the doctor wrote it. */
export function addMeds(current, added) {
  const written = (current || []).filter((m) => clean(m?.name));
  const names = new Set(written.map((m) => key(m.name)));
  const fresh = (added || []).map(toMed).filter((m) => {
    if (!m.name || names.has(key(m.name))) return false;
    names.add(key(m.name));
    return true;
  });
  return [...written, ...fresh];
}

/** What a template keeps from the open report, or null when there is nothing worth keeping. */
export function templateFrom({ name, form, meds, tests }) {
  const template = {
    name: clean(name).slice(0, 60),
    diagnosis: clean(form?.diagnosis), plan: clean(form?.plan), tests: listTests(tests).join('، '),
    meds: addMeds([], meds),
  };
  return template.diagnosis || template.plan || template.tests || template.meds.length ? template : null;
}

const addText = (current, added) => {
  const now = clean(current);
  const more = clean(added);
  if (!more || key(now).includes(key(more))) return current || '';
  return now ? `${current}\n${more}` : more;
};

/** Adds a template to the report without removing anything the doctor already wrote. */
export function applyTemplate({ form, meds, tests }, template) {
  const listed = listTests(tests);
  const known = new Set(listed.map(key));
  const merged = addMeds(meds, template?.meds);
  return {
    form: { ...form, diagnosis: addText(form?.diagnosis, template?.diagnosis), plan: addText(form?.plan, template?.plan) },
    meds: merged,
    tests: [...listed, ...listTests(template?.tests).filter((x) => !known.has(key(x)))].join('، '),
  };
}

/** Saved templates by name; anything unreadable on the profile is ignored. */
export function listTemplates(map, lang = 'ar') {
  if (!map || typeof map !== 'object') return [];
  return Object.entries(map)
    .filter(([, x]) => clean(x?.name))
    .map(([id, x]) => ({ ...x, id, name: clean(x.name), meds: Array.isArray(x.meds) ? x.meds : [] }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

/** Saving under a name that exists updates that template. */
export const templateNamed = (templates, name) => templates.find((x) => key(x.name) === key(name)) || null;
