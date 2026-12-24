'use client';
import * as React from 'react';
import { Box, Chip, Dialog, IconButton, Paper, Stack, Typography } from '@mui/material';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import CloseIcon from '@mui/icons-material/Close';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { subscribeAttachments, markAttachmentSeen, kindInfo } from '@/lib/clinic/attachments';

const toDate = (v) => (v?.toDate ? v.toDate() : v?.seconds ? new Date(v.seconds * 1000) : v ? new Date(v) : null);

/**
 * Photos the assistant uploaded for this patient (labs, X-rays, prescriptions), newest first.
 * Opening one marks it seen for the doctor. Pass `items` to show a list the caller already loaded.
 */
export default function AttachmentsGallery({ patientId, appointmentId = null, items: given = null, title, isArabic = true, sx }) {
  const [loaded, setItems] = React.useState([]);
  const items = given || loaded;
  const own = !given;
  const [open, setOpen] = React.useState(null);
  const t = (ar, en) => (isArabic ? ar : en);

  React.useEffect(() => (own ? subscribeAttachments(patientId, setItems) : undefined), [patientId, own]);

  const show = (att) => {
    setOpen(att);
    markAttachmentSeen(patientId, att);
  };

  const unseen = items.filter((a) => !a.seenByDoctor).length;
  const openDate = open ? toDate(open.createdAt) : null;

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider', ...sx }} dir={isArabic ? 'rtl' : 'ltr'}>
      {title === '' ? null : <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <AttachFileIcon sx={{ color: '#0891b2' }} />
          <Typography fontWeight={800} fontSize={16}>{title || t('التحاليل والأشعة', 'Labs & X-rays')}</Typography>
        </Stack>
        {unseen > 0 ? <Chip size="small" color="error" label={t(`${unseen} جديد`, `${unseen} new`)} sx={{ fontWeight: 900 }} /> : null}
      </Stack>}

      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary" fontWeight={600}>
          {t('مفيش ملفات مرفوعة للمريض ده لسه. المساعد يقدر يصوّرها من تطبيقه.', 'No files for this patient yet. The assistant can photograph them from their app.')}
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 1.2 }}>
          {items.map((att) => {
            const k = kindInfo(att.kind);
            const thisVisit = appointmentId && att.appointmentId === appointmentId;
            return (
              <Box
                key={att.id} onClick={() => show(att)}
                sx={{ position: 'relative', aspectRatio: '1', borderRadius: 2.5, overflow: 'hidden', bgcolor: '#e2e8f0', cursor: 'pointer', '&:hover img': { transform: 'scale(1.04)' } }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={att.url} alt={isArabic ? k.ar : k.en} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform .2s' }} />
                <Box sx={{ position: 'absolute', bottom: 6, insetInlineEnd: 6, bgcolor: k.color, color: '#fff', borderRadius: 1, px: 0.8, fontSize: 11, fontWeight: 900 }}>
                  {isArabic ? k.ar : k.en}
                </Box>
                {!att.seenByDoctor && (
                  <Box sx={{ position: 'absolute', top: 6, insetInlineStart: 6, width: 12, height: 12, borderRadius: '50%', bgcolor: '#ef4444', border: '2px solid #fff' }} />
                )}
                {thisVisit && (
                  <Box sx={{ position: 'absolute', top: 6, insetInlineEnd: 6, bgcolor: 'rgba(15,23,42,0.7)', color: '#fff', borderRadius: 1, px: 0.6, fontSize: 10, fontWeight: 800 }}>
                    {t('الزيارة دي', 'This visit')}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      )}

      <Dialog open={!!open} onClose={() => setOpen(null)} maxWidth="lg" fullWidth PaperProps={{ sx: { bgcolor: '#000', color: '#fff' } }}>
        {open && (
          <Box sx={{ position: 'relative' }}>
            <Stack direction="row" spacing={1} sx={{ position: 'absolute', top: 12, left: 12, zIndex: 2 }}>
              <IconButton onClick={() => setOpen(null)} sx={{ bgcolor: 'rgba(255,255,255,0.15)', color: '#fff' }}><CloseIcon /></IconButton>
              <IconButton component="a" href={open.url} target="_blank" rel="noopener noreferrer" sx={{ bgcolor: 'rgba(255,255,255,0.15)', color: '#fff' }}>
                <OpenInNewIcon />
              </IconButton>
            </Stack>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt="" style={{ display: 'block', width: '100%', maxHeight: '75vh', objectFit: 'contain' }} />
            <Stack spacing={1} sx={{ p: 2.5 }} alignItems="flex-start" dir={isArabic ? 'rtl' : 'ltr'}>
              <Chip size="small" label={isArabic ? kindInfo(open.kind).ar : kindInfo(open.kind).en} sx={{ bgcolor: kindInfo(open.kind).bg, color: kindInfo(open.kind).color, fontWeight: 800 }} />
              {open.note ? <Typography fontWeight={600}>{open.note}</Typography> : null}
              {openDate ? <Typography variant="caption" sx={{ opacity: 0.6 }}>{openDate.toLocaleString(isArabic ? 'ar-EG' : 'en-US')}</Typography> : null}
            </Stack>
          </Box>
        )}
      </Dialog>
    </Paper>
  );
}
