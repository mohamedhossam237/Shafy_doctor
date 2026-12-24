// A new expense, checked and shaped the way the assistant app's `expenses` records are read.
import { FINANCE_EXPENSE_CATEGORIES } from '../../mobile_app/src/lib/financeReport.js';

const cairo = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const cairoToday = (now = new Date()) => cairo.format(now);

/** Amount in piasters from typed text, Arabic digits included; null unless it is a positive amount. */
export function parseAmount(text) {
  const plain = String(text ?? '').trim()
    .replace(/[٠-٩]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
    .replace(/٫/g, '.').replace(/٬/g, ',');
  // A comma counts only as a thousands separator, so "12,5" is refused, not read as 125.
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(plain)) return null;
  const amount = Math.round(Number(plain.replaceAll(',', '')) * 100);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

/**
 * `clinicId`: undefined = not chosen yet, null = the expense is not for one clinic.
 * Returns the names of the wrong fields, or the record to store and the row the report reads.
 */
export function buildExpense({ amount, category, date, clinicId, note = '' }, { doctorUid, userUid, today = cairoToday() }) {
  const piasters = parseAmount(amount);
  const day = new Date(date + 'T00:00:00Z');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(day.getTime())
    && day.toISOString().slice(0, 10) === date && date <= today;
  const errors = [
    piasters === null && 'amount',
    !Object.hasOwn(FINANCE_EXPENSE_CATEGORIES, category) && 'category',
    !validDate && 'date',
    clinicId === undefined && 'clinic',
  ].filter(Boolean);
  if (errors.length || !doctorUid) return { errors };
  const text = note.trim().slice(0, 300);
  return {
    errors,
    record: {
      doctorUid, clinicId, date, amount: piasters / 100, category,
      ...(text && { note: text }), createdBy: userUid || doctorUid,
    },
    row: { date, clinic: clinicId ?? '', amount: piasters, category, note: text },
  };
}
