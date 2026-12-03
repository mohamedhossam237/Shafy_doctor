// Search helpers shared with the assistant and mobile apps.

/**
 * Normalise text so Arabic spelling variants match:
 * أ/إ/آ/ٱ → ا, ة → ه, ى → ي, ؤ → و, ئ → ي, no tashkeel/tatweel, Arabic-Indic digits → 0-9.
 */
export const normalizeArabic = (input) =>
  String(input ?? '')
    .replace(/[ً-ٰۖ-ۭ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Digits only, without leading 0 / Egypt code, so 010…, +2010…, 2010… all match. */
export const phoneDigits = (input) => {
  let d = normalizeArabic(input).replace(/\D/g, '');
  if (d.startsWith('0020')) d = d.slice(4);
  else if (d.startsWith('20') && d.length >= 12) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return d;
};

/** Every word of the query appears in the name (any order), or its digits appear in the phone. */
export const matchesPerson = (queryText, name, phone) => {
  const q = normalizeArabic(queryText);
  if (!q) return true;
  const n = normalizeArabic(name);
  if (q.split(' ').filter(Boolean).every((w) => n.includes(w))) return true;
  const qd = phoneDigits(q);
  return qd.length >= 3 && phoneDigits(phone).includes(qd);
};
