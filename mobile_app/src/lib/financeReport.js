const egyptDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export const FINANCE_PERIODS = [
  [1, 'اليوم', 'Today'], [7, '٧ أيام', '7 days'], [30, '٣٠ يومًا', '30 days'],
  [90, '٩٠ يومًا', '90 days'], [365, 'سنة', '365 days'],
];
export const FINANCE_SECTIONS = ['overview', 'appointments', 'expenses', 'dental', 'ledger'];

export const FINANCE_EXPENSE_CATEGORIES = {
  supplies: ['مستلزمات', 'Supplies'], salaries: ['مرتبات', 'Salaries'],
  rent: ['إيجار', 'Rent'], utilities: ['كهرباء ومياه', 'Utilities'],
  maintenance: ['صيانة', 'Maintenance'], hospitality: ['ضيافة', 'Hospitality'],
  other: ['أخرى', 'Other'],
};
const dentalTypes = {
  plans: ['تقديرات خطط العلاج', 'Treatment plan estimates'],
  payments: ['دفعات خطط العلاج', 'Treatment plan payments'],
  performed: ['رسوم الإجراءات المنفذة', 'Fees for performed procedures'],
};
const dentalStatuses = {
  proposed: ['مقترحة', 'Proposed'], accepted: ['موافق عليها', 'Accepted'],
  'in progress': ['جارية', 'In progress'], completed: ['مكتملة', 'Completed'],
  declined: ['مرفوضة', 'Declined'],
};
const paymentMethods = {
  cash: ['نقدي', 'Cash'], card: ['بطاقة', 'Card'], transfer: ['تحويل أو محفظة', 'Transfer or wallet'],
  instapay: ['InstaPay', 'InstaPay'],
};

function dateKey(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
  }
  const date = value?.toDate?.() ?? (typeof value?.seconds === 'number'
    ? new Date(value.seconds * 1000)
    : typeof value === 'string' || value instanceof Date ? new Date(value) : null);
  if (!date || !Number.isFinite(date.getTime())) return '';
  const parts = Object.fromEntries(egyptDate.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return [parts.year, parts.month, parts.day].join('-');
}

const dayNumber = (key) => Date.parse(key + 'T00:00:00Z') / 86400000;
const dayKey = (day) => new Date(day * 86400000).toISOString().slice(0, 10);

function piasters(...values) {
  for (const value of values) {
    if ((typeof value !== 'number' && typeof value !== 'string') || !String(value).trim()) continue;
    const amount = Math.round(Number(value) * 100);
    if (Number.isSafeInteger(amount) && amount >= 0) return amount;
  }
  return null;
}

function feesOf(row) {
  const bill = row.billing || row.bill;
  const total = piasters(row.totalAmount, row.totalCost, bill?.total);
  if (total !== null) return total;
  const base = piasters(row.doctorPrice, row.basePrice, row.fees, row.fee, row.price,
    row.visitFee, row.checkupFee, bill?.appointmentFee, bill?.appointment, bill?.consultation, bill?.consult, row.amount);
  const extras = extrasOf(row);
  return base === null && !extras ? null : (base ?? 0) + extras;
}

function extrasOf(row) {
  const itemized = Array.isArray(row.extraFees)
    ? row.extraFees.reduce((total, fee) => total + (piasters(fee?.amount) ?? 0), 0)
    : piasters(row.extraFees);
  return piasters(row.additionalFees, row.extraCost) ?? itemized ?? 0;
}

const labelOf = (labels, arabic) => labels[arabic ? 0 : 1];

function serviceOf(row, arabic) {
  if (typeof row.procedure === 'string' && row.procedure.trim()) return row.procedure.trim();
  const type = String(row.bookingType || row.appointmentType || row.type || row.service || '')
    .toLowerCase().replace(/[^a-z]/g, '');
  if (/follow|reexam|return/.test(type)) return labelOf(['متابعة', 'Follow-up'], arabic);
  return labelOf(['كشف', 'Checkup'], arabic);
}

export function prepareFinanceData(appointments, expenses, clinics, dental = []) {
  const names = new Map((Array.isArray(clinics) ? clinics : []).filter((clinic) => clinic?.id)
    .map((clinic) => [String(clinic.id), [clinic.name_ar || clinic.name || clinic.name_en, clinic.name_en || clinic.name || clinic.name_ar]]));
  const appointmentRows = appointments.map((row) => {
    const date = dateKey(row.date) || dateKey(row.appointmentDate) || dateKey(row.queueDayKey);
    const paidAt = dateKey(row.paidAt);
    const amount = feesOf(row);
    const payment = String(row.paymentStatus || '').trim().toLowerCase().replace(/[ -]/g, '_');
    const status = String(row.status || '').trim().toLowerCase().replace(/[ -]/g, '_');
    const paid = payment === 'paid';
    const partial = payment === 'partial' || payment === 'partially_paid';
    const received = paid || partial ? piasters(row.paidAmount) : 0;
    const inactive = ['no_show', 'noshow', 'missed', 'absent'].includes(status) ? 'noShow'
      : ['cancel', 'cancelled', 'canceled', 'rejected'].includes(status) ? 'cancelled' : null;
    const attended = row.queueStatus === 'done' || row.queueStatus === 'in_room'
      || ['complete', 'completed', 'done', 'finished', 'attended', 'arrived'].includes(status);
    return {
      id: row.id, clinic: row.clinicId == null ? '' : String(row.clinicId),
      date, paidAt,
      amount, received, extras: extrasOf(row), attended, inactive,
      paymentReview: (paid || partial) && (received === null || (!paidAt && received > 0)),
      tracked: paid || partial || payment === 'unpaid',
      service: [serviceOf(row, true), serviceOf(row, false)],
      name: row.patientName || '',
      patientId: row.patientId || row.patientUid || row.patientUID || row.patientID || '',
    };
  });
  const expenseRows = expenses.map((row) => ({
    id: row.id,
    date: dateKey(row.date),
    clinic: row.clinicId == null ? '' : String(row.clinicId),
    amount: piasters(row.amount),
    category: Object.hasOwn(FINANCE_EXPENSE_CATEGORIES, row.category) ? row.category : 'other',
    note: typeof row.note === 'string' ? row.note : '',
  }));
  const appointmentClinics = new Map(appointmentRows.map(({ id, clinic }) => [id, clinic]));
  const dentalRows = dental.filter((row) => Object.hasOwn(dentalTypes, row.kind)).map((row) => {
    const type = row.kind;
    const fee = piasters(row.fee);
    return {
      id: row.id, appointmentId: row.appointmentId, patientId: row.patientID,
      name: row.patientName || '',
      clinic: String(row.clinicId ?? appointmentClinics.get(row.appointmentId) ?? ''),
      recordedAt: dateKey(row.createdAt),
      date: type === 'payments' ? dateKey(row.date)
        : (type === 'plans' ? dateKey(row.createdAt) : dateKey(row.date)) || dateKey(row.createdAt),
      value: type === 'plans' ? piasters(row.estimate) : type === 'payments' ? piasters(row.amount)
        : fee === null ? null : piasters(fee / 100 * (Number(row.quantity) > 0 ? Number(row.quantity) : 1)),
      type, status: row.status, method: row.method, procedure: row.procedure,
    };
  });
  return { appointments: appointmentRows, expenses: expenseRows, dental: dentalRows, clinicNames: names };
}

export function clinicOptions(data, arabic) {
  const ids = new Set([...data.clinicNames.keys(),
    ...data.appointments.map((row) => row.clinic), ...data.expenses.map((row) => row.clinic),
    ...data.dental.map((row) => row.clinic)]);
  return Array.from(ids, (id) => ({
    id,
    label: id === 'online_consultation' ? labelOf(['استشارة أونلاين', 'Online consultation'], arabic)
      : data.clinicNames.get(id)?.[arabic ? 0 : 1] || id || labelOf(['بدون عيادة محددة', 'No clinic assigned'], arabic),
  })).sort((a, b) => a.label.localeCompare(b.label));
}

export function financeCustomRange(from, through, now = new Date()) {
  const start = dateKey(from);
  const finish = dateKey(through);
  return start === from && finish === through && start && finish && start <= finish && finish <= dateKey(now)
    ? { days: dayNumber(finish) - dayNumber(start) + 1, through: finish } : null;
}

export function buildFinanceReport(data, { days, through, clinic = null, arabic = true, now = new Date() }) {
  const today = dateKey(now);
  const endDate = through || today;
  const end = dayNumber(endDate);
  const start = end - days + 1;
  const startDate = dayKey(start);
  const priorStart = dayKey(start - days);
  const step = Math.ceil(days / 14);
  const trend = Array.from({ length: Math.ceil(days / step) }, (_, index) => ({
    date: dayKey(start + index * step),
    endDate: dayKey(Math.min(end, start + (index + 1) * step - 1)),
    collected: 0,
    spent: 0,
  }));
  const summary = {
    booked: 0, collected: 0, priorCollected: 0, outstanding: 0, extraFees: 0,
    untrackedCount: 0, untrackedAmount: 0, unpricedCount: 0, paymentReviewCount: 0, spent: 0, hasRecords: false,
    visits: 0, attended: 0, cancelled: 0, noShow: 0, cancelledFees: 0, noShowFees: 0,
    attendedAmount: 0, attendedPriced: 0, dueAmount: 0,
  };
  const entries = [];
  const aging = [0, 0, 0, 0];
  const byService = new Map();
  const byExpense = new Map();
  const byClinic = new Map();
  const clinicTotals = (id) => {
    if (!byClinic.has(id)) byClinic.set(id, { id, collected: 0, spent: 0, outstanding: 0 });
    return byClinic.get(id);
  };
  const serviceTotals = (label) => {
    if (!byService.has(label)) byService.set(label, { label, booked: 0, collected: 0, visits: 0 });
    return byService.get(label);
  };
  const withinPeriod = (date) => date >= startDate && date <= endDate;
  const bucket = (date) => trend[Math.floor((dayNumber(date) - start) / step)];
  const matchesClinic = (row) => clinic === null || row.clinic === clinic;

  for (const row of data.appointments) {
    if (!matchesClinic(row)) continue;
    const service = labelOf(row.service, arabic);
    if (withinPeriod(row.date)) {
      summary.hasRecords = true;
      if (row.inactive) {
        summary[row.inactive]++;
        summary[row.inactive + 'Fees'] += row.amount ?? 0;
        entries.push({ ...row, kind: row.inactive, value: row.amount, service });
      } else {
        const totals = serviceTotals(service);
        clinicTotals(row.clinic);
        totals.booked += row.amount ?? 0;
        totals.visits++;
        summary.visits++;
        summary.booked += row.amount ?? 0;
        summary.extraFees += row.extras;
        if (row.amount === null) summary.unpricedCount++;
        if (row.attended) {
          summary.attended++;
          if (row.amount !== null) {
            summary.attendedAmount += row.amount;
            summary.attendedPriced++;
            // Visits whose payment is actually known: the base for the collection rate.
            if (row.tracked && row.received !== null) summary.dueAmount += row.amount;
          }
          const balance = row.received === null ? 0 : Math.max(0, (row.amount ?? 0) - row.received);
          if (!row.tracked) {
            summary.untrackedAmount += row.amount ?? 0;
            summary.untrackedCount++;
            entries.push({ ...row, kind: 'untracked', value: row.amount, service });
          } else if (balance > 0) {
            const age = dayNumber(today) - dayNumber(row.date);
            aging[age <= 7 ? 0 : age <= 30 ? 1 : age <= 90 ? 2 : 3] += balance;
            summary.outstanding += balance;
            clinicTotals(row.clinic).outstanding += balance;
            entries.push({ ...row, kind: 'outstanding', value: balance, service });
          }
        }
      }
    }
    const reviewDate = row.paidAt || row.date;
    if (row.paymentReview && (!reviewDate || withinPeriod(reviewDate))) {
      summary.hasRecords = true;
      summary.paymentReviewCount++;
      entries.push({ ...row, kind: 'paymentReview', date: reviewDate, value: row.received, service });
    }
    if (!row.received || !row.paidAt) continue;
    if (withinPeriod(row.paidAt)) {
      summary.hasRecords = true;
      summary.collected += row.received;
      bucket(row.paidAt).collected += row.received;
      serviceTotals(service).collected += row.received;
      clinicTotals(row.clinic).collected += row.received;
      entries.push({ ...row, kind: 'collected', date: row.paidAt, value: row.received, service });
    } else if (row.paidAt >= priorStart && row.paidAt < startDate) {
      summary.priorCollected += row.received;
    }
  }

  for (const row of data.expenses) {
    if (!matchesClinic(row) || !withinPeriod(row.date) || row.amount === null) continue;
    summary.hasRecords = true;
    summary.spent += row.amount;
    clinicTotals(row.clinic).spent += row.amount;
    bucket(row.date).spent += row.amount;
    const category = labelOf(FINANCE_EXPENSE_CATEGORIES[row.category], arabic);
    byExpense.set(category, (byExpense.get(category) ?? 0) + row.amount);
    entries.push({ ...row, kind: 'expense', value: row.amount, service: category });
  }

  const dental = new Map();
  for (const row of data.dental) {
    if (!matchesClinic(row)) continue;
    const name = labelOf(dentalTypes[row.type], arabic);
    if (row.type === 'payments' && (!row.date || row.value === null)) {
      const date = row.date || row.recordedAt;
      if (!date || withinPeriod(date)) {
        summary.hasRecords = true;
        summary.paymentReviewCount++;
        entries.push({ ...row, kind: 'paymentReview', date, paidAt: row.date, received: row.value, service: name });
      }
      continue;
    }
    if (!withinPeriod(row.date) || row.value === null) continue;
    const detail = row.type === 'plans' ? dentalStatuses[row.status]
      : row.type === 'payments' ? paymentMethods[row.method] : null;
    const label = detail ? name + ' · ' + labelOf(detail, arabic) : name;
    dental.set(label, (dental.get(label) ?? 0) + row.value);
    summary.hasRecords = true;
    entries.push({ ...row, kind: 'dental', service: row.procedure || label });
  }

  const descending = (groups) => Array.from(groups).sort((a, b) => b[1] - a[1]);
  entries.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return {
    ...summary, startDate, endDate, trend, entries, net: summary.collected - summary.spent,
    aging, expenseCategories: descending(byExpense), dental: descending(dental),
    services: Array.from(byService.values()).sort((a, b) => b.collected - a.collected || b.booked - a.booked),
    clinics: Array.from(byClinic.values()).sort((a, b) => b.collected - a.collected || b.spent - a.spent),
  };
}

export const financeMoney = (amount, arabic) => amount == null ? '—' :
  new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG', {
    style: 'currency', currency: 'EGP', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(amount / 100);

export const financeDay = (value, arabic, year = false) => new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en-GB', {
  day: 'numeric', month: 'short', ...(year && { year: 'numeric' }), timeZone: 'UTC',
}).format(new Date(value + 'T00:00:00Z'));

export const FINANCE_ENTRY_TYPES = {
  collected: ['تحصيل', 'Collection'], outstanding: ['متبقي', 'Outstanding'],
  untracked: ['دفع غير مسجل', 'Payment unknown'], expense: ['مصروف', 'Expense'],
  paymentReview: ['دفعة تحتاج مراجعة', 'Payment needs review'],
  cancelled: ['ملغي', 'Cancelled'], noShow: ['غياب', 'No-show'],
  dental: ['حساب أسنان', 'Dental account'],
};

export const financeCopy = (arabic) => Object.fromEntries(Object.entries({
  title: ['التقارير المالية', 'Financial reports'],
  subtitle: ['تابع التحصيل والمصروفات والمبالغ المتبقية لكل عيادة.', 'Review collections, expenses, and balances across your clinics.'],
  collected: ['تحصيل المواعيد المسجّل', 'Recorded appointment collections'],
  spent: ['المصروفات المسجّلة', 'Recorded expenses'],
  net: ['صافي تحصيل المواعيد بعد المصروفات', 'Appointment collections less expenses'],
  outstanding: ['متبقي على زيارات حضرها المريض', 'Outstanding for attended visits'],
  booked: ['قيمة المواعيد في الفترة', 'Booked fees in period'],
  extraFees: ['الرسوم الإضافية ضمن قيمة المواعيد', 'Extra fees included in booked fees'],
  untracked: ['زيارات بدون حالة دفع', 'Visits with unknown payment status'],
  unpriced: ['مواعيد بدون رسوم مسجّلة', 'Appointments missing fees'],
  paymentReview: ['دفعات تحتاج مراجعة', 'Payments needing review'],
  paymentReviewNote: ['يتطلب إدراج الدفعة في التحصيل تسجيل المبلغ وتاريخ الدفع.', 'Collections require a recorded payment amount and date.'],
  missingPaymentDate: ['تاريخ الدفع غير مسجّل', 'Payment date missing'],
  missingPaymentAmount: ['مبلغ الدفع غير مسجّل', 'Payment amount missing'],
  unavailable: ['تعذّر تحميل المصروفات. الصافي غير متاح.', 'Expenses could not be loaded. Net cash flow is unavailable.'],
  coverage: ['التحصيل حسب تاريخ الدفع المسجّل في Firebase. المبالغ المتبقية حسب تاريخ الزيارة.', 'Collections use the payment date recorded in Firebase. Balances use the visit date.'],
  period: ['الفترة', 'Period'],
  custom: ['فترة مخصّصة', 'Custom dates'],
  from: ['من (YYYY-MM-DD)', 'From (YYYY-MM-DD)'],
  through: ['إلى (YYYY-MM-DD)', 'Through (YYYY-MM-DD)'],
  apply: ['عرض الفترة', 'Apply dates'],
  invalidDates: ['أدخل تاريخين صحيحين ينتهيان اليوم أو قبله.', 'Enter a valid date range ending today or earlier.'],
  clinic: ['العيادة', 'Clinic'],
  allClinics: ['كل العيادات', 'All clinics'],
  refresh: ['تحديث', 'Refresh'],
  retry: ['إعادة المحاولة', 'Retry'],
  loadError: ['تعذّر تحميل التقرير المالي.', 'The financial report could not be loaded.'],
  trend: ['حركة التحصيل والمصروفات', 'Collections and expenses over time'],
  services: ['الحجوزات والتحصيل حسب الخدمة', 'Bookings and collections by service'],
  categories: ['المصروفات حسب الفئة', 'Expenses by category'],
  operations: ['الأثر المالي للمواعيد', 'Financial impact of appointments'],
  visits: ['المواعيد النشطة', 'Active bookings'],
  attended: ['زيارات حضرها المريض', 'Attended visits'],
  cancelledFees: ['رسوم المواعيد الملغاة', 'Fees on cancelled bookings'],
  noShowFees: ['رسوم مواعيد الغياب', 'Fees on no-shows'],
  aging: ['المبالغ المتبقية حسب عمر الزيارة', 'Outstanding balances by visit age'],
  agingNote: ['عمر الزيارة حتى اليوم، والأرصدة حسب حالة الدفع الحالية.', 'Visit age as of today. Balances reflect current payment status.'],
  branches: ['مقارنة العيادات', 'Clinic comparison'],
  dental: ['حسابات علاج الأسنان', 'Dental treatment accounts'],
  dentalNote: ['تقديرات الخطط بتاريخ إنشائها، والدفعات والإجراءات بالتاريخ المسجّل في ملف الأسنان. تُراجع دفعات الخطط مع مدفوعات المواعيد بالرجوع للسجلين.', 'Estimates use the plan creation date. Payments and procedures use the recorded dental chart date. Review plan payments alongside appointment collections to reconcile the two records.'],
  dentalUnavailable: ['تعذّر تحميل حسابات علاج الأسنان.', 'Dental treatment accounts could not be loaded.'],
  ledger: ['سجل العمليات', 'Activity ledger'],
  overview: ['نظرة عامة', 'Overview'],
  appointments: ['المواعيد والمستحقات', 'Visits and balances'],
  expenses: ['المصروفات', 'Expenses'],
  noExpenses: ['لا توجد مصروفات مسجّلة لهذه الفترة.', 'No expenses are recorded for this period.'],
  all: ['الكل', 'All'],
  noEntries: ['لا توجد عمليات بهذا الفلتر.', 'No activity matches this filter.'],
  empty: ['لا توجد سجلات مالية للعيادة والفترة المحددتين.', 'No financial records for the selected clinic and period.'],
  previous: ['الفترة السابقة', 'Previous period'],
  more: ['عرض المزيد', 'Show more'],
}).map(([key, labels]) => [key, labelOf(labels, arabic)]));

export function financeOperations(report, copy, arabic) {
  const count = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-EG');
  const amount = (value) => financeMoney(value, arabic);
  return [
    [copy.visits, count.format(report.visits)],
    [copy.attended, count.format(report.attended)],
    [copy.booked, amount(report.booked)],
    [copy.extraFees, amount(report.extraFees)],
    [copy.cancelledFees, amount(report.cancelledFees) + ' · ' + count.format(report.cancelled)],
    [copy.noShowFees, amount(report.noShowFees) + ' · ' + count.format(report.noShow)],
    [copy.untracked, amount(report.untrackedAmount) + ' · ' + count.format(report.untrackedCount)],
    [copy.paymentReview, count.format(report.paymentReviewCount)],
  ];
}

export function financeAgingRows(report, arabic) {
  const buckets = [['٠–٧ أيام', '0–7 days'], ['٨–٣٠ يومًا', '8–30 days'],
    ['٣١–٩٠ يومًا', '31–90 days'], ['أكثر من ٩٠ يومًا', 'Over 90 days']];
  return buckets.map((label, index) => [labelOf(label, arabic), report.aging[index]]);
}

// Two years keeps the "365-day view + previous 365-day comparison" exact while
// still avoiding a full-history scan for long-running clinics.
export const FINANCE_LOOKBACK_DAYS = 730;

const ymdDaysAgo = (days) => dateKey(new Date(Date.now() - days * 86400000));

// Firestore reports a missing composite index as failed-precondition.
const isIndexError = (error) => error?.code === 'failed-precondition'
  || /requires an index|create.*index/i.test(String(error?.message || ''));

// Pass the host SDK so each app uses its own Firebase instance and version.
//
// Reads are cache-aware (`getDocs`): when the persistent Firestore cache
// already holds the records the SDK answers from IndexedDB in a few
// milliseconds. Records are also limited to a rolling window (default two
// years) so the first visit no longer streams the clinic's whole history.
// Pass `{ serverFirst: true }` (Refresh) to force a server read, and
// `{ lookbackDays: 0 }` to load all history.
export async function loadFinanceData(
  db,
  doctorUid,
  { collection, doc, getDoc, getDocFromServer, getDocs, getDocsFromServer, query, where },
  options = {},
) {
  const serverFirst = options.serverFirst === true;
  const lookbackDays = options.lookbackDays === undefined
    ? FINANCE_LOOKBACK_DAYS
    : Math.max(0, Number(options.lookbackDays) || 0);
  const windowStart = lookbackDays > 0 ? ymdDaysAgo(lookbackDays) : null;
  const readRows = serverFirst
    ? getDocsFromServer
    : (getDocs || getDocsFromServer);
  const readDoc = serverFirst
    ? getDocFromServer
    : (getDoc || getDocFromServer);

  // Returns { rows, windowed }. If the composite index for
  // (doctor field + date range) is not deployed, we transparently fall back
  // to the previous unbounded query so nothing breaks.
  const fetchRows = async (name, field, filters = [], windowField = 'date') => {
    const read = async (constraints) => {
      const result = await readRows(query(collection(db, name), ...constraints));
      return result.docs.map((item) => ({ ...item.data(), id: item.id }));
    };
    const base = [where(field, '==', doctorUid), ...filters];
    if (!windowStart || !windowField) return { rows: await read(base), windowed: false };
    try {
      return { rows: await read([...base, where(windowField, '>=', windowStart)]), windowed: true };
    } catch (error) {
      console.warn(
        `[finance] windowed ${name} query unavailable (${error?.code || 'error'}); loading full history instead.`,
        isIndexError(error) ? 'Deploy the composite index to enable the fast path.' : error,
      );
      return { rows: await read(base), windowed: false };
    }
  };

  const [appointmentGroups, expenses, doctor, dental] = await Promise.all([
    Promise.all(['doctorId', 'doctorUID', 'doctorID'].map((field) => fetchRows('appointments', field))),
    fetchRows('expenses', 'doctorUid', [], 'date')
      .then((result) => ({ ...result, available: true }), () => ({ rows: [], available: false, windowed: false })),
    readDoc(doc(db, 'doctors', doctorUid)).then((result) => result.data(), () => null),
    fetchRows('dentalRecords', 'doctorUID', [where('kind', 'in', Object.keys(dentalTypes))], 'createdAt')
      .then((result) => ({ ...result, available: true }), () => ({ rows: [], available: false, windowed: false })),
  ]);

  const unique = [...new Map(appointmentGroups.flatMap((group) => group.rows).map((row) => [row.id, row])).values()];
  const appointmentsWindowed = appointmentGroups.length > 0 && appointmentGroups.every((group) => group.windowed);

  return {
    data: prepareFinanceData(unique, expenses.rows, doctor?.clinics, dental.rows),
    expensesAvailable: expenses.available,
    dentalUnavailable: !dental.available && (doctor?.isDentist || doctor?.practiceType === 'dental'
      || unique.some((row) => row.procedure)),
    windowStart: appointmentsWindowed ? windowStart : null,
    lookbackDays,
  };
}
