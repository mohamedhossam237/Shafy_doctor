'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import { Box, Button, Chip, Collapse, Paper, Stack, Typography } from '@mui/material';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { subscribeRecentFollowUps, followUpInfo } from '@/lib/clinic/followUps';

/** Dashboard card: how patients are doing 3 days after their visit (last 14 days). */
export default function FollowUpCard({ doctorUid, isArabic = true }) {
  const router = useRouter();
  const [groups, setGroups] = React.useState(null);
  const [showBetter, setShowBetter] = React.useState(false);
  const t = (ar, en) => (isArabic ? ar : en);

  React.useEffect(() => subscribeRecentFollowUps(doctorUid, setGroups), [doctorUid]);

  if (!groups) return null;
  const answered = groups.unwell.length + groups.better.length + groups.booked.length;
  if (!answered && !groups.waiting.length) return null;
  const rate = answered ? Math.round((groups.better.length / answered) * 100) : null;

  const open = (f) => {
    const path = f.appointmentId ? `/appointments/${f.appointmentId}` : `/patients/${f.patientId}`;
    router.push(`${path}?lang=${isArabic ? 'ar' : 'en'}`);
  };

  const Row = ({ f }) => {
    const info = followUpInfo(f.status);
    return (
      <Stack
        direction="row" alignItems="center" spacing={1.5} onClick={() => open(f)}
        sx={{ py: 1.2, borderBottom: '1px solid #f1f5f9', cursor: 'pointer', '&:hover': { bgcolor: '#f8fafc' } }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={800} noWrap>{f.patientName || t('مريض', 'Patient')}</Typography>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>{t('كشف', 'Visit')} {f.visitDate}</Typography>
          {f.lastPatientMessage ? (
            <Typography variant="body2" sx={{ fontStyle: 'italic', color: '#475569', mt: 0.5 }}>“{f.lastPatientMessage}”</Typography>
          ) : null}
        </Box>
        {info ? <Chip size="small" label={isArabic ? info.ar : info.en} sx={{ bgcolor: info.bg, color: info.color, fontWeight: 900 }} /> : null}
      </Stack>
    );
  };

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 4, border: '1px solid', borderColor: 'divider' }} dir={isArabic ? 'rtl' : 'ltr'}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <MonitorHeartIcon sx={{ color: '#db2777' }} />
          <Typography variant="h6" fontWeight={900}>{t('نتايج المتابعة', 'Follow-up results')}</Typography>
        </Stack>
        {rate != null ? <Typography fontWeight={900} sx={{ color: '#059669' }}>{t(`${rate}% اتحسّنوا`, `${rate}% better`)}</Typography> : null}
      </Stack>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', bgcolor: '#f8fafc', borderRadius: 3, py: 1.2 }}>
        <Counter n={groups.unwell.length} label={t('لسه تعبانين', 'Still unwell')} color="#dc2626" />
        <Counter n={groups.better.length} label={t('اتحسّنوا', 'Better')} color="#059669" />
        <Counter n={groups.booked.length} label={t('حجزوا إعادة', 'Rebooked')} color="#2563eb" />
        <Counter n={groups.waiting.length} label={t('مستنيين ردهم', 'Awaiting reply')} color="#64748b" />
      </Box>

      {groups.unwell.length > 0 && (
        <>
          <Typography fontWeight={900} sx={{ color: '#dc2626', mt: 2 }}>{t('محتاجين اهتمامك', 'Need your attention')}</Typography>
          {groups.unwell.slice(0, 5).map((f) => <Row key={f.id} f={f} />)}
        </>
      )}
      {groups.booked.slice(0, 3).map((f) => <Row key={f.id} f={f} />)}

      {groups.better.length > 0 && (
        <>
          <Button
            onClick={() => setShowBetter((v) => !v)} color="inherit"
            endIcon={showBetter ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            sx={{ mt: 1.5, fontWeight: 800, textTransform: 'none', px: 0 }}
          >
            {t(`اللي اتحسّنوا (${groups.better.length})`, `Better (${groups.better.length})`)}
          </Button>
          <Collapse in={showBetter}>
            {groups.better.map((f) => <Row key={f.id} f={f} />)}
          </Collapse>
        </>
      )}
    </Paper>
  );
}

function Counter({ n, label, color }) {
  return (
    <Box sx={{ textAlign: 'center' }}>
      <Typography fontWeight={900} fontSize={18} sx={{ color }}>{n}</Typography>
      <Typography variant="caption" fontWeight={700} color="text.secondary">{label}</Typography>
    </Box>
  );
}
