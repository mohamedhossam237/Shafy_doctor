// Lab results / X-rays / prescriptions the assistant photographs for the doctor.
// Stored in patients/{patientId}/attachments (same as the assistant and mobile apps).

import {
  collection, collectionGroup, query, where, orderBy, onSnapshot, doc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { updateDoc } from '@/lib/offlineFirestore';

export const ATTACHMENT_KINDS = {
  lab: { ar: 'تحليل', en: 'Lab', color: '#0891b2', bg: '#cffafe' },
  xray: { ar: 'أشعة', en: 'X-ray', color: '#7c3aed', bg: '#ede9fe' },
  prescription: { ar: 'روشتة', en: 'Prescription', color: '#16a34a', bg: '#dcfce7' },
  other: { ar: 'أخرى', en: 'Other', color: '#64748b', bg: '#f1f5f9' },
};

export const kindInfo = (kind) => ATTACHMENT_KINDS[kind] || ATTACHMENT_KINDS.other;

const attachmentsCol = (patientId) => collection(db, 'patients', patientId, 'attachments');

/** Newest first. Returns an unsubscribe function. */
export function subscribeAttachments(patientId, onChange) {
  if (!patientId) {
    onChange([]);
    return () => {};
  }
  return onSnapshot(
    query(attachmentsCol(patientId), orderBy('createdAt', 'desc')),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.warn('[attachments] listener error', err?.message);
      onChange([]);
    },
  );
}

export async function markAttachmentSeen(patientId, att) {
  if (!patientId || !att?.id || att.seenByDoctor) return;
  await updateDoc(doc(attachmentsCol(patientId), att.id), {
    seenByDoctor: true,
    seenAt: serverTimestamp(),
  }).catch((e) => console.warn('[attachments] mark seen failed', e?.message));
}

/**
 * Unseen attachment count per patientId for this doctor.
 * Needs a collection-group index on attachments (doctorUid, seenByDoctor); without it the badges stay hidden.
 */
export function subscribeUnseenByPatient(doctorUid, onChange) {
  if (!doctorUid) return () => {};
  return onSnapshot(
    query(collectionGroup(db, 'attachments'), where('doctorUid', '==', doctorUid), where('seenByDoctor', '==', false)),
    (snap) => {
      const counts = {};
      snap.docs.forEach((d) => {
        const pid = d.ref.parent.parent?.id;
        if (pid) counts[pid] = (counts[pid] || 0) + 1;
      });
      onChange(counts);
    },
    (err) => {
      console.warn('[attachments] unseen listener error (index/rules?)', err?.message);
      onChange({});
    },
  );
}
