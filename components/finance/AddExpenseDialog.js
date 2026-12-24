import * as React from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormHelperText, MenuItem,
  Select, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { collection, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { addDoc, isDesktopApp } from '@/lib/offlineFirestore';
import { buildExpense, cairoToday } from '@/lib/finance/expense';
import { FINANCE_EXPENSE_CATEGORIES } from '@/mobile_app/src/lib/financeReport';

const GENERAL = 'general';

function Field({ id, label, error, children }) {
  return (
    <Box>
      <Typography component="label" id={id + '-label'} htmlFor={id} variant="body2" fontWeight={700} sx={{ display: 'block', mb: 0.75 }}>{label}</Typography>
      {children}
      {error && <FormHelperText error id={id + '-error'} sx={{ textAlign: 'start' }}>{error}</FormHelperText>}
    </Box>
  );
}

/** Mounted only while open, so every expense starts from an empty form. */
export default function AddExpenseDialog({ clinics, clinic, doctorUid, arabic, onClose, onSaved }) {
  const t = (ar, en) => (arabic ? ar : en);
  const today = cairoToday();
  const [amount, setAmount] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [date, setDate] = React.useState(today);
  const [place, setPlace] = React.useState(() => (clinics.some(({ id }) => id === clinic) ? 'clinic:' + clinic
    : clinics.length === 1 ? 'clinic:' + clinics[0].id : clinics.length ? '' : GENERAL));
  const [note, setNote] = React.useState('');
  const [errors, setErrors] = React.useState([]);
  const [saving, setSaving] = React.useState(false);
  const [failure, setFailure] = React.useState('');
  const messages = {
    amount: t('اكتب مبلغ أكبر من صفر، زي 250 أو 1,500.', 'Enter an amount above zero, such as 250 or 1,500.'),
    category: t('اختار نوع المصروف.', 'Choose a category.'),
    date: t('اختار تاريخ النهارده أو قبله.', 'Choose today or an earlier date.'),
    clinic: t('اختار العيادة.', 'Choose a clinic.'),
  };
  const error = (name) => (errors.includes(name) ? messages[name] : '');

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    const clinicId = place === GENERAL ? null : place ? place.slice(7) : undefined;
    const built = buildExpense({ amount, category, date, clinicId, note }, { doctorUid });
    setErrors(built.errors);
    setFailure('');
    if (!built.record) return;
    // On the web an offline save would wait silently for the connection.
    if (!navigator.onLine && !isDesktopApp()) {
      setFailure(t('مفيش إنترنت. المصروف لسه متسجلش.', 'No internet connection. The expense was not saved.'));
      return;
    }
    setSaving(true);
    try {
      const ref = await addDoc(collection(db, 'expenses'), { ...built.record, createdAt: serverTimestamp() });
      onSaved({ ...built.row, id: ref.id });
    } catch (reason) {
      console.error('Expense save failed:', reason?.code || reason);
      setFailure(reason?.code === 'permission-denied'
        ? t('حسابك مش مسموح له يسجّل مصروفات. المصروف متسجلش.', 'Your account is not allowed to record expenses. It was not saved.')
        : t('المصروف متسجلش. جرّب تاني.', 'The expense was not saved. Try again.'));
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" dir={arabic ? 'rtl' : 'ltr'} aria-labelledby="add-expense-title"
      slotProps={{ paper: { component: 'form', onSubmit: save, noValidate: true, sx: { borderRadius: '20px' } } }}>
      <DialogTitle id="add-expense-title" sx={{ fontWeight: 900 }}>{t('تسجيل مصروف', 'Record an expense')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.25}>
          <Field id="expense-amount" label={t('المبلغ (ج.م)', 'Amount (EGP)')} error={error('amount')}>
            <TextField id="expense-amount" autoFocus fullWidth size="small" autoComplete="off" value={amount} error={Boolean(error('amount'))}
              onChange={(event) => setAmount(event.target.value)}
              slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-describedby': error('amount') ? 'expense-amount-error' : undefined } }} />
          </Field>
          <Field id="expense-category" label={t('النوع', 'Category')} error={error('category')}>
            <ToggleButtonGroup id="expense-category" size="small" color="primary" exclusive value={category} aria-labelledby="expense-category-label"
              onChange={(_, value) => { if (value) setCategory(value); }}
              sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, '& .MuiToggleButtonGroup-grouped': { border: '1px solid', borderColor: 'divider', borderRadius: '10px', margin: 0, px: 1.5 } }}>
              {Object.entries(FINANCE_EXPENSE_CATEGORIES).map(([key, labels]) => <ToggleButton key={key} value={key}>{labels[arabic ? 0 : 1]}</ToggleButton>)}
            </ToggleButtonGroup>
          </Field>
          <Field id="expense-date" label={t('التاريخ', 'Date')} error={error('date')}>
            <TextField id="expense-date" type="date" fullWidth size="small" value={date} error={Boolean(error('date'))}
              onChange={(event) => setDate(event.target.value)} slotProps={{ htmlInput: { max: today } }} />
          </Field>
          {clinics.length > 0 && (
            <Field id="expense-clinic" label={t('العيادة', 'Clinic')} error={error('clinic')}>
              <Select id="expense-clinic" labelId="expense-clinic-label" fullWidth size="small" displayEmpty value={place} error={Boolean(error('clinic'))}
                onChange={(event) => setPlace(event.target.value)}>
                <MenuItem value="" disabled>{t('اختار العيادة', 'Choose a clinic')}</MenuItem>
                {clinics.map(({ id, label }) => <MenuItem key={id} value={'clinic:' + id}>{label}</MenuItem>)}
                <MenuItem value={GENERAL}>{t('مصروف عام مش تابع لعيادة', 'General, not for one clinic')}</MenuItem>
              </Select>
            </Field>
          )}
          <Field id="expense-note" label={t('ملاحظة (اختياري)', 'Note (optional)')}>
            <TextField id="expense-note" fullWidth size="small" value={note} onChange={(event) => setNote(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 300 } }} />
          </Field>
          {failure && <Alert severity="error">{failure}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button onClick={onClose} disabled={saving}>{t('إلغاء', 'Cancel')}</Button>
        <Button type="submit" variant="contained" disabled={saving}>{saving ? t('جاري التسجيل…', 'Saving…') : t('تسجيل المصروف', 'Save expense')}</Button>
      </DialogActions>
    </Dialog>
  );
}
