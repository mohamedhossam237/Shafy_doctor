import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc, commitBatch, deleteDoc, updateDoc } from '@/lib/offlineFirestore';
import { dentalRecordTime, PERIO_SITES } from '@/lib/dental';

const COLLECTION = 'dentalRecords';
const EMPTY_ROWS = [];

function recordsQuery(doctorUid, patientId) {
  const filters = [where('doctorUID', '==', doctorUid)];
  if (patientId) filters.push(where('patientID', '==', patientId));
  return query(collection(db, COLLECTION), ...filters);
}

function readRows(snapshot) {
  return snapshot.docs.map((item) => ({ ...item.data({ serverTimestamps: 'estimate' }), id: item.id }))
    .sort((a, b) => dentalRecordTime(b) - dentalRecordTime(a));
}

export async function fetchPatientDental({ doctorUid, patientId }) {
  if (!doctorUid || !patientId) return EMPTY_ROWS;
  return readRows(await getDocs(recordsQuery(doctorUid, patientId)));
}

export async function fetchDoctorDental({ doctorUid }) {
  if (!doctorUid) return EMPTY_ROWS;
  return readRows(await getDocs(recordsQuery(doctorUid)));
}

export function useDentalRecords({ doctorUid, patientId }) {
  const enabled = Boolean(doctorUid) && (patientId === undefined || Boolean(patientId));
  const scope = enabled ? JSON.stringify([doctorUid, patientId]) : '';
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!scope) return undefined;
    return onSnapshot(recordsQuery(doctorUid, patientId),
      (snapshot) => setResult({ scope, rows: readRows(snapshot), loading: false, error: null }),
      (error) => setResult({ scope, rows: EMPTY_ROWS, loading: false, error }));
  }, [scope, doctorUid, patientId]);

  if (scope && result?.scope === scope) return result;
  return { rows: EMPTY_ROWS, loading: enabled, error: null };
}

function assertPatientScope(doctorUid, patientId) {
  if (!doctorUid || !patientId) throw new Error('missing_dental_record_scope');
}

async function ownedRecord(id, doctorUid, patientId, kind) {
  assertPatientScope(doctorUid, patientId);
  const ref = doc(db, COLLECTION, id);
  const record = (await getDoc(ref)).data();
  if (!record || record.doctorUID !== doctorUid || record.patientID !== patientId || (kind && record.kind !== kind)) {
    throw new Error('dental_record_unavailable');
  }
  return { ref, record };
}

export async function saveDentalRecord({ doctorUid, patientId, patientName, kind, data = {}, id, appointmentId }) {
  assertPatientScope(doctorUid, patientId);
  const { doctorUID, patientID, createdAt, id: ignoredId, ...fields } = data;
  const payload = Object.fromEntries(Object.entries({
    ...fields, kind, patientName: patientName || '', appointmentId: appointmentId || fields.appointmentId,
    updatedAt: serverTimestamp(),
  }).filter(([, value]) => value !== undefined));

  if (id) {
    const { ref } = await ownedRecord(id, doctorUid, patientId, kind);
    await updateDoc(ref, payload);
    return id;
  }

  const ref = await addDoc(collection(db, COLLECTION), {
    ...payload, doctorUID: doctorUid, patientID: patientId, createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function deleteDentalRecord({ id, doctorUid, patientId }) {
  const { ref } = await ownedRecord(id, doctorUid, patientId);
  return deleteDoc(ref);
}

export async function savePeriodontalSites({ doctorUid, patientId, patientName, tooth, date, sites, existing = [], appointmentId }) {
  assertPatientScope(doctorUid, patientId);
  const current = await Promise.all(existing.map(async ({ id }) => {
    const item = await ownedRecord(id, doctorUid, patientId, 'periodontal');
    if (String(item.record.tooth) !== String(tooth) || item.record.date !== date) {
      throw new Error('dental_record_unavailable');
    }
    return item;
  }));
  const batch = writeBatch(db);

  for (const site of PERIO_SITES) {
    const { depth, recession, bleeding } = sites[site] || {};
    const matches = current.filter(({ record }) => record.site === site);
    const [entry, ...duplicates] = matches;
    if ((depth === '' || depth == null) && (recession === '' || recession == null) && (!bleeding || bleeding === 'no')) {
      matches.forEach(({ ref }) => batch.delete(ref));
      continue;
    }
    const payload = {
      kind: 'periodontal', tooth, date, site, patientName: patientName || '', updatedAt: serverTimestamp(),
      depth: depth === '' || depth == null ? null : Number(depth),
      recession: recession === '' || recession == null ? null : Number(recession), bleeding: bleeding || 'no',
    };
    duplicates.forEach(({ ref }) => batch.delete(ref));
    if (entry) batch.update(entry.ref, payload);
    else batch.set(doc(collection(db, COLLECTION)), {
      ...payload, doctorUID: doctorUid, patientID: patientId, createdAt: serverTimestamp(),
      ...(appointmentId ? { appointmentId } : {}),
    });
  }
  return commitBatch(batch);
}
