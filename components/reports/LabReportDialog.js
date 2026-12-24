'use client';
import * as React from 'react';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { fmtNiceDate } from '@/lib/patientPrint';

/** A lab report as it was entered, with reference ranges. */
export default function LabReportDialog({ report, isArabic, onClose }) {
  const t = (en, ar) => (isArabic ? ar : en);
  return (
    <Dialog open={Boolean(report)} onClose={onClose} fullWidth maxWidth="md" dir={isArabic ? 'rtl' : 'ltr'}>
      <DialogTitle sx={{ fontWeight: 900 }}>{report?.titleAr || report?.titleEn || report?.title || t('Lab Report', 'تقرير معملي')}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{fmtNiceDate(report?.date)}</Typography>
        <>
          {(report?.labName || report?.specimen) && (
            <Typography color="text.primary">
              {report.labName ? `${t('Lab', 'المعمل')}: ${report.labName}` : ''}{report.labName && report.specimen ? ' • ' : ''}
              {report.specimen ? `${t('Specimen', 'العينة')}: ${report.specimen}` : ''}
            </Typography>
          )}

          {Array.isArray(report?.tests) && report.tests.length > 0 && (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" sx={{ minWidth: 560 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('Test', 'الاختبار')}</TableCell>
                    <TableCell>{t('Result', 'النتيجة')}</TableCell>
                    <TableCell>{t('Unit', 'الوحدة')}</TableCell>
                    <TableCell>{t('Reference Range', 'المعدل المرجعي')}</TableCell>
                    <TableCell>{t('Flag', 'دلالة')}</TableCell>
                    <TableCell>{t('Notes', 'ملاحظات')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {report.tests.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{r?.test || '—'}</TableCell>
                      <TableCell>{r?.result || '—'}</TableCell>
                      <TableCell>{r?.unit || '—'}</TableCell>
                      <TableCell>{r?.refRange || '—'}</TableCell>
                      <TableCell>{r?.flag || '—'}</TableCell>
                      <TableCell>{r?.notes || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}

          {report?.interpretation && (
            <>
              <Typography variant="subtitle2" fontWeight={800} color="text.primary" sx={{ mt: 1 }}>
                {t('Interpretation', 'الاستنتاج')}
              </Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap' }} color="text.primary">{report.interpretation}</Typography>
            </>
          )}
        </>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{t('Close', 'إغلاق')}</Button></DialogActions>
    </Dialog>
  );
}
