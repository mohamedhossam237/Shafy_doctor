// 3-day WhatsApp follow-up results (written by the Cloud Functions).
//   followUps/{appointmentId}: { doctorUid, patientId, patientName, appointmentId, visitDate, status, lastPatientMessage }
//   status: scheduled → sent → better | unwell → offered → booked | needs_call   (also skipped / error)
//   appointments.followUpStatus: pending | sent | better | unwell | rebooked

import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export const FOLLOWUP_INFO = {
  better: { ar: 'اتحسّن', en: 'Better', color: '#059669', bg: '#d1fae5' },
  unwell: { ar: 'لسه تعبان', en: 'Still unwell', color: '#dc2626', bg: '#fee2e2' },
  offered: { ar: 'لسه تعبان • اتعرضت عليه مواعيد', en: 'Unwell • offered slots', color: '#dc2626', bg: '#fee2e2' },
  needs_call: { ar: 'لسه تعبان • محتاج مكالمة', en: 'Unwell • needs a call', color: '#dc2626', bg: '#fee2e2' },
  booked: { ar: 'حجز إعادة', en: 'Rebooked', color: '#2563eb', bg: '#dbeafe' },
  rebooked: { ar: 'حجز إعادة', en: 'Rebooked', color: '#2563eb', bg: '#dbeafe' },
  sent: { ar: 'مستنيين رده', en: 'Awaiting reply', color: '#64748b', bg: '#f1f5f9' },
  scheduled: { ar: 'المتابعة متجدولة', en: 'Scheduled', color: '#94a3b8', bg: '#f8fafc' },
  pending: { ar: 'المتابعة متجدولة', en: 'Scheduled', color: '#94a3b8', bg: '#f8fafc' },
};

export const followUpInfo = (status) => FOLLOWUP_INFO[status] || null;

const daysAgo = (n) => {
  const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Follow-ups for visits in the last `days` days, grouped:
 * { unwell: [...], better: [...], booked: [...], waiting: [...] }, or null if unreadable.
 * Single-field query (doctorUid) so no composite index is needed; filtered in memory.
 */
export function subscribeRecentFollowUps(doctorUid, onChange, days = 14) {
  if (!doctorUid) return () => {};
  const from = daysAgo(days);
  return onSnapshot(
    query(collection(db, 'followUps'), where('doctorUid', '==', doctorUid)),
    (snap) => {
      const groups = { unwell: [], better: [], booked: [], waiting: [] };
      snap.docs.forEach((d) => {
        const f = { id: d.id, ...d.data() };
        if (String(f.visitDate || '') < from) return;
        if (['unwell', 'offered', 'needs_call'].includes(f.status)) groups.unwell.push(f);
        else if (f.status === 'better') groups.better.push(f);
        else if (f.status === 'booked') groups.booked.push(f);
        else if (f.status === 'sent') groups.waiting.push(f);
      });
      Object.values(groups).forEach((g) => g.sort((a, b) => String(b.visitDate).localeCompare(String(a.visitDate))));
      onChange(groups);
    },
    (err) => {
      console.warn('[followUps] listener error (rules?)', err?.message);
      onChange(null);
    },
  );
}
