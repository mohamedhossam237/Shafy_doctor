'use client';
import * as React from 'react';
import { Box, Paper, Stack, Typography } from '@mui/material';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { collectedAmount, toYMD } from '@/lib/clinic/queue';

// Written by the assistant app's Expenses screen (collection `expenses`).
const EXPENSE_CATEGORIES = {
  supplies: { ar: 'مستلزمات', en: 'Supplies' },
  salaries: { ar: 'مرتبات', en: 'Salaries' },
  rent: { ar: 'إيجار', en: 'Rent' },
  utilities: { ar: 'كهرباء ومياه', en: 'Utilities' },
  maintenance: { ar: 'صيانة', en: 'Maintenance' },
  hospitality: { ar: 'ضيافة', en: 'Hospitality' },
  other: { ar: 'أخرى', en: 'Other' },
};

/**
 * Collected (or expected) income − clinic expenses = net, for the selected period.
 * `appointments` are rows with `_dt`; `start`/`end` bound the period; `expected` is the page's revenue figure.
 */
export default function NetAfterExpensesCard({ doctorUid, appointments = [], start, end, expected = 0, isArabic = true }) {
  const [expenses, setExpenses] = React.useState([]);
  const t = (ar, en) => (isArabic ? ar : en);

  React.useEffect(() => {
    if (!doctorUid) return;
    let cancelled = false;
    // Filtered by period in memory: no index needed.
    getDocs(query(collection(db, 'expenses'), where('doctorUid', '==', doctorUid)))
      .then((snap) => { if (!cancelled) setExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); })
      .catch((e) => { console.warn('Expenses fetch failed:', e?.message); if (!cancelled) setExpenses([]); });
    return () => { cancelled = true; };
  }, [doctorUid]);

  const startYMD = start ? toYMD(start) : '0000-00-00';
  const endYMD = end ? toYMD(end) : '9999-12-31';

  const periodExpenses = expenses.filter((e) => String(e.date || '') >= startYMD && String(e.date || '') <= endYMD);
  const spent = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const periodRows = appointments.filter((r) => r._dt && (!start || r._dt >= start) && (!end || r._dt <= end));
  const tracksPayment = periodRows.some((r) => r.paymentStatus);
  const collected = periodRows.reduce((sum, r) => sum + collectedAmount(r), 0);
  const income = tracksPayment ? collected : expected;
  const net = income - spent;
  const byCategory = Object.entries(periodExpenses.reduce((acc, e) => {
    const k = EXPENSE_CATEGORIES[e.category] ? e.category : 'other';
    acc[k] = (acc[k] || 0) + (Number(e.amount) || 0);
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]);

  const fmt = (n) => Math.round(n).toLocaleString(isArabic ? 'ar-EG' : 'en-US');

  return (
    <Paper variant="outlined" sx={{ p: 3, mb: 3, borderRadius: 3 }} dir={isArabic ? 'rtl' : 'ltr'}>
      <Typography fontWeight={900} sx={{ mb: 2 }}>{t('الصافي بعد المصاريف', 'Net after expenses')}</Typography>
      <Stack direction="row" alignItems="center" justifyContent="space-around" sx={{ textAlign: 'center' }}>
        <Box>
          <Typography fontWeight={900} fontSize={20} sx={{ color: '#059669' }}>{fmt(income)}</Typography>
          <Typography variant="caption" fontWeight={700} color="text.secondary">{tracksPayment ? t('المحصّل فعلاً', 'Actually collected') : t('الإيرادات', 'Revenue')}</Typography>
        </Box>
        <Typography fontWeight={900} fontSize={22} color="text.disabled">−</Typography>
        <Box>
          <Typography fontWeight={900} fontSize={20} sx={{ color: '#dc2626' }}>{fmt(spent)}</Typography>
          <Typography variant="caption" fontWeight={700} color="text.secondary">{t('المصاريف', 'Expenses')}</Typography>
        </Box>
        <Typography fontWeight={900} fontSize={22} color="text.disabled">=</Typography>
        <Box>
          <Typography fontWeight={900} fontSize={26} sx={{ color: net < 0 ? '#dc2626' : '#2563eb' }}>{fmt(net)}</Typography>
          <Typography variant="caption" fontWeight={700} color="text.secondary">{t('الصافي', 'Net')}</Typography>
        </Box>
      </Stack>

      {tracksPayment && Math.round(collected) !== Math.round(expected) ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          {t(
            `المحصّل = المواعيد اللي المساعد علّمها "اتدفع". المتوقع للفترة ${fmt(expected)} ج.م`,
            `Collected = appointments the assistant marked as paid. Expected for the period: ${fmt(expected)} EGP`,
          )}
        </Typography>
      ) : null}

      {byCategory.length > 0 ? (
        <Stack spacing={1} sx={{ mt: 2 }}>
          {byCategory.map(([k, v]) => (
            <Stack key={k} direction="row" alignItems="center" spacing={1.5}>
              <Typography sx={{ width: 100 }} fontWeight={800} fontSize={13}>{isArabic ? EXPENSE_CATEGORIES[k].ar : EXPENSE_CATEGORIES[k].en}</Typography>
              <Box sx={{ flex: 1, height: 8, bgcolor: '#f1f5f9', borderRadius: 1, overflow: 'hidden' }}>
                <Box sx={{ width: `${Math.round((v / (spent || 1)) * 100)}%`, height: '100%', bgcolor: '#f87171', borderRadius: 1 }} />
              </Box>
              <Typography sx={{ width: 100, textAlign: 'end' }} fontWeight={800} fontSize={13} color="#dc2626">
                {fmt(v)} {t('ج.م', 'EGP')}
              </Typography>
            </Stack>
          ))}
        </Stack>
      ) : (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          {t('مفيش مصاريف متسجلة للفترة دي. المساعد بيسجلها من تطبيقه.', 'No expenses recorded for this period. The assistant records them in their app.')}
        </Typography>
      )}
    </Paper>
  );
}
