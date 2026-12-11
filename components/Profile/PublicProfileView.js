'use client';

// Read-only, patient-facing view of a doctor profile. Used by the "Preview as
// a patient" dialog and by the public /doctor/public/[uid] route.
import * as React from 'react';
import Link from 'next/link';
import {
  Avatar, Box, Button, Chip, Divider, Paper, Stack, Typography, alpha, useTheme,
} from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import PlaceIcon from '@mui/icons-material/Place';
import PhoneIcon from '@mui/icons-material/Phone';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import ReviewsIcon from '@mui/icons-material/Reviews';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import VerifiedIcon from '@mui/icons-material/Verified';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import HoursGrid from './HoursGrid';
import useNormalizedClinics from './useNormalizedClinics';

const DEFAULT_PRIVACY = { services: true, clinics: true, hours: true, reviews: true, gallery: true, payment: false };

function Section({ icon, title, children, action }) {
  return (
    <Paper elevation={0} sx={{ p: { xs: 2, sm: 2.25 }, borderRadius: 3, border: '1px solid', borderColor: 'divider', mb: 1.5, bgcolor: 'background.paper' }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
        <Box sx={{ color: 'primary.main', display: 'flex' }}>{icon}</Box>
        <Typography variant="subtitle1" fontWeight={900} sx={{ flex: 1 }}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}

export default function PublicProfileView({ doctor, isArabic = true, t = (en, ar) => (isArabic ? ar : en), compact = false }) {
  const theme = useTheme();
  const clinics = useNormalizedClinics(doctor);
  const privacy = { ...DEFAULT_PRIVACY, ...(doctor?.profilePrivacy || {}) };
  const services = React.useMemo(() => {
    const extras = Array.isArray(doctor?.extraServices) ? doctor.extraServices.filter(Boolean) : [];
    if (extras.length) return extras;
    return (Array.isArray(doctor?.services) ? doctor.services : []).map((name, index) => ({ id: `s-${index}`, name_ar: name, name_en: name, price: 0 }));
  }, [doctor]);
  const images = React.useMemo(() => {
    const list = Array.isArray(doctor?.profileImages) ? doctor.profileImages.filter(Boolean) : [];
    if (doctor?.profileImage && !list.includes(doctor.profileImage)) list.unshift(doctor.profileImage);
    return list;
  }, [doctor]);
  const reviews = Array.isArray(doctor?.reviews) ? doctor.reviews : [];
  const rating = Number(doctor?.rating || 0);
  const primaryClinic = clinics[0];
  const phone = doctor?.phone || primaryClinic?.phone || '';
  const whatsapp = String(phone).replace(/\D/g, '').replace(/^0/, '20');
  const identity = [
    isArabic ? doctor?.specialty_ar : doctor?.specialty_en,
    doctor?.experienceYears ? t(`${doctor.experienceYears} yrs experience`, `خبرة ${doctor.experienceYears} سنة`) : '',
    doctor?.city || primaryClinic?.address_ar || '',
  ].filter(Boolean).join(' · ');

  return (
    <Box dir={isArabic ? 'rtl' : 'ltr'} sx={{ textAlign: isArabic ? 'right' : 'left' }}>
      <Paper elevation={0} sx={{ borderRadius: 3, overflow: 'hidden', border: '1px solid', borderColor: 'divider', mb: 1.5, bgcolor: 'background.paper' }}>
        <Box sx={{ height: compact ? 92 : 116, background: 'linear-gradient(120deg, #0d47a1, #1976d2 55%, #26a69a)' }} />
        <Box sx={{ px: 2.25, pb: 2 }}>
          <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={2} alignItems="flex-end" sx={{ mt: -4 }}>
            <Avatar src={doctor?.profileImage || undefined} sx={{ width: 84, height: 84, border: '4px solid', borderColor: 'background.paper', bgcolor: 'background.paper', color: 'primary.main', fontWeight: 900 }}>
              {(doctor?.name_ar || doctor?.name_en || 'Dr').slice(0, 2)}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1, pb: 0.25 }}>
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Typography variant="h6" fontWeight={900} noWrap>{doctor?.name_ar || doctor?.name_en || '—'}</Typography>
                {doctor?.isVerified && <VerifiedIcon color="primary" fontSize="small" />}
              </Stack>
              <Typography variant="body2" color="text.secondary">{identity || t('Specialty and city', 'التخصص والمدينة')}</Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap>
            {rating > 0 && (
              <Chip
                size="small"
                icon={<StarIcon sx={{ fontSize: 15 }} />}
                label={`${rating}${reviews.length ? ` (${reviews.length})` : ''}`}
                sx={{ fontWeight: 800, bgcolor: alpha('#ffb300', 0.16), color: '#b26a00' }}
              />
            )}
            {doctor?.checkupPrice != null && (
              <Chip size="small" label={`${t('Checkup', 'الكشف')}: ${doctor.checkupPrice} ${t('EGP', 'ج.م')}`} />
            )}
            {primaryClinic?.address_ar && <Chip size="small" icon={<PlaceIcon />} label={primaryClinic.address_ar} />}
            <Chip size="small" color="success" variant="outlined" label={t('Available for booking', 'متاح للحجز')} />
          </Stack>

          <Stack direction="row" spacing={1} sx={{ mt: 1.75 }} flexWrap="wrap" useFlexGap>
            <Button component={Link} href={`/appointments/new${isArabic ? '?lang=ar' : '?lang=en'}`} variant="contained" startIcon={<CalendarMonthIcon />} sx={{ borderRadius: 999, fontWeight: 800 }}>
              {t('Book now', 'احجز الآن')}
            </Button>
            {whatsapp && (
              <Button component="a" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" variant="outlined" color="success" startIcon={<WhatsAppIcon />} sx={{ borderRadius: 999, fontWeight: 800 }}>
                WhatsApp
              </Button>
            )}
            {phone && (
              <Button component="a" href={`tel:${phone}`} variant="outlined" startIcon={<PhoneIcon />} sx={{ borderRadius: 999, fontWeight: 800 }}>
                {t('Call', 'اتصال')}
              </Button>
            )}
          </Stack>
        </Box>
      </Paper>

      {(doctor?.bio_ar || doctor?.bio_en) && (
        <Section icon={<WorkspacePremiumIcon fontSize="small" />} title={t('About', 'نبذة')}>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line', lineHeight: 1.8 }}>
            {doctor?.[isArabic ? 'bio_ar' : 'bio_en'] || doctor?.[isArabic ? 'bio_en' : 'bio_ar']}
          </Typography>
        </Section>
      )}

      {privacy.services && services.length > 0 && (
        <Section icon={<MedicalServicesIcon fontSize="small" />} title={t('Services & prices', 'الخدمات والأسعار')}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {services.filter((service) => service?.active !== false).map((service, index) => (
              <Chip
                key={service.id || index}
                label={`${isArabic ? (service.name_ar || service.name_en || service.name) : (service.name_en || service.name_ar || service.name)}${Number(service.price) > 0 ? ` · ${service.price} ${t('EGP', 'ج.م')}` : ''}`}
                sx={{ fontWeight: 700 }}
              />
            ))}
          </Stack>
        </Section>
      )}

      {privacy.clinics && clinics.length > 0 && (
        <Section icon={<PlaceIcon fontSize="small" />} title={t('Clinics', 'العيادات')}>
          <Stack spacing={1.25}>
            {clinics.map((clinic) => (
              <Box key={clinic.id}>
                <Typography variant="body2" fontWeight={800}>{isArabic ? clinic.name_ar : clinic.name_en}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[isArabic ? clinic.address_ar : clinic.address_en, clinic.phone].filter(Boolean).join(' · ')}
                </Typography>
                {privacy.hours && clinic.working_hours && (
                  <Box sx={{ mt: 1 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                      <AccessTimeIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
                      <Typography variant="caption" color="text.secondary">{t('Working hours', 'ساعات العمل')}</Typography>
                    </Stack>
                    <HoursGrid hours={clinic.working_hours} rtl={isArabic} />
                  </Box>
                )}
              </Box>
            ))}
          </Stack>
        </Section>
      )}

      {privacy.reviews && (
        <Section icon={<ReviewsIcon fontSize="small" />} title={t('Patient reviews', 'آراء المرضى')}>
          {reviews.length === 0 ? (
            <Typography variant="body2" color="text.secondary">{t('No reviews yet.', 'لا توجد تقييمات بعد.')}</Typography>
          ) : (
            <Stack spacing={1.25} divider={<Divider flexItem />}>
              {reviews.slice(0, compact ? 2 : 4).map((review, index) => (
                <Box key={review.id || index}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="body2" fontWeight={800}>{review.patientName || t('Patient', 'مريض')}</Typography>
                    <Stack direction="row" spacing={0.25} sx={{ color: '#ffb300' }}>
                      {Array.from({ length: Math.round(Number(review.rating) || 0) }, (_, star) => <StarIcon key={star} sx={{ fontSize: 14 }} />)}
                    </Stack>
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{review.text}</Typography>
                </Box>
              ))}
            </Stack>
          )}
        </Section>
      )}

      {privacy.gallery && images.length > 0 && (
        <Section icon={<PhotoLibraryIcon fontSize="small" />} title={t('Gallery', 'المعرض')}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.75 }}>
            {images.slice(0, compact ? 4 : 8).map((src, index) => (
              <Box key={`${src}-${index}`} component="img" src={src} alt="" loading="lazy" sx={{ width: '100%', aspectRatio: '1/1', objectFit: 'cover', borderRadius: 1.5 }} />
            ))}
          </Box>
        </Section>
      )}

      <Typography variant="caption" color="text.secondary" align="center" sx={{ display: 'block', mt: 1 }}>
        {t('This is how patients see your profile.', 'هذه هي طريقة رؤية المرضى لملفك.')}
      </Typography>
    </Box>
  );
}
