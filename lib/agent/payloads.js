// Documents written after the doctor confirms a proposal. Same field names as the app's own forms.
import { digits } from '../askShafy/doctorContext.js';
import { nextFieldValue } from './tools.js';

const price = (doctor, visitType) => Number((visitType === 'followup' ? doctor?.followUpPrice : doctor?.checkupPrice) || 0) || 0;

export function bookingPayload({ args, uid, doctor, patient, patientId, stamp, aiAction }) {
  const fee = price(doctor, args.visitType);
  return {
    patientId, patientUid: patientId, patientName: patient.name || '', patientPhone: patient.phone || '', familyRelation: patient.familyRelation || 'himself',
    doctorId: uid, doctorUID: uid, doctorName_ar: doctor?.name_ar || '', doctorName_en: doctor?.name_en || '',
    doctorPrice: fee, extraFees: [], additionalFees: 0, totalAmount: fee, totalCost: fee,
    date: args.date, time: args.time, clinicId: args.clinicId || '', isOnline: false,
    appointmentType: args.visitType, bookingType: args.visitType, type: args.visitType,
    note: '', status: 'confirmed', source: 'Doctor_Web', fromDoctorApp: true, createdAt: stamp, aiAction,
  };
}

export function patientPayload({ args, uid, stamp, aiAction, linkedTo = null }) {
  return {
    name: args.name, phone: args.phone, age: args.age ?? null, gender: args.gender || '',
    familyRelation: 'himself', linkedTo, registeredBy: uid, associatedDoctors: [uid], lastVisit: null,
    createdAt: stamp, updatedAt: stamp, aiAction,
  };
}

export const patientUpdate = ({ args, current, uid, stamp, aiAction }) => ({
  [args.field]: nextFieldValue(current, args), updatedAt: stamp, updatedBy: uid, aiAction,
});

export function reportPayload({ args, uid, doctor, patient, patientId, today, now, stamp, aiAction }) {
  return {
    titleAr: 'تقرير كشف', titleEn: 'Visit Report', type: 'clinical',
    chiefComplaint: args.complaint, findings: args.findings, diagnosis: args.diagnosis, procedures: args.plan,
    vitalsBP: '', vitalsHR: '', vitalsTemp: '', vitalsSpO2: '',
    patientID: patientId, patientId, patientName: patient.name || '',
    doctorUID: uid, doctorName: doctor?.name_ar || doctor?.name_en || 'Doctor',
    medicationsList: args.medications, testsList: [],
    date: now.toISOString(), dateStr: today, createdAt: stamp, source: 'shafy_ai', aiAction,
  };
}

export function whatsappUrl(phone, message) {
  let d = digits(phone).replace(/^0+/, '');
  if (!d) return '';
  if (!d.startsWith('20')) d = `20${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(message)}`;
}
