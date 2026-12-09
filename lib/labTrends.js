// Longitudinal lab snapshots stored under patients/{patientId}/labRecords (shared with mobile app)
// plus existing lab reports from the `reports` collection.

import {
  collection, getDocs, query, where, limit, orderBy, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc } from '@/lib/offlineFirestore';

const labCol = (patientId) => collection(db, 'patients', patientId, 'labRecords');

export function getTodayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function fetchPatientLabHistory({ patientId, doctorUid }) {
  if (!patientId) return [];

  const results = [];

  try {
    const snap = await getDocs(query(labCol(patientId), orderBy('dateStr', 'desc'), limit(15)));
    snap.docs.forEach((d) => {
      const data = d.data();
      results.push({
        id: d.id,
        date: data.dateStr || String(data.date || '').slice(0, 10) || '',
        tests: Array.isArray(data.parsedTests) ? data.parsedTests : [],
        rawText: data.rawText || '',
        headline: data.headline || '',
        source: 'lab_snapshot',
      });
    });
  } catch {
    try {
      const snap = await getDocs(query(labCol(patientId), limit(15)));
      snap.docs.forEach((d) => {
        const data = d.data();
        results.push({
          id: d.id,
          date: data.dateStr || String(data.date || '').slice(0, 10) || '',
          tests: Array.isArray(data.parsedTests) ? data.parsedTests : [],
          rawText: data.rawText || '',
          headline: data.headline || '',
          source: 'lab_snapshot',
        });
      });
    } catch (err) {
      console.warn('[labTrends] labRecords read skipped:', err?.message);
    }
  }

  if (doctorUid) {
    const reportSnaps = await Promise.all([
      getDocs(query(collection(db, 'reports'), where('doctorUID', '==', doctorUid), where('patientID', '==', patientId), limit(15))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'reports'), where('createdBy', '==', doctorUid), where('patientID', '==', patientId), limit(15))).catch(() => ({ docs: [] })),
    ]);

    const seen = new Set();
    reportSnaps.flatMap((s) => s.docs || []).forEach((d) => {
      if (seen.has(d.id)) return;
      seen.add(d.id);
      const r = d.data();
      const tests = [...(Array.isArray(r.testsList) ? r.testsList : []), ...(Array.isArray(r.tests) ? r.tests : [])]
        .map((t) => {
          if (typeof t === 'string') return null;
          const name = t?.test || t?.name || '';
          const val = t?.result || t?.value || '';
          if (!name || !val) return null;
          return {
            test: name,
            value: String(val),
            unit: t?.unit || '',
            flag: t?.flag || '',
          };
        })
        .filter(Boolean);

      const isLabReport = r.type === 'lab' || tests.length > 0;
      if (isLabReport) {
        const rawBits = [
          tests.map((t) => `${t.test}: ${t.value}${t.unit ? ` ${t.unit}` : ''}`).join(', '),
          r.type === 'lab' && r.findings ? r.findings : '',
          r.type === 'lab' && r.interpretation ? r.interpretation : '',
        ].filter(Boolean).join('\n');

        if (rawBits) {
          results.push({
            id: `report_${d.id}`,
            date: r.dateStr || String(r.date || '').slice(0, 10) || '',
            tests,
            rawText: rawBits,
            source: 'report',
          });
        }
      }
    });
  }

  return results
    .filter((x) => x.tests.length > 0 || x.rawText)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export async function saveLabSnapshot({
  patientId,
  doctorUid,
  dateStr = getTodayStr(),
  rawText = '',
  parsedTests = [],
  headline = '',
  source = 'web',
}) {
  if (!patientId) throw new Error('Missing patientId');
  const payload = {
    doctorUid: doctorUid || '',
    dateStr,
    rawText: String(rawText || '').trim(),
    parsedTests: Array.isArray(parsedTests) ? parsedTests : [],
    headline: String(headline || '').trim(),
    source,
    createdAt: serverTimestamp(),
  };
  const ref = await addDoc(labCol(patientId), payload);
  return { id: ref?.id || `${Date.now()}`, ...payload };
}

export function findLatestCreatinine(history = []) {
  for (const item of history) {
    for (const t of item.tests || []) {
      const name = String(t.test || '').toLowerCase();
      if (/creat|كرياتينين/.test(name)) {
        const m = String(t.value || '').match(/\d+(\.\d+)?/);
        if (m) return Number(m[0]);
      }
    }
    const rawMatch = String(item.rawText || '').match(/(?:creatinine|creat|cr|كرياتينين)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
    if (rawMatch) return Number(rawMatch[1]);
  }
  return null;
}
