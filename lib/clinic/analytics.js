// Pure analytics for the clinic dashboard.
//
// The dashboard used to scan the whole appointment history several times and
// then render nothing with the result. Everything here is computed in a single
// pass over the normalized rows ({ _dt, _status, ...row }) so the page can
// render in one go and stay fast on clinics with years of data.

export const HEAT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
export const RETENTION_DAYS = 180;

const DAY_MS = 86400000;

export function normalizeStatus(status) {
  const s = String(status || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (['complete', 'completed', 'done', 'finished', 'attended', 'arrived', 'served'].includes(s)) return 'completed';
  if (['confirm', 'confirmed', 'approved'].includes(s)) return 'confirmed';
  if (['cancel', 'cancelled', 'canceled', 'rejected'].includes(s)) return 'cancelled';
  if (['no_show', 'noshow', 'missed', 'absent', 'did_not_attend'].includes(s)) return 'no_show';
  if (['pending', 'waiting', 'booked', 'new', 'requested'].includes(s)) return 'pending';
  return s || 'pending';
}

export function appointmentDate(a) {
  if (!a) return null;
  if (a._dt instanceof Date && !Number.isNaN(a._dt.getTime())) return a._dt;
  if (a.appointmentDate) {
    const v = a.appointmentDate;
    const d = v?.toDate ? v.toDate() : (typeof v?.seconds === 'number' ? new Date(v.seconds * 1000) : new Date(v));
    if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
  }
  if (a.date) {
    const [y, m, d] = String(a.date).split('-').map((n) => parseInt(n, 10));
    const [hh = 0, mm = 0] = String(a.time || '00:00').split(':').map((n) => parseInt(n, 10));
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0);
    }
  }
  if (a.createdAt) {
    const v = a.createdAt;
    const d = v?.toDate ? v.toDate() : (typeof v?.seconds === 'number' ? new Date(v.seconds * 1000) : new Date(v));
    if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
  }
  return null;
}

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const amountOf = (row) => num(row?.totalAmount ?? row?.totalCost ?? row?.total ?? 0);
export const receivedOf = (row) => {
  const paidAmount = num(row?.paidAmount);
  if (paidAmount > 0) return paidAmount;
  const payment = String(row?.paymentStatus || '').toLowerCase();
  if (payment.includes('paid') && !payment.includes('unpaid') && !payment.includes('partial')) return amountOf(row);
  return 0;
};
export const balanceOf = (row) => Math.max(0, amountOf(row) - receivedOf(row));

const patientKey = (row) => String(
  row?.patientUID || row?.patientUid || row?.patientId || row?.patientID
  || row?.patientPhone || row?.patientName || `anon-${row?.id || ''}`,
);

const patientName = (row) => row?.patientName || row?.name || '';
const patientPhone = (row) => row?.patientPhone || row?.patientMobile || row?.phone || row?.mobile || '';

const attended = (row, now) => {
  if (row._status === 'completed') return true;
  if (row.queueStatus === 'done') return true;
  if (row._status === 'confirmed') {
    const dt = appointmentDate(row);
    return !!dt && dt.getTime() < now.getTime();
  }
  return false;
};

const missed = (row, now) => {
  if (row._status === 'cancelled' || row._status === 'no_show') return true;
  if (row._status === 'completed' || row._status === 'confirmed') return false;
  const dt = appointmentDate(row);
  return !!dt && dt.getTime() < now.getTime();
};

const inRange = (d, from, to) => !!d && d.getTime() >= from.getTime() && d.getTime() <= to.getTime();

function summarize(rows, now) {
  let completed = 0;
  let miss = 0;
  let collected = 0;
  let booked = 0;
  const patients = new Set();
  for (const row of rows) {
    if (attended(row, now)) {
      completed += 1;
      patients.add(patientKey(row));
    }
    if (missed(row, now)) miss += 1;
    collected += receivedOf(row);
    booked += amountOf(row);
  }
  return {
    total: rows.length,
    completed,
    seen: patients.size,
    missed: miss,
    collected,
    booked,
    avgTicket: rows.length ? booked / rows.length : 0,
  };
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/**
 * @param {Array<object>} input normalized appointments ({ _dt, _status, ...row })
 * @param {{ now?: Date, clinics?: Array<object>, retentionDays?: number, rangeDays?: number }} options
 */
export function buildClinicAnalytics(input = [], options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const retentionDays = Number.isFinite(options.retentionDays) ? options.retentionDays : RETENTION_DAYS;
  const clinicNames = new Map(
    (Array.isArray(options.clinics) ? options.clinics : [])
      .filter((c) => c && (c.id || c.clinicId))
      .map((c) => [String(c.id || c.clinicId), c.name_ar || c.name || c.name_en || '']),
  );

  const rows = (Array.isArray(input) ? input : [])
    .map((row) => ({ ...row, _dt: appointmentDate(row), _status: normalizeStatus(row?._status || row?.status) }))
    .filter((row) => row._dt instanceof Date && !Number.isNaN(row._dt.getTime()));

  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

  const monthRows = rows.filter((r) => inRange(r._dt, monthStart, monthEnd));
  const prevRows = rows.filter((r) => inRange(r._dt, prevMonthStart, prevMonthEnd));
  const month = summarize(monthRows, now);
  const prev = summarize(prevRows, now);

  const growth = (curr, before) => {
    if (!before) return curr > 0 ? 100 : 0;
    return Math.round(((curr - before) / before) * 100);
  };

  // ---- selected window (7 / 30 / 90 / 365 / all) -------------------------
  // One summary + one sparkline series + one previous-period comparison per
  // range, so switching the filter never re-scans rows.
  let earliest = null;
  for (const row of rows) {
    if (!earliest || row._dt < earliest) earliest = row._dt;
  }
  const requestedRange = Number(options.rangeDays);
  const rangeDays = Number.isFinite(requestedRange) && requestedRange > 0 ? Math.floor(requestedRange) : 0;
  const rangeStart = rangeDays
    ? startOfDay(new Date(now.getTime() - (rangeDays - 1) * DAY_MS))
    : startOfDay(earliest || now);
  const rangeRows = rows.filter((r) => r._dt >= rangeStart && r._dt <= todayEnd);
  const range = summarize(rangeRows, now);
  let rangePrev = null;
  let rangeGrowth = null;
  if (rangeDays) {
    const prevEndDate = new Date(rangeStart.getTime() - 1);
    const prevStartDate = startOfDay(new Date(prevEndDate.getTime() - (rangeDays - 1) * DAY_MS));
    rangePrev = summarize(rows.filter((r) => r._dt >= prevStartDate && r._dt <= prevEndDate), now);
    rangeGrowth = {
      total: growth(range.total, rangePrev.total),
      completed: growth(range.completed, rangePrev.completed),
      seen: growth(range.seen, rangePrev.seen),
      collected: growth(range.collected, rangePrev.collected),
      missed: growth(range.missed, rangePrev.missed),
    };
  }
  const spanDays = Math.max(1, Math.round((todayEnd.getTime() - rangeStart.getTime()) / DAY_MS) + 1);
  const seriesStep = Math.max(1, Math.ceil(spanDays / 30));
  const series = [];
  for (let offset = 0; offset < spanDays; offset += seriesStep) {
    const from = new Date(rangeStart.getTime() + offset * DAY_MS);
    const to = new Date(Math.min(todayEnd.getTime(), from.getTime() + (seriesStep - 1) * DAY_MS));
    series.push({ from, to, count: 0, completed: 0, collected: 0 });
  }
  const seriesBucket = (date) => {
    const index = Math.floor((startOfDay(date).getTime() - rangeStart.getTime()) / DAY_MS / seriesStep);
    return series[Math.max(0, Math.min(series.length - 1, index))];
  };
  for (const row of rangeRows) {
    const bucket = seriesBucket(row._dt);
    if (!bucket) continue;
    bucket.count += 1;
    bucket.collected += receivedOf(row);
    if (attended(row, now)) bucket.completed += 1;
  }

  // Booking channels are optional in the schema; fall back to "direct".
  const sourceCounts = new Map();
  for (const row of rangeRows) {
    const label = String(row.source || row.bookingSource || row.channel || row.referral || '').trim() || 'direct';
    sourceCounts.set(label, (sourceCounts.get(label) || 0) + 1);
  }
  const sources = Array.from(sourceCounts, ([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);

  // ---- today -------------------------------------------------------------
  const todayRows = rows
    .filter((r) => inRange(r._dt, todayStart, todayEnd))
    .sort((a, b) => a._dt - b._dt);
  const todaySummary = {
    ...summarize(todayRows, now),
    waiting: todayRows.filter((r) => r.queueStatus === 'waiting' || r.queueStatus === 'in_room').length,
    upcoming: todayRows.filter((r) => r._dt.getTime() >= now.getTime()
      && r._status !== 'cancelled' && r._status !== 'no_show').length,
    rows: todayRows,
  };

  // ---- funnel (this month) ----------------------------------------------
  const confirmedRows = monthRows.filter((r) => ['confirmed', 'completed'].includes(r._status)
    || r.queueStatus === 'done');
  const attendedRows = monthRows.filter((r) => attended(r, now));
  const paidRows = monthRows.filter((r) => receivedOf(r) > 0 || ['paid'].includes(String(r.paymentStatus || '').toLowerCase()));
  const fullyPaidRows = monthRows.filter((r) => amountOf(r) > 0 && receivedOf(r) >= amountOf(r));
  const funnel = {
    booked: month.total,
    confirmed: confirmedRows.length,
    attended: attendedRows.length,
    paid: paidRows.length,
    fullyPaid: fullyPaidRows.length,
  };

  // ---- 30-day trend ------------------------------------------------------
  const trendStart = startOfDay(new Date(now.getTime() - 29 * DAY_MS));
  const trendMap = new Map();
  for (let i = 0; i < 30; i += 1) {
    const d = new Date(trendStart.getTime() + i * DAY_MS);
    trendMap.set(dayKey(d), { key: dayKey(d), date: d, count: 0, collected: 0, completed: 0 });
  }
  for (const row of rows) {
    if (row._dt.getTime() < trendStart.getTime()) continue;
    const bucket = trendMap.get(dayKey(row._dt));
    if (!bucket) continue;
    bucket.count += 1;
    bucket.collected += receivedOf(row);
    if (attended(row, now)) bucket.completed += 1;
  }
  const trend = Array.from(trendMap.values());

  // ---- heatmap (last 90 days) -------------------------------------------
  const heatStart = startOfDay(new Date(now.getTime() - 89 * DAY_MS));
  const matrix = Array.from({ length: 7 }, () => HEAT_HOURS.map(() => 0));
  const dayCounts = Array(7).fill(0);
  const hourCounts = HEAT_HOURS.map(() => 0);
  for (const row of rows) {
    if (row._dt.getTime() < heatStart.getTime()) continue;
    dayCounts[row._dt.getDay()] += 1;
    const hourIndex = HEAT_HOURS.indexOf(row._dt.getHours());
    if (hourIndex >= 0) {
      matrix[row._dt.getDay()][hourIndex] += 1;
      hourCounts[hourIndex] += 1;
    }
  }
  let heatMax = 0;
  for (const line of matrix) for (const cell of line) heatMax = Math.max(heatMax, cell);
  const busiestDayIndex = dayCounts.indexOf(Math.max(...dayCounts));
  const busiestHourIndex = hourCounts.indexOf(Math.max(...hourCounts));

  // ---- status distribution (month) --------------------------------------
  const status = { completed: 0, confirmed: 0, cancelled: 0, no_show: 0, pending: 0 };
  for (const row of monthRows) {
    const key = status[row._status] === undefined ? 'pending' : row._status;
    status[key] += 1;
  }

  // ---- patients ----------------------------------------------------------
  const patientStats = new Map();
  const firstSeen = new Map();
  for (const row of rows) {
    const key = patientKey(row);
    if (!firstSeen.has(key) || row._dt < firstSeen.get(key)) firstSeen.set(key, row._dt);
    if (!patientStats.has(key)) {
      patientStats.set(key, {
        key, name: patientName(row), phone: patientPhone(row),
        visits: 0, collected: 0, lastVisit: null, missed: 0,
      });
    }
    const stat = patientStats.get(key);
    if (patientName(row)) stat.name = patientName(row);
    if (patientPhone(row)) stat.phone = patientPhone(row);
    if (attended(row, now)) {
      stat.visits += 1;
      stat.collected += receivedOf(row);
    }
    if (missed(row, now)) stat.missed += 1;
    stat.lastVisit = !stat.lastVisit || row._dt > stat.lastVisit ? row._dt : stat.lastVisit;
  }

  const topPatients = Array.from(patientStats.values())
    .filter((p) => p.visits > 0)
    .sort((a, b) => b.visits - a.visits || b.collected - a.collected)
    .slice(0, 5);

  // New vs returning for this month: "new" means the patient's first visit in
  // the loaded window falls inside the current month.
  const monthPatients = new Set(monthRows.map(patientKey));
  let newPatients = 0;
  let returningPatients = 0;
  for (const key of monthPatients) {
    const first = firstSeen.get(key);
    if (first && first >= monthStart) newPatients += 1;
    else returningPatients += 1;
  }

  // Same split for the selected window (Growth tab).
  const rangePatients = new Set(rangeRows.map(patientKey));
  let rangeNewPatients = 0;
  let rangeReturningPatients = 0;
  for (const key of rangePatients) {
    const first = firstSeen.get(key);
    if (first && first >= rangeStart) rangeNewPatients += 1;
    else rangeReturningPatients += 1;
  }

  // ---- retention ---------------------------------------------------------
  const lostCutoff = new Date(now.getTime() - retentionDays * DAY_MS);
  const lost = Array.from(patientStats.values())
    .filter((p) => p.visits > 0 && p.lastVisit && p.lastVisit < lostCutoff)
    .sort((a, b) => b.collected - a.collected || a.lastVisit - b.lastVisit);
  const lostValue = lost.reduce((sum, p) => sum + p.collected, 0);

  // ---- no-show risk (next appointments) ---------------------------------
  const historyMisses = new Map();
  for (const row of rows) {
    if (row._status === 'no_show') {
      const key = patientKey(row);
      historyMisses.set(key, (historyMisses.get(key) || 0) + 1);
    }
  }
  const risk = rows
    .filter((r) => r._dt.getTime() >= todayStart.getTime()
      && !['completed', 'cancelled', 'no_show'].includes(r._status))
    .map((r) => {
      const key = patientKey(r);
      const days = Math.ceil((r._dt.getTime() - now.getTime()) / DAY_MS);
      const previousMisses = historyMisses.get(key) || 0;
      const reasons = [];
      let score = 0;
      if (previousMisses > 0) { score += 25 * previousMisses; reasons.push('history'); }
      if (r._status === 'pending') { score += 20; reasons.push('unconfirmed'); }
      if (days > 10) { score += 10; reasons.push('far'); }
      if (amountOf(r) > 0 && receivedOf(r) === 0) { score += 5; reasons.push('unpaid'); }
      return {
        id: r.id, name: patientName(r), phone: patientPhone(r),
        when: r._dt, days, score, reasons,
      };
    })
    .filter((r) => r.score >= 20)
    .sort((a, b) => b.score - a.score || a.when - b.when)
    .slice(0, 8);

  // ---- outstanding ageing -------------------------------------------------
  const agingBuckets = [
    { key: '0_7', days: 7, count: 0, value: 0 },
    { key: '8_30', days: 30, count: 0, value: 0 },
    { key: '31_90', days: 90, count: 0, value: 0 },
    { key: '90_plus', days: Infinity, count: 0, value: 0 },
  ];
  let outstanding = 0;
  for (const row of rows) {
    if (!attended(row, now)) continue;
    const balance = Math.max(0, amountOf(row) - receivedOf(row));
    if (!balance) continue;
    outstanding += balance;
    const age = Math.floor((now.getTime() - row._dt.getTime()) / DAY_MS);
    const bucket = agingBuckets.find((b) => age <= b.days);
    if (bucket) { bucket.count += 1; bucket.value += balance; }
  }

  // ---- providers / services (selected window) -----------------------------
  const clinicStats = new Map();
  for (const row of rangeRows) {
    const id = row.clinicId == null ? '' : String(row.clinicId);
    if (!clinicStats.has(id)) {
      clinicStats.set(id, {
        id, name: clinicNames.get(id) || (id ? id : '—'),
        total: 0, completed: 0, missed: 0, collected: 0,
      });
    }
    const stat = clinicStats.get(id);
    stat.total += 1;
    if (attended(row, now)) stat.completed += 1;
    if (missed(row, now)) stat.missed += 1;
    stat.collected += receivedOf(row);
  }
  const clinics = Array.from(clinicStats.values())
    .map((c) => ({ ...c, rate: pct(c.completed, c.total) }))
    .sort((a, b) => b.total - a.total);

  const serviceStats = new Map();
  for (const row of rangeRows) {
    const label = String(row.procedure || row.service || row.serviceName || '').trim()
      || (['followup', 'follow_up', 'reexam'].includes(String(row.bookingType || row.appointmentType || row.type || '').toLowerCase())
        ? 'followup' : 'checkup');
    if (!serviceStats.has(label)) serviceStats.set(label, { key: label, visits: 0, collected: 0, booked: 0 });
    const stat = serviceStats.get(label);
    stat.visits += 1;
    stat.collected += receivedOf(row);
    stat.booked += amountOf(row);
  }
  const services = Array.from(serviceStats.values())
    .sort((a, b) => b.collected - a.collected || b.visits - a.visits);

  const slowestDayIndex = dayCounts.indexOf(Math.min(...dayCounts));

  return {
    window: { total: rows.length, from: earliest },
    today: todaySummary,
    month,
    prev,
    growth: {
      total: growth(month.total, prev.total),
      completed: growth(month.completed, prev.completed),
      seen: growth(month.seen, prev.seen),
      missed: growth(month.missed, prev.missed),
      collected: growth(month.collected, prev.collected),
    },
    range: {
      days: rangeDays || spanDays,
      from: rangeStart,
      current: range,
      previous: rangePrev,
      growth: rangeGrowth,
      series,
      newPatients: rangeNewPatients,
      returningPatients: rangeReturningPatients,
      sources,
    },
    funnel,
    trend,
    heat: { matrix, max: heatMax, hours: HEAT_HOURS, days: dayCounts },
    status,
    topPatients,
    newPatients,
    returningPatients,
    retention: { lost, lostCount: lost.length, lostValue, days: retentionDays },
    risk,
    aging: agingBuckets,
    outstanding,
    clinics,
    services,
    completionRate: pct(month.completed, month.total),
    missRate: pct(month.missed, month.total),
    busiestDayIndex,
    slowestDayIndex,
    busiestHourIndex,
    busiestHour: HEAT_HOURS[busiestHourIndex],
    bestDayCount: Math.max(...dayCounts),
    worstDayCount: Math.min(...dayCounts),
  };
}
