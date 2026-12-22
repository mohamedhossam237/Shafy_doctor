// Server-side sign-in check and Firestore reads made with the doctor's own ID token.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { decodeFirestoreFields } from './doctorContext.js';

const FIREBASE_PROJECT_ID =
  (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '').trim();

const FIREBASE_JWKS_URL = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
);
const JWKS = createRemoteJWKSet(FIREBASE_JWKS_URL);

/** Verifies the ID token. Returns { uid, email?, name? }. Throws on failure. */
export async function verifyFirebaseIdToken(idToken) {
  if (!FIREBASE_PROJECT_ID) {
    throw Object.assign(new Error('Missing FIREBASE_PROJECT_ID'), { status: 500 });
  }
  const { payload } = await jwtVerify(idToken, JWKS, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
  });
  const uid = payload.user_id || payload.sub;
  if (!uid) throw Object.assign(new Error('Invalid token (no uid/sub)'), { status: 401 });
  return {
    uid,
    email: payload.email || '',
    name: payload.name || '',
  };
}

// ====== Firestore REST (uses user ID token as Bearer) ======
export const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)`;

/** POST :runQuery with a StructuredQuery */
export async function runQuery(idToken, structuredQuery) {
  const r = await fetch(`${FS_BASE}/documents:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
  });
  if (!r.ok) {
    const err = await r.text();
    throw Object.assign(new Error(`Firestore runQuery failed: ${err}`), { status: r.status });
  }
  return r.json();
}
export function fieldFilter(fieldPath, op, stringValue) {
  return {
    fieldFilter: {
      field: { fieldPath },
      op,
      value: { stringValue },
    },
  };
}

// ====== Doctor data (read with the doctor's own ID token, so Firestore rules apply) ======
const unwrapRows = (rows) => (Array.isArray(rows) ? rows : [])
  .map((x) => x.document)
  .filter(Boolean)
  .map((d) => ({ _id: String(d.name || '').split('/').pop(), ...decodeFirestoreFields(d.fields || {}) }));
export const dedupe = (items) => Array.from(new Map(items.map((x) => [x._id, x])).values());

/** Runs a query, retrying without orderBy (missing index); null when the collection cannot be read. */
export async function queryDocs(idToken, { collectionId, where, orderField, limit }) {
  const base = { from: [{ collectionId }], where, limit };
  if (orderField) {
    try {
      return unwrapRows(await runQuery(idToken, { ...base, orderBy: [{ field: { fieldPath: orderField }, direction: 'DESCENDING' }] }));
    } catch { /* fall through to unordered */ }
  }
  try {
    return unwrapRows(await runQuery(idToken, base));
  } catch (e) {
    console.warn(`[ask-shafy] ${collectionId} query failed:`, e?.status || e?.name || 'Error');
    return null;
  }
}
export const andFilter = (...filters) => ({ compositeFilter: { op: 'AND', filters } });

/** One document by path (e.g. 'patients/abc'), or null when missing or not readable. */
export async function getDocument(idToken, path) {
  const r = await fetch(`${FS_BASE}/documents/${path.split('/').map(encodeURIComponent).join('/')}`, { headers: { Authorization: `Bearer ${idToken}` } }).catch(() => null);
  if (!r?.ok) return null;
  const d = await r.json();
  return { _id: String(d.name || '').split('/').pop(), ...decodeFirestoreFields(d.fields || {}) };
}
