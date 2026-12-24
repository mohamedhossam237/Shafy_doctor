'use client';
import * as React from 'react';
import { deleteField, doc } from 'firebase/firestore';
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { db } from '@/lib/firebase';
import { updateDoc } from '@/lib/offlineFirestore';
import { MAX_TEMPLATES, listTemplates, templateFrom, templateNamed } from '@/lib/visit/templates';

/** «قوالبي»: one tap adds a diagnosis the doctor treats often, with its treatment. */
export default function MyTemplates({ uid, saved, onSaved, note, onApply, notify, isArabic = true }) {
  const t = (ar, en) => (isArabic ? ar : en);
  const [editing, setEditing] = React.useState(false);
  const [name, setName] = React.useState(null); // null = the save dialog is closed
  const [busy, setBusy] = React.useState(false);

  const templates = React.useMemo(() => listTemplates(saved, isArabic ? 'ar' : 'en'), [saved, isArabic]);
  const draft = templateFrom({ ...note, name: name || '' });
  const existing = name ? templateNamed(templates, name) : null;
  const full = !existing && templates.length >= MAX_TEMPLATES;

  const store = async (id, template) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'doctors', uid), { [`visitTemplates.${id}`]: template || deleteField() });
      onSaved(id, template);
      return true;
    } catch (e) {
      console.warn('[Templates]', e?.message);
      notify(t('ماقدرناش نحفظ التغيير في القوالب. اتأكد من النت وجرّب تاني.', 'Could not update your templates. Check your connection and try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft?.name || full || busy) return;
    if (await store(existing?.id || `t${Date.now().toString(36)}`, draft)) {
      setName(null);
      notify(t(`القالب «${draft.name}» اتحفظ`, `Template “${draft.name}” saved`), 'success');
    }
  };

  const remove = async (template) => {
    const { id, ...data } = template;
    if (await store(id, null)) {
      if (templates.length === 1) setEditing(false);
      notify(t(`القالب «${template.name}» اتمسح`, `Template “${template.name}” deleted`), 'success', () => store(id, data));
    }
  };

  return (
    <>
      <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
        <Typography component="h2" fontWeight={800} fontSize={15} sx={{ marginInlineEnd: 0.5 }}>{t('قوالبي', 'My templates')}</Typography>
        {templates.map((x) => (
          <Chip
            key={x.id} label={x.name} variant="outlined" disabled={busy} sx={{ fontWeight: 700, bgcolor: 'background.paper' }}
            {...(editing ? { onDelete: () => remove(x) } : { onClick: () => onApply(x) })}
          />
        ))}
        <Button
          size="small" startIcon={<AddIcon fontSize="small" />} disabled={!templateFrom({ ...note, name: '' })}
          onClick={() => setName(String(note.form.diagnosis || '').split('\n')[0].trim().slice(0, 60))} sx={{ fontWeight: 700 }}
        >
          {t('احفظ كقالب', 'Save as template')}
        </Button>
        {templates.length ? (
          <Button size="small" color="inherit" onClick={() => setEditing((x) => !x)} sx={{ fontWeight: 700, marginInlineStart: 'auto' }}>
            {editing ? t('تم', 'Done') : t('امسح قالب', 'Delete a template')}
          </Button>
        ) : null}
      </Stack>
      {!templates.length ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {t('اكتب التشخيص والعلاج مرة، واحفظهم كقالب تستخدمه بعد كده بضغطة.', 'Write a diagnosis and its treatment once, then save it to reuse with one tap.')}
        </Typography>
      ) : null}

      <Dialog open={name !== null} onClose={() => setName(null)} fullWidth maxWidth="xs" dir={isArabic ? 'rtl' : 'ltr'} PaperProps={{ sx: { borderRadius: '16px' } }}>
        <form onSubmit={(e) => { e.preventDefault(); save(); }}>
          <DialogTitle sx={{ fontWeight: 800 }}>{t('احفظ كقالب', 'Save as template')}</DialogTitle>
          <DialogContent>
            <TextField autoFocus fullWidth size="small" label={t('اسم القالب', 'Template name')} value={name || ''} onChange={(e) => setName(e.target.value)} inputProps={{ maxLength: 60 }} sx={{ mt: 1 }} />
            {draft ? (
              <Stack spacing={0.75} sx={{ mt: 2 }}>
                {[
                  [t('التشخيص', 'Diagnosis'), draft.diagnosis],
                  [t('الأدوية', 'Medications'), draft.meds.map((m) => [m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' ')).join(isArabic ? '، ' : ', ')],
                  [t('التعليمات', 'Instructions'), draft.plan], [t('التحاليل', 'Tests'), draft.tests],
                ].filter(([, v]) => v).map(([k, v]) => <Typography key={k} variant="body2" sx={{ whiteSpace: 'pre-wrap' }}><b>{k}:</b> {v}</Typography>)}
              </Stack>
            ) : null}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              {t('الشكوى والفحص مش بيتحفظوا. اتأكد إن مفيش اسم مريض في الكلام.', 'The complaint and examination are not saved. Make sure no patient name is in the text.')}
            </Typography>
            {existing ? <Alert severity="info" sx={{ mt: 1.5 }}>{t('فيه قالب بنفس الاسم، وهيتحدّث.', 'A template with this name exists and will be updated.')}</Alert> : null}
            {full ? <Alert severity="warning" sx={{ mt: 1.5 }}>{t(`وصلت لـ ${MAX_TEMPLATES} قالب. امسح واحد الأول.`, `You have ${MAX_TEMPLATES} templates. Delete one first.`)}</Alert> : null}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button color="inherit" onClick={() => setName(null)}>{t('إلغاء', 'Cancel')}</Button>
            <Button type="submit" variant="contained" disabled={!draft?.name || full || busy}>{t('احفظ القالب', 'Save template')}</Button>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
