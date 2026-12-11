'use client';

// Social-style profile identity card: cover, avatar, public identity line,
// stat strip, quick actions and story highlights. Vertical layout so it works
// as a sticky sidebar on desktop and a full-width card on mobile.
import * as React from 'react';
import {
  Avatar, Box, Button, Chip, IconButton, Paper, Stack, Tooltip, Typography, alpha,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import RefreshIcon from '@mui/icons-material/Refresh';
import VisibilityIcon from '@mui/icons-material/Visibility';
import ShareIcon from '@mui/icons-material/Share';
import PlaceIcon from '@mui/icons-material/Place';
import StarIcon from '@mui/icons-material/Star';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

const COVER = 'var(--dental-hero-gradient, linear-gradient(120deg, #0d47a1 0%, #1565c0 46%, #00897b 100%))';

function ActionIcon({ title, onClick, children, solid }) {
  return (
    <Tooltip title={title}>
      <IconButton
        size="small"
        onClick={onClick}
        aria-label={title}
        sx={{
          width: 32,
          height: 32,
          color: solid ? 'primary.main' : 'white',
          bgcolor: solid ? 'background.paper' : 'rgba(255,255,255,.2)',
          border: '1px solid',
          borderColor: solid ? 'transparent' : 'rgba(255,255,255,.28)',
          backdropFilter: 'blur(8px)',
          '&:hover': { bgcolor: solid ? 'grey.100' : 'rgba(255,255,255,.34)' },
        }}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}

export default function ProfileHero({
  doctor, isArabic, t, avatarUrl, stats = [], highlights = [], identity = '',
  available = true, onEdit, onPreview, onShare, onRefresh, onHighlight, completion = 0,
}) {
  const rating = Number(doctor?.rating || 0);
  const reviews = Number(doctor?.reviewsCount || (Array.isArray(doctor?.reviews) ? doctor.reviews.length : 0));
  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 4,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 1px 2px rgba(16,24,40,.04), 0 24px 48px -40px rgba(15,23,42,.55)',
      }}
    >
      <Box
        sx={{
          height: 92,
          position: 'relative',
          background: COVER,
          '&:before': {
            content: '""',
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(circle at 16% 18%, rgba(255,255,255,.32) 0, transparent 44%), radial-gradient(circle at 84% 4%, rgba(255,255,255,.2) 0, transparent 40%)',
          },
        }}
      >
        <Stack direction="row" spacing={0.75} sx={{ position: 'absolute', top: 8, insetInlineEnd: 8, zIndex: 1 }}>
          <ActionIcon title={t('Refresh', 'تحديث')} onClick={onRefresh}><RefreshIcon sx={{ fontSize: 17 }} /></ActionIcon>
          <ActionIcon title={t('Preview as a patient', 'معاينة كالمريض')} onClick={onPreview}><VisibilityIcon sx={{ fontSize: 17 }} /></ActionIcon>
          <ActionIcon title={t('Share profile', 'مشاركة الملف')} onClick={onShare}><ShareIcon sx={{ fontSize: 17 }} /></ActionIcon>
          <ActionIcon title={t('Edit profile', 'تعديل الملف')} onClick={onEdit} solid><EditIcon sx={{ fontSize: 17 }} /></ActionIcon>
        </Stack>
      </Box>

      <Box sx={{ px: 2, pb: 2, textAlign: 'center' }}>
        <Avatar
          src={avatarUrl || undefined}
          alt={doctor?.name_ar || 'Doctor'}
          sx={{
            width: 92,
            height: 92,
            mx: 'auto',
            mt: '-46px',
            bgcolor: 'background.paper',
            color: 'primary.main',
            fontWeight: 900,
            fontSize: '1.65rem',
            border: '4px solid',
            borderColor: 'background.paper',
            boxShadow: '0 10px 24px -12px rgba(15,23,42,.5)',
            position: 'relative',
          }}
        >
          {(doctor?.name_ar || doctor?.name_en || 'Dr').slice(0, 2)}
        </Avatar>

        <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
          <Typography variant="h6" fontWeight={900} sx={{ fontSize: { xs: 18, sm: 20 }, lineHeight: 1.25 }} noWrap title={doctor?.name_ar || doctor?.name_en || ''}>
            {doctor?.name_ar || doctor?.name_en || t('Doctor', 'الطبيب')}
          </Typography>
          {completion >= 100 && (
            <Tooltip title={t('Profile complete', 'ملف مكتمل')}>
              <CheckCircleIcon sx={{ fontSize: 17, color: 'success.main' }} />
            </Tooltip>
          )}
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center" justifyContent="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
          {reviews > 0 && (
            <Chip
              size="small"
              icon={<StarIcon sx={{ fontSize: 14, color: '#f5a623 !important' }} />}
              label={`${rating || '—'} · ${reviews}`}
              sx={{ height: 22, fontWeight: 800, bgcolor: alpha('#f5a623', 0.12), color: '#a86000' }}
            />
          )}
          <Chip
            size="small"
            icon={<Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: available ? 'success.main' : 'text.disabled', ml: 0.75 }} />}
            label={available ? t('Available', 'متاح للحجز') : t('Not accepting', 'غير متاح')}
            variant="outlined"
            sx={{ height: 22, fontWeight: 700, color: available ? 'success.dark' : 'text.secondary', borderColor: 'divider' }}
          />
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, lineHeight: 1.6 }}>
          {identity || t('Add your specialty and city', 'أضف تخصصك ومدينتك')}
        </Typography>
        {(doctor?.city || doctor?.clinic?.address_ar || doctor?.clinics?.[0]?.address_ar) && (
          <Stack direction="row" spacing={0.35} alignItems="center" justifyContent="center" sx={{ color: 'text.secondary', mt: 0.25 }}>
            <PlaceIcon sx={{ fontSize: 14 }} />
            <Typography variant="caption" noWrap>{doctor?.city || doctor?.clinic?.address_ar || doctor?.clinics?.[0]?.address_ar}</Typography>
          </Stack>
        )}

        {stats.length > 0 && (
          <Box
            sx={{
              mt: 2,
              display: 'grid',
              gridTemplateColumns: `repeat(${stats.length > 2 ? 2 : Math.max(stats.length, 1)}, minmax(0, 1fr))`,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2.5,
              overflow: 'hidden',
            }}
          >
            {stats.slice(0, 4).map((stat, index) => (
              <Box
                key={stat.key}
                sx={{
                  py: 1.1,
                  px: 1,
                  textAlign: 'center',
                  borderTop: index > 1 ? '1px solid' : 0,
                  borderInlineStart: index % 2 ? '1px solid' : 0,
                  borderColor: 'divider',
                  bgcolor: index % 2 ? 'action.hover' : 'transparent',
                }}
              >
                <Typography variant="subtitle1" fontWeight={900} lineHeight={1.2} sx={{ fontVariantNumeric: 'tabular-nums' }}>{stat.value}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>{stat.label}</Typography>
              </Box>
            ))}
          </Box>
        )}

        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
          <Button
            fullWidth
            size="small"
            variant="outlined"
            startIcon={<VisibilityIcon />}
            onClick={onPreview}
            sx={{ borderRadius: 2, fontWeight: 700, py: 0.75 }}
          >
            {t('Preview', 'معاينة')}
          </Button>
          <Button
            fullWidth
            size="small"
            variant="contained"
            startIcon={<ShareIcon />}
            onClick={onShare}
            sx={{ borderRadius: 2, fontWeight: 800, py: 0.75 }}
          >
            {t('Share', 'مشاركة')}
          </Button>
        </Stack>
      </Box>

      {highlights.length > 0 && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', px: 1.5, py: 1.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1 }}>
            {highlights.map((item) => (
              <Box
                key={item.id}
                component="button"
                type="button"
                onClick={() => onHighlight?.(item.id)}
                sx={{
                  border: 0,
                  bgcolor: 'transparent',
                  cursor: 'pointer',
                  p: 0.5,
                  borderRadius: 2,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0.5,
                  '&:hover .highlight-ring': { borderColor: 'primary.main', bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1) },
                }}
              >
                <Box
                  className="highlight-ring"
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'primary.main',
                    border: '1.5px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.default',
                    transition: 'all .2s ease',
                    '& svg': { fontSize: 20 },
                  }}
                >
                  {item.icon}
                </Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} align="center" sx={{ fontSize: 10.5, lineHeight: 1.3 }}>
                  {item.label}{item.count > 0 ? ` · ${item.count}` : ''}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Paper>
  );
}
