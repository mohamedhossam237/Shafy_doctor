'use client';

import * as React from 'react';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CloseIcon from '@mui/icons-material/Close';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import ShareIcon from '@mui/icons-material/Share';

/**
 * Share sheet for the public profile: QR code, copy link, WhatsApp and the
 * native share dialog when the browser supports it.
 */
export default function ShareDialog({ open, onClose, url, doctorName, isArabic, t, onCopied }) {
  const message = isArabic
    ? `الملف الشخصي للدكتور ${doctorName || ''}: ${url}`
    : `Doctor profile: ${doctorName || ''} — ${url}`;
  const qr = React.useMemo(
    () => (url ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(url)}` : ''),
    [url],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      onCopied?.();
    } catch {
      /* clipboard unavailable */
    }
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: doctorName, text: message, url });
      else window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
    } catch {
      /* user cancelled */
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" dir={isArabic ? 'rtl' : 'ltr'}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 900 }}>
        {t('Share your profile', 'شارك ملفك')}
        <Box sx={{ flex: 1 }} />
        <IconButton onClick={onClose} size="small" aria-label={t('Close', 'إغلاق')}><CloseIcon fontSize="small" /></IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {t('Patients can open this link or scan the QR code to book with you.', 'المريض يقدر يفتح اللينك أو يمسح الـ QR ويحجز معاك.')}
        </Typography>
        <Stack alignItems="center" spacing={1.5}>
          {qr ? (
            <Box
              component="img"
              src={qr}
              alt={t('Profile QR code', 'QR للملف')}
              sx={{ width: 200, height: 200, borderRadius: 3, border: '1px solid', borderColor: 'divider', bgcolor: 'white', p: 1 }}
            />
          ) : (
            <Typography variant="caption" color="text.secondary">{t('Link not ready yet.', 'اللينك غير جاهز.')}</Typography>
          )}
          <TextField
            value={url}
            fullWidth
            size="small"
            InputProps={{ readOnly: true }}
            inputProps={{ dir: 'ltr', style: { fontSize: 12 } }}
            onFocus={(event) => event.target.select()}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={copy} startIcon={<ContentCopyIcon />}>{t('Copy link', 'انسخ اللينك')}</Button>
        <Button onClick={share} variant="contained" startIcon={typeof navigator !== 'undefined' && navigator.share ? <ShareIcon /> : <WhatsAppIcon />}>
          {t('Share', 'مشاركة')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
