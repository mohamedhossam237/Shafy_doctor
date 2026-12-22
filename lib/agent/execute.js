// Runs one confirmed proposal in the doctor's browser, with the doctor's own Firestore permissions.
// Records are read again first: the proposal may be minutes old.
import { collection, doc, getDoc, getDocFromServer, getDocsFromServer, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { setDoc, updateDoc } from '@/lib/offlineFirestore';
import { apptWhen, normalize, whenOf } from '@/lib/askShafy/doctorContext';
import { checkArgs, nextFieldValue } from './tools';
import { minutesOf, phoneForms } from './values';
import { bookingPayload, patientPayload, patientUpdate, reportPayload } from './payloads';

const fail = (code) => Object.assign(new Error(code), { code });
const FREE = /^(cancelled|canceled|no_show)$/i;
const CLOSED = /^(completed|cancelled|canceled|no_show|done)$/i;

async function read(path, id) {
  const snap = await getDocFromServer(doc(db, path, String(id)));
  if (!snap.exists()) throw fail('missing');
  return snap.data();
}

async function ownPatient(id, uid) {
  const patient = await read('patients', id);
  if (patient.registeredBy !== uid && !(patient.associatedDoctors || []).includes(uid)) throw fail('missing');
  return patient;
}

async function assertFree(uid, { date, time }, exceptId) {
  const snaps = await Promise.all(['doctorId', 'doctorUID'].map((f) => getDocsFromServer(
    query(collection(db, 'appointments'), where(f, '==', uid), where('date', '==', date)),
  )));
  const clash = snaps.flatMap((s) => s.docs).some((d) => d.id !== exceptId && !FREE.test(d.data().status || '') && minutesOf(d.data().time) === minutesOf(time));
  if (clash) throw fail('slot_taken');
}

/** Resolves to { link? } once saved. Throws an Error whose `code` the card explains. */
export async function executeProposal(proposal, uid) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw fail('offline');
  const { type, target } = proposal;
  const now = new Date();
  const checked = checkArgs(type, proposal.args, now);
  if (checked.error) throw fail(checked.error);
  const { args } = checked;
  const stamp = serverTimestamp();
  const aiAction = { type, confirmedBy: uid, at: stamp };
  const loadDoctor = async () => { const s = await getDoc(doc(db, 'doctors', uid)); return s.exists() ? s.data() : {}; };

  if (type === 'reschedule_appointment' || type === 'cancel_appointment' || type === 'set_appointment_status') {
    const appt = await read('appointments', target.appointmentId);
    if (![appt.doctorId, appt.doctorUID, appt.doctorUid].includes(uid)) throw fail('missing');
    if (CLOSED.test(appt.status || '')) throw fail('closed');
    const was = apptWhen(appt);
    if (target.from?.date && (was?.key !== target.from.date || (was?.hm || '') !== (target.from.time || ''))) throw fail('changed');
    const ref = doc(db, 'appointments', target.appointmentId);
    if (type === 'cancel_appointment') await updateDoc(ref, { status: 'cancelled', updatedAt: stamp, aiAction });
    else if (type === 'set_appointment_status') {
      // Same fields as the queue's own no-show button (lib/clinic/queue.js).
      const noShow = args.status === 'no_show';
      if (noShow && was?.key > whenOf(now).key) throw fail('changed');
      if (appt.visitWorkflow?.closedAt) throw fail('closed');
      if (noShow && appt.queueStatus === 'in_room') throw fail('in_visit');
      await updateDoc(ref, { status: args.status, ...(noShow ? { queueStatus: null, noShowAt: stamp } : {}), updatedAt: stamp, aiAction });
    } else {
      await assertFree(uid, args, target.appointmentId);
      await updateDoc(ref, { date: args.date, time: args.time, appointmentDate: new Date(`${args.date}T${args.time}:00`), updatedAt: stamp, aiAction });
    }
    return { link: `/appointments/${target.appointmentId}` };
  }

  // New documents take the proposal's id: confirming twice can never create a second one.
  if (type === 'add_patient') {
    const mine = where('associatedDoctors', 'array-contains', uid);
    const find = (field, value) => getDocsFromServer(query(collection(db, 'patients'), mine, where(field, '==', value)));
    const [byName, ...byPhone] = await Promise.all([find('name', args.name), ...phoneForms(args.phone).map((p) => find('phone', p))]);
    const others = (snaps) => snaps.flatMap((s) => s.docs).filter((d) => d.id !== proposal.id && !d.data().mergedInto);
    if (others([byName]).some((d) => normalize(d.data().name) === normalize(args.name))) throw fail('patient_exists');
    if (others(byPhone).length) throw fail('phone_exists');
    await setDoc(doc(db, 'patients', proposal.id), patientPayload({ args, uid, stamp, aiAction }));
    return { link: `/patients/${proposal.id}` };
  }

  const patientId = target.patientId;
  const patient = await ownPatient(patientId, uid);
  if (type === 'update_patient') {
    const current = patient[args.field] ?? '';
    // Replacing a value someone changed meanwhile needs a fresh look; adding is always safe.
    if (args.mode === 'replace' && String(current) !== String(target.before ?? '')) throw fail('changed');
    if (String(nextFieldValue(current, args)) !== String(current)) {
      await updateDoc(doc(db, 'patients', patientId), patientUpdate({ args, current, uid, stamp, aiAction }));
    }
    return { link: `/patients/${patientId}` };
  }
  const doctor = await loadDoctor();
  if (type === 'book_appointment') {
    await assertFree(uid, args, proposal.id);
    await setDoc(doc(db, 'appointments', proposal.id), bookingPayload({ args, uid, doctor, patient, patientId, stamp, aiAction }));
    return { link: `/appointments/${proposal.id}` };
  }
  if (type === 'draft_report') {
    await setDoc(doc(db, 'reports', proposal.id), reportPayload({ args, uid, doctor, patient, patientId, today: whenOf(now).key, now, stamp, aiAction }));
    return { link: `/patient-reports/${proposal.id}` };
  }
  throw fail('unknown_action');
}
