'use client';
import * as React from 'react';
import { Box, Button, Chip, LinearProgress, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import ScienceIcon from '@mui/icons-material/Science';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { fmtNiceDateTime, toDate } from '@/lib/patientPrint';

/** Results other labs sent for this patient, matched by file or phone number. */
export async function fetchExternalLabs(p) {
  const col = collection(db, 'lab_results');

  // Normalize phone to digits to increase match robustness
  const rawPhone = String(p.phone || '').trim();
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const qrs = [];

  // match by patientId (if some writers filled it)
  qrs.push(getDocs(query(col, where('patientId', '==', String(p.id)), orderBy('createdAt', 'desc'))).catch(() => getDocs(query(col, where('patientId', '==', String(p.id))))));

  // match by patientPhone exactly as stored
  if (rawPhone) {
    qrs.push(getDocs(query(col, where('patientPhone', '==', rawPhone), orderBy('createdAt', 'desc'))).catch(() => getDocs(query(col, where('patientPhone', '==', rawPhone)))));
    // sometimes phone may be saved without formatting
    if (phoneDigits && phoneDigits !== rawPhone) {
      qrs.push(getDocs(query(col, where('patientPhone', '==', phoneDigits), orderBy('createdAt', 'desc'))).catch(() => getDocs(query(col, where('patientPhone', '==', phoneDigits)))));
    }
  }

  const snaps = await Promise.all(qrs);
  const map = new Map();
  snaps.forEach(s => s.docs.forEach(d => map.set(d.id, { id: d.id, ...d.data() })));

  return Array.from(map.values()).sort((a, b) =>
    (toDate(b?.resultDate || b?.createdAt)?.getTime() || 0) - (toDate(a?.resultDate || a?.createdAt)?.getTime() || 0)
  );
}

/** `results`: from fetchExternalLabs, null while loading. */
export default function ExternalLabs({ results, isArabic }) {
  const label = (en, ar) => (isArabic ? ar : en);
  const xLabLoading = results === null;
  const xLabResults = results || [];
  const [externalLabLink, setExternalLabLink] = React.useState('');
  const [externalLabLinkError, setExternalLabLinkError] = React.useState(false);

  const openSharedLabResult = (event) => {
    event.preventDefault();
    let url;
    try {
      url = new URL(externalLabLink.trim());
    } catch {
      setExternalLabLinkError(true);
      return;
    }
    const portalOrigin = process.env.NEXT_PUBLIC_SHAFY_LAB_ORIGIN || 'https://shafy-lab.vercel.app';
    if (url.origin !== portalOrigin || url.username || url.password || url.pathname !== '/visit-followup' || !/^#[a-f0-9]{48}$/.test(url.hash)) {
      setExternalLabLinkError(true);
      return;
    }
    const shared = new URL('/visit-followup', portalOrigin);
    shared.searchParams.set('lang', isArabic ? 'ar' : 'en');
    shared.hash = url.hash;
    window.open(shared.href, '_blank', 'noopener,noreferrer');
    setExternalLabLink('');
  };

  return (
    <>
      <Stack component="form" onSubmit={openSharedLabResult} spacing={1.5} sx={{ mb: 3 }}>
        <TextField
          label={label('Private lab result link', 'رابط نتيجة المعمل الخاص')}
          value={externalLabLink}
          autoComplete="off"
          error={externalLabLinkError}
          onChange={(event) => {
            setExternalLabLink(event.target.value);
            setExternalLabLinkError(false);
          }}
          helperText={externalLabLinkError
            ? label('Enter a valid Shafy Lab visit link.', 'أدخل رابط متابعة صالح من شافي لاب.')
            : label('Paste the visit link shared by the patient or laboratory.', 'الصق رابط الزيارة اللي شاركه معاك المريض أو المعمل.')}
        />
        <Button type="submit" variant="outlined" disabled={!externalLabLink.trim()} sx={{ alignSelf: 'flex-start' }}>
          {label('Open shared results', 'افتح النتائج المشاركة')}
        </Button>
      </Stack>

      <Box sx={{ borderRadius: '16px', overflowX: 'auto', border: '1px solid #e2e8f0', bgcolor: '#ffffff' }}>
        {xLabLoading ? (
          <Box sx={{ p: 3 }}><LinearProgress /></Box>
        ) : xLabResults.length === 0 ? (
          <Box sx={{ p: 5, textAlign: 'center' }}>
            <ScienceIcon sx={{ fontSize: 44, color: '#94a3b8', mb: 1 }} />
            <Typography color="text.secondary" fontWeight={700}>
              {label('No external lab results found linked to this patient.', 'لا توجد نتائج معامل خارجية مرتبطة بهذا المريض.')}
            </Typography>
          </Box>
        ) : (
          <Table size="medium" sx={{ minWidth: 640 }}>
            <TableHead sx={{ bgcolor: '#f8fafc' }}>
              <TableRow>
                <TableCell><strong>{label('Date', 'التاريخ')}</strong></TableCell>
                <TableCell><strong>{label('Lab', 'المعمل')}</strong></TableCell>
                <TableCell><strong>{label('Status', 'الحالة')}</strong></TableCell>
                <TableCell><strong>{label('Result', 'النتيجة')}</strong></TableCell>
                <TableCell><strong>{label('Tests', 'الاختبارات')}</strong></TableCell>
                <TableCell><strong>{label('Notes', 'ملاحظات')}</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {xLabResults.map((l) => (
                <TableRow key={l.id} hover>
                  <TableCell>{fmtNiceDateTime(l?.resultDate || l?.createdAt)}</TableCell>
                  <TableCell>{l?.labId || '—'}</TableCell>
                  <TableCell><Chip label={l?.status || '—'} size="small" variant="outlined" /></TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>{l?.resultValue || '—'}</TableCell>
                  <TableCell>{Number.isFinite(l?.testCount) ? l.testCount : '—'}</TableCell>
                  <TableCell sx={{ color: 'text.secondary', maxWidth: 220 }} noWrap title={l?.notes}>{l?.notes || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
    </>
  );
}
