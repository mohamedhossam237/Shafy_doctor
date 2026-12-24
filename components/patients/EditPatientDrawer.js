'use client';
import * as React from 'react';
import { Alert, Box, Button, Drawer, FormControlLabel, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { splitCsv, toLocalDateTimeInput } from '@/lib/patientPrint';

const TEXT = ['name', 'age', 'gender', 'bloodType', 'phone', 'email', 'address', 'allergies', 'conditions', 'medications', 'maritalStatus',
  'weight', 'height', 'bloodPressure', 'temperature', 'heartRate', 'oxygenSaturation', 'notes', 'financialNotes'];
const FLAGS = ['isDiabetic', 'hadSurgeries', 'isSmoker', 'drinksAlcohol', 'familyHistory', 'isPregnant'];

const valuesOf = (patient) => ({
  ...Object.fromEntries(TEXT.map((key) => [key, patient[key] ?? ''])),
  ...Object.fromEntries(FLAGS.map((key) => [key, Boolean(patient[key])])),
  maritalStatus: String(patient.maritalStatus || '').toLowerCase(),
  lastVisit: toLocalDateTimeInput(patient.lastVisit),
});

const egyptPhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return null;
  return `+${digits.startsWith('20') ? digits : `20${digits}`}`;
};

/** Edits the whole file. Mounted while open; `onSave` gets only the fields that changed, and throws when it fails. */
export default function EditPatientDrawer({ patient, initialTab = 'basics', isArabic, onSave, onClose }) {
  const label = (en, ar) => (isArabic ? ar : en);
  const [initial] = React.useState(() => valuesOf(patient));
  const [values, setValues] = React.useState(initial);
  const [tab, setTab] = React.useState(initialTab);
  const [saving, setSaving] = React.useState(false);
  const [problem, setProblem] = React.useState('');

  const onInput = (field) => (e) => { const { value } = e.target; setValues((prev) => ({ ...prev, [field]: value })); };
  const onToggle = (field) => (e) => { const { checked } = e.target; setValues((prev) => ({ ...prev, [field]: checked })); };

  const save = async () => {
    if (!String(values.name).trim()) { setTab('basics'); setProblem(label('Enter the patient name.', 'اكتب اسم المريض.')); return; }
    const changes = Object.fromEntries(Object.keys(values).filter((key) => values[key] !== initial[key])
      .map((key) => [key, typeof values[key] === 'string' ? values[key].trim() || null : values[key]]));
    if ('age' in changes) changes.age = changes.age !== null && Number.isFinite(Number(changes.age)) ? Number(changes.age) : null;
    if ('phone' in changes) changes.phone = egyptPhone(changes.phone);
    if (!Object.keys(changes).length) { onClose(); return; }
    setSaving(true);
    setProblem('');
    try {
      await onSave(changes);
      onClose();
    } catch (e) {
      console.error('[Patient] save', e);
      setSaving(false);
      setProblem(label('Could not save the changes. Check your connection and try again.', 'ماقدرناش نحفظ التعديلات. اتأكد من النت وجرّب تاني.'));
    }
  };

  return (
    <Drawer
      anchor={isArabic ? 'left' : 'right'}
      open
      onClose={() => !saving && onClose()}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 480, md: 560 },
          borderRadius: { xs: 0, sm: isArabic ? '0 24px 24px 0' : '24px 0 0 24px' },
          bgcolor: '#f8fafc',
          direction: isArabic ? 'rtl' : 'ltr',
          textAlign: isArabic ? 'right' : 'left',
          overflow: 'hidden',
        },
      }}
    >
      <Stack sx={{ height: '100%' }}>
        {/* Gradient Drawer Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0b1936 0%, #15347a 52%, #2563eb 100%)',
            color: '#ffffff',
            padding: '20px 24px 16px',
          }}
        >
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="h6" fontWeight={900}>
                {label('Update Patient Profile', 'إعداد وتحديث ملف المريض')}
              </Typography>
              <Typography variant="caption" sx={{ color: '#dbeafe', fontWeight: 600 }}>
                {patient.name}
              </Typography>
            </Box>
            <Button
              onClick={() => onClose()}
              size="small"
              disabled={saving}
              sx={{ color: '#ffffff', bgcolor: 'rgba(255,255,255,0.14)', borderRadius: '10px', px: 1.5 }}
            >
              {label('Close', 'إغلاق')}
            </Button>
          </Stack>

          {/* 3 Pill Sub-Tabs */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              marginTop: '14px',
              background: 'rgba(255,255,255,0.12)',
              padding: '4px',
              borderRadius: '13px',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            {[
              { id: 'basics', txt: label('1. Basics', '١. الأساسيات') },
              { id: 'medical', txt: label('2. Medical & Vitals', '٢. الطبي والمؤشرات') },
              { id: 'flags', txt: label('3. Flags & Notes', '٣. الأعلام والملاحظات') },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className="shafy-tab-pill"
                style={{
                  flex: 1,
                  justifyContent: 'center',
                  padding: '7px 10px',
                  fontSize: '0.78rem',
                  background: tab === tb.id ? '#ffffff' : 'transparent',
                  color: tab === tb.id ? '#1d4ed8' : '#e2e8f0',
                }}
              >
                {tb.txt}
              </button>
            ))}
          </div>
        </div>

          <Box sx={{ overflowY: 'auto', p: 2.5, flex: 1 }}>
            {tab === 'basics' && (
              <div style={{ background: '#ffffff', padding: '18px', borderRadius: '18px', border: '1px solid #e2e8f0' }}>
                <Stack spacing={2}>
                  <TextField fullWidth label={label('Full Name *', 'الاسم الكامل *')} value={values.name} onChange={onInput('name')} required />
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '0.85fr 1.15fr' }, gap: '12px', alignItems: 'end' }}>
                    <TextField fullWidth label={label('Age', 'العمر')} type="number" value={values.age} onChange={onInput('age')} />
                    <Box>
                      <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 800, display: 'block', mb: 0.75 }}>
                        {label('Gender', 'النوع')}
                      </Typography>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        {[
                          { val: 'male', txt: label('Male', 'ذكر'), color: '#2563eb', bg: '#eff6ff' },
                          { val: 'female', txt: label('Female', 'أنثى'), color: '#db2777', bg: '#fdf2f8' },
                        ].map((g) => {
                          const sel = String(values.gender || '').toLowerCase() === g.val;
                          return (
                            <button
                              key={g.val}
                              type="button"
                              onClick={() => setValues((p) => ({ ...p, gender: g.val }))}
                              style={{
                                padding: '10px',
                                borderRadius: '12px',
                                border: `1.5px solid ${sel ? g.color : '#e2e8f0'}`,
                                background: sel ? g.bg : '#ffffff',
                                color: sel ? g.color : '#475569',
                                fontWeight: 800,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                fontFamily: 'inherit',
                              }}
                            >
                              {g.txt}
                            </button>
                          );
                        })}
                      </div>
                    </Box>
                  </Box>

                  <Box>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 800, display: 'block', mb: 0.75 }}>
                      {label('Blood Type (Quick Select)', 'فصيلة الدم')}
                    </Typography>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => {
                        const sel = values.bloodType === b;
                        return (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setValues((p) => ({ ...p, bloodType: sel ? '' : b }))}
                            style={{
                              minWidth: '48px',
                              padding: '6px 10px',
                              borderRadius: '10px',
                              border: `1.5px solid ${sel ? '#dc2626' : '#e2e8f0'}`,
                              background: sel ? '#fef2f2' : '#ffffff',
                              color: sel ? '#b91c1c' : '#334155',
                              fontWeight: 900,
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                              fontFamily: 'inherit',
                            }}
                          >
                            {b}
                          </button>
                        );
                      })}
                    </div>
                  </Box>

                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: '12px' }}>
                    <TextField fullWidth label={label('Phone', 'الهاتف')} value={values.phone} onChange={onInput('phone')} />
                    <TextField fullWidth select label={label('Marital Status', 'الحالة الاجتماعية')} value={values.maritalStatus} onChange={onInput('maritalStatus')}>
                      <MenuItem value="">{label('Unspecified', 'غير محدد')}</MenuItem>
                      <MenuItem value="single">{label('Single', 'أعزب')}</MenuItem>
                      <MenuItem value="married">{label('Married', 'متزوج')}</MenuItem>
                      <MenuItem value="divorced">{label('Divorced', 'مطلق')}</MenuItem>
                      <MenuItem value="widowed">{label('Widowed', 'أرمل')}</MenuItem>
                    </TextField>
                  </Box>

                  <TextField fullWidth label={label('Email', 'البريد الإلكتروني')} type="email" value={values.email} onChange={onInput('email')} />
                  <TextField fullWidth label={label('Address', 'العنوان')} multiline minRows={2} value={values.address} onChange={onInput('address')} />
                  <TextField fullWidth type="datetime-local" label={label('Last Visit', 'آخر زيارة')} value={values.lastVisit} onChange={onInput('lastVisit')} InputLabelProps={{ shrink: true }} />
                </Stack>
              </div>
            )}

            {tab === 'medical' && (
              <Stack spacing={2}>
                <div style={{ background: '#ffffff', padding: '18px', borderRadius: '18px', border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1.5, color: '#0f172a' }}>
                    {label('Vital Measurements', 'المؤشرات الحيوية الأساسية')}
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                    <TextField fullWidth size="small" label={label('Weight (kg)', 'الوزن (كجم)')} value={values.weight} onChange={onInput('weight')} />
                    <TextField fullWidth size="small" label={label('Height (cm)', 'الطول (سم)')} value={values.height} onChange={onInput('height')} />
                    <TextField fullWidth size="small" label={label('Blood Pressure', 'ضغط الدم')} placeholder="120/80" value={values.bloodPressure} onChange={onInput('bloodPressure')} />
                    <TextField fullWidth size="small" label={label('Temperature (°C)', 'الحرارة (°C)')} placeholder="37.0" value={values.temperature} onChange={onInput('temperature')} />
                    <TextField fullWidth size="small" label={label('Pulse', 'النبض')} placeholder="80" value={values.heartRate} onChange={onInput('heartRate')} />
                    <TextField fullWidth size="small" label={label('SpO2 (%)', 'الأكسجين (%)')} placeholder="98" value={values.oxygenSaturation} onChange={onInput('oxygenSaturation')} />
                  </Box>
                </div>

                <div style={{ background: '#ffffff', padding: '18px', borderRadius: '18px', border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1.5, color: '#0f172a' }}>
                    {label('Allergies, Chronic Conditions & Meds', 'الحساسيات والأمراض المزمنة والأدوية')}
                  </Typography>
                  <Stack spacing={2}>
                    <Box>
                      <TextField fullWidth multiline minRows={2} label={label('Allergies', 'الحساسية')} value={values.allergies} onChange={onInput('allergies')} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '7px' }}>
                        {(isArabic ? ['بنسلين', 'أسبرين', 'سلفا', 'لا يوجد'] : ['Penicillin', 'Aspirin', 'Sulfa', 'None']).map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => {
                              const cur = splitCsv(values.allergies);
                              const next = cur.includes(tok) ? cur.filter((x) => x !== tok) : [...cur, tok];
                              setValues((p) => ({ ...p, allergies: next.join(', ') }));
                            }}
                            style={{
                              padding: '3px 10px',
                              borderRadius: '999px',
                              border: '1px solid #fecaca',
                              background: '#fef2f2',
                              color: '#b91c1c',
                              fontSize: '0.73rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              fontFamily: 'inherit',
                            }}
                          >
                            + {tok}
                          </button>
                        ))}
                      </div>
                    </Box>

                    <Box>
                      <TextField fullWidth multiline minRows={2} label={label('Chronic Conditions', 'الأمراض المزمنة')} value={values.conditions} onChange={onInput('conditions')} />
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '7px' }}>
                        {(isArabic ? ['سكري', 'ضغط دم', 'ربو', 'قلب', 'غدة درقية'] : ['Diabetes', 'Hypertension', 'Asthma', 'Heart', 'Thyroid']).map((tok) => (
                          <button
                            key={tok}
                            type="button"
                            onClick={() => {
                              const cur = splitCsv(values.conditions);
                              const next = cur.includes(tok) ? cur.filter((x) => x !== tok) : [...cur, tok];
                              setValues((p) => ({ ...p, conditions: next.join(', ') }));
                            }}
                            style={{
                              padding: '3px 10px',
                              borderRadius: '999px',
                              border: '1px solid #fde68a',
                              background: '#fef3c7',
                              color: '#92400e',
                              fontSize: '0.73rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              fontFamily: 'inherit',
                            }}
                          >
                            + {tok}
                          </button>
                        ))}
                      </div>
                    </Box>

                    <TextField fullWidth multiline minRows={2} label={label('Current Medications', 'الأدوية الحالية')} value={values.medications} onChange={onInput('medications')} />
                  </Stack>
                </div>
              </Stack>
            )}

            {tab === 'flags' && (
              <Stack spacing={2}>
                <div style={{ background: '#ffffff', padding: '18px', borderRadius: '18px', border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1.5, color: '#0f172a' }}>
                    {label('Clinical Health Flags', 'الأعلام والمؤشرات الصحية')}
                  </Typography>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    {[
                      { key: 'isDiabetic', txt: label('Diabetic', 'مريض سكري') },
                      { key: 'hadSurgeries', txt: label('Past Surgeries', 'عمليات سابقة') },
                      { key: 'isSmoker', txt: label('Smoker', 'مدخن') },
                      { key: 'drinksAlcohol', txt: label('Alcohol', 'كحول') },
                      { key: 'familyHistory', txt: label('Family History', 'تاريخ عائلي') },
                      { key: 'isPregnant', txt: label('Pregnant', 'حامل') },
                    ].map((fl) => {
                      const on = !!values[fl.key];
                      return (
                        <div
                          key={fl.key}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '12px',
                            background: on ? '#eff6ff' : '#f8fafc',
                            border: `1px solid ${on ? '#93c5fd' : '#e2e8f0'}`,
                          }}
                        >
                          <FormControlLabel
                            sx={{ m: 0, width: '100%', justifyContent: 'space-between' }}
                            labelPlacement="start"
                            control={<Switch size="small" checked={on} onChange={onToggle(fl.key)} />}
                            label={<Typography variant="body2" fontWeight={800}>{fl.txt}</Typography>}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div style={{ background: '#ffffff', padding: '18px', borderRadius: '18px', border: '1px solid #e2e8f0' }}>
                  <Typography variant="subtitle2" fontWeight={900} sx={{ mb: 1.5, color: '#0f172a' }}>
                    {label('Medical & Financial Notes', 'الملاحظات الطبية والمالية')}
                  </Typography>
                  <Stack spacing={2}>
                    <TextField fullWidth multiline minRows={3} label={label('Medical Notes', 'ملاحظات طبية')} value={values.notes} onChange={onInput('notes')} />
                    <TextField fullWidth multiline minRows={3} label={label('Financial Notes', 'ملاحظات مالية')} value={values.financialNotes} onChange={onInput('financialNotes')} />
                  </Stack>
                </div>
              </Stack>
            )}
          </Box>

        {problem ? <Alert severity="error" sx={{ mx: 2, mb: 1 }}>{problem}</Alert> : null}
        {/* Sticky Drawer Footer */}
        <Stack
          direction="row"
          spacing={1.5}
          justifyContent="flex-end"
          sx={{ p: 2, bgcolor: '#ffffff', borderTop: '1px solid #e2e8f0' }}
        >
          <Button variant="outlined" onClick={() => onClose()} disabled={saving} sx={{ borderRadius: '12px', px: 2.5 }}>
            {label('Cancel', 'إلغاء')}
          </Button>
          <Button
            variant="contained"
            onClick={save}
            disabled={saving}
            sx={{ borderRadius: '12px', px: 3.5 }}
          >
            {saving ? label('Saving…', 'جارٍ الحفظ…') : label('Save Profile', 'حفظ التغييرات')}
          </Button>
        </Stack>
      </Stack>
    </Drawer>
  );
}
