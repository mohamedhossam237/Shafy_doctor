// /pages/dental/chart.js
// صفحة مخطط الأسنان - متاحة فقط لأطباء الأسنان
'use client';

import * as React from 'react';
import { useRouter } from 'next/router';
import {
  Container, Paper, Stack, Typography, Grid, Box, Chip, Alert, Button,
} from '@mui/material';
import ToothIcon from '@mui/icons-material/ToothIcon';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import ScienceIcon from '@mui/icons-material/Science';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';

import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';

export default function DentalChartPage() {
  const router = useRouter();
  const { user, profile, isDentist } = useAuth();

  const isArabic = true;
  const dir = 'rtl';
  const t = (_en, ar) => ar;

  const doctorName = React.useMemo(() => {
    if (!profile) return t('Dr. Shafy', 'د. شافي');
    return isArabic
      ? profile.name_ar || profile.name_en || profile.name || 'د. طبيب'
      : profile.name_en || profile.name_ar || profile.name || 'Dr.';
  }, [profile, isArabic]);

  React.useEffect(() => {
    if (!isDentist && profile) {
      router.push('/doctor/profile?lang=ar');
    }
  }, [isDentist, profile, router]);

  if (!isDentist) {
    return (
      <AppLayout>
        <Container maxWidth="md" sx={{ py: 4 }} dir={dir}>
          <Alert severity="error">
            {t(
              'This section is for dentists only.',
              'هذا القسم مخصص لأطباء الأسنان فقط.'
            )}
          </Alert>
          <Button
            startIcon={<LocalHospitalIcon />}
            onClick={() => router.push('/doctor/details?lang=ar')}
            variant="contained"
          >
            {t('Go to Profile Settings', 'اذهب إلى إعدادات الملف الشخصي')}
          </Button>
        </Container>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <Container maxWidth="lg" sx={{ py: 3 }} dir={dir}>
        <Stack direction="row-reverse" spacing={1} alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
          <Typography variant="h5" fontWeight={900}>
            {t('مخطط الأسنان', 'Dental Chart')}
          </Typography>
          <Chip
            icon={<ToothIcon />}
            label={t('طبيب أسنان', 'Dentist')}
            color="success"
          />
        </Stack>

        <Alert severity="info">
          {t(
            'مرحباً دكتور، هذه صفحة مخطط الأسنان الخاصة بك.',
            'Welcome Doctor, this is your dental chart page.'
          )}
        </Alert>

        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 2, borderRadius: 3 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <ToothIcon color="primary" />
                <Typography variant="subtitle2" fontWeight={800}>
                  {t('بيانات الطبيب', 'Doctor Info')}
                </Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {t('الاسم', 'Name')}: {doctorName}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t('النوع', 'Type')}: {t('عيادة أسنان', 'Dental Clinic')}
              </Typography>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<LocalHospitalIcon />}
                onClick={() => router.push('/doctor/details?lang=ar')}
              >
                {t('تعديل الملف الشخصي', 'Edit Profile')}
              </Button>
            </Paper>
          </Grid>

          <Grid item xs={12} md={8}>
            <Grid container spacing={2}>
              <Grid item xs={12} md={3}>
                <Paper sx={{ p: 2, borderRadius: 3, textAlign: 'center', cursor: 'pointer' }}
                       onClick={() => router.push('/patients?lang=ar')}>
                  <ScienceIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
                  <Typography variant="subtitle2" fontWeight={800}>
                    {t('المرضى', 'Patients')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('إدارة سجلات المرضى', 'Manage patient records')}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} md={3}>
                <Paper sx={{ p: 2, borderRadius: 3, textAlign: 'center', cursor: 'pointer' }}
                       onClick={() => router.push('/patient-reports?lang=ar')}>
                  <DescriptionRoundedIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
                  <Typography variant="subtitle2" fontWeight={800}>
                    {t('التقارير الطبية', 'Medical Reports')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('إنشاء ومراجعة التقارير', 'Create & review reports')}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} md={3}>
                <Paper sx={{ p: 2, borderRadius: 3, textAlign: 'center', cursor: 'pointer' }}
                       onClick={() => router.push('/appointments?lang=ar')}>
                  <CalendarMonthRoundedIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
                  <Typography variant="subtitle2" fontWeight={800}>
                    {t('المواعيد', 'Appointments')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('إدارة الحجوزات والزيارات', 'Manage bookings & visits')}
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={12} md={3}>
                <Paper sx={{ p: 2, borderRadius: 3, textAlign: 'center', cursor: 'pointer' }}
                       onClick={() => router.push('/ask-shafy?lang=ar')}>
                  <ToothIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
                  <Typography variant="subtitle2" fontWeight={800}>
                    {t('شافي AI', 'Shafy AI')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('المساعد الطبي الذكي', 'Smart medical assistant')}
                  </Typography>
                </Paper>
              </Grid>
            </Grid>
          </Grid>
        </Grid>

        <Paper sx={{ p: 3, borderRadius: 3, mt: 3 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
            <Chip icon={<DescriptionRoundedIcon />} label={t('الوحدات القادمة', 'Coming Modules')} color="primary" />
          </Stack>
          <Grid container spacing={2}>
            {[
              { key: 'chart', label: 'مخطط الأسنان (FDI)', icon: <ToothIcon />, color: '#2563eb' },
              { key: 'plans', label: 'خطط العلاج', icon: <ScienceIcon />, color: '#7c3aed' },
              { key: 'performed', label: 'الإجراءات المنفذة', icon: <LocalHospitalIcon />, color: '#059669' },
              { key: 'labs', label: 'حالات المعمل', icon: <DescriptionRoundedIcon />, color: '#0891b2' },
              { key: 'imaging', label: 'الأشعة السينية', icon: <ScienceIcon />, color: '#475569' },
              { key: 'recalls', label: 'المراجعات الدورية', icon: <CalendarMonthRoundedIcon />, color: '#db2777' },
            ].map((mod) => (
              <Grid key={mod.key} item xs={12} md={4} lg={2}>
                <Paper
                  sx={{
                    p: 2,
                    borderRadius: 3,
                    textAlign: 'center',
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                  }}
                >
                  <Box sx={{ color: mod.color, fontSize: 32, mb: 1 }}>{mod.icon}</Box>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
                    {mod.label}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {t('قريباً', 'Coming soon')}
                  </Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>
        </Paper>
      </Container>
    </AppLayout>
  );
}