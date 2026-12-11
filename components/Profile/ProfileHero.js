'use client';

// Social-style profile hero: cover, avatar, public identity line, stat strip
// and story highlights. Purely presentational — all data comes from the page.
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
        borderRadius: 5,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
        boxShadow: '0 24px 60px -32px rgba(15,23,42,.45)',
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          height: { xs: 132, sm: 168 },
          position: 'relative',
          background: 'linear-gradient(120deg, #0d47a1 0%, #1976d2 45%, #26a69a 100%)',
          '&:before': {
            content: '""',
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(circle at 18% 20%, rgba(255,255,255,.28) 0, transparent 42%), radial-gradient(circle at 82% 10%, rgba(255,255,255,.18) 0, transparent 38%)',
          },
          '&:after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
            opacity: 0.35,
          },
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ position: 'absolute', top: 12, insetInlineEnd: 12, insetInlineStart: 12, zIndex: 2, justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1 }}
        >
          <Tooltip title={t('Refresh', 'تحديث')}>
            <IconButton size="small" onClick={onRefresh} sx={{ color: 'white', bgcolor: 'rgba(255,255,255,.18)', '&:hover': { bgcolor: 'rgba(255,255,255,.3)' } }}>
              <RefreshIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button
            size="small"
            startIcon={<VisibilityIcon />}
            onClick={onPreview}
            sx={{ color: 'white', bgcolor: 'rgba(255,255,255,.18)', borderRadius: 999, fontWeight: 700, minWidth: 0, px: { xs: 1.25, sm: 2 }, '&:hover': { bgcolor: 'rgba(255,255,255,.3)' } }}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{t('Preview', 'معاينة')}</Box>
          </Button>
          <Button
            size="small"
            startIcon={<ShareIcon />}
            onClick={onShare}
            sx={{ color: 'white', bgcolor: 'rgba(255,255,255,.18)', borderRadius: 999, fontWeight: 700, minWidth: 0, px: { xs: 1.25, sm: 2 }, '&:hover': { bgcolor: 'rgba(255,255,255,.3)' } }}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{t('Share', 'مشاركة')}</Box>
          </Button>
          <Button
            size="small"
            startIcon={<EditIcon />}
            onClick={onEdit}
            sx={{ color: 'primary.main', bgcolor: 'white', borderRadius: 999, fontWeight: 800, minWidth: 0, px: { xs: 1.25, sm: 2 }, '&:hover': { bgcolor: 'grey.100' } }}
          >
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{t('Edit', 'تعديل')}</Box>
          </Button>
        </Stack>
      </Box>

      <Box sx={{ px: { xs: 2, md: 3 }, pb: 2.5 }}>
        <Stack
          direction={{ xs: 'column', sm: isArabic ? 'row-reverse' : 'row' }}
          spacing={{ xs: 1.5, sm: 2.5 }}
          alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
          sx={{ mt: { xs: -6, sm: -7 } }}
        >
          <Avatar
            src={avatarUrl || undefined}
            alt={doctor?.name_ar || 'Doctor'}
            sx={{
              width: { xs: 96, sm: 116 },
              height: { xs: 96, sm: 116 },
              bgcolor: 'background.paper',
              color: 'primary.main',
              fontWeight: 900,
              fontSize: '2rem',
              border: '4px solid',
              borderColor: 'background.paper',
              boxShadow: '0 12px 30px -12px rgba(15,23,42,.45)',
              zIndex: 2,
            }}
          >
            {(doctor?.name_ar || doctor?.name_en || 'Dr').slice(0, 2)}
          </Avatar>

          <Box sx={{ minWidth: 0, flex: 1, pt: { xs: 0, sm: 7 } }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="h5" fontWeight={900} noWrap title={doctor?.name_ar || doctor?.name_en || ''}>
                {doctor?.name_ar || doctor?.name_en || t('Doctor', 'الطبيب')}
              </Typography>
              {reviews > 0 && (
                <Chip
                  size="small"
                  icon={<StarIcon sx={{ fontSize: 15 }} />}
                  label={`${rating || '—'} (${reviews})`}
                  sx={{ fontWeight: 800, bgcolor: alpha('#ffb300', 0.16), color: '#b26a00' }}
                />
              )}
              {completion >= 100 && (
                <Chip size="small" color="success" icon={<CheckCircleIcon />} label={t('Complete', 'مكتمل')} />
              )}
            </Stack>
            <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.4 }}>
              <Typography variant="body2" color="text.secondary" fontWeight={600}>
                {identity || t('Add your specialty and city', 'أضف تخصصك ومدينتك')}
              </Typography>
              {doctor?.clinic?.address_ar || doctor?.city ? (
                <Stack direction="row" spacing={0.35} alignItems="center" sx={{ color: 'text.secondary' }}>
                  <PlaceIcon sx={{ fontSize: 15 }} />
                  <Typography variant="body2">{doctor?.city || doctor?.clinic?.address_ar}</Typography>
                </Stack>
              ) : null}
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: available ? 'success.main' : 'text.disabled' }} />
                <Typography variant="caption" color={available ? 'success.main' : 'text.secondary'} fontWeight={700}>
                  {available ? t('Available for booking', 'متاح للحجز') : t('Not accepting bookings', 'غير متاح للحجز')}
                </Typography>
              </Stack>
            </Stack>
          </Box>
        </Stack>

        {stats.length > 0 && (
          <Box
            sx={{
              mt: 2,
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(stats.length, 4)}, minmax(0, 1fr))`,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 3,
              overflow: 'hidden',
            }}
          >
            {stats.slice(0, 4).map((stat, index) => (
              <Box
                key={stat.key}
                sx={{
                  py: 1.25,
                  textAlign: 'center',
                  borderInlineStart: index ? '1px solid' : 0,
                  borderColor: 'divider',
                  bgcolor: index % 2 ? 'action.hover' : 'transparent',
                }}
              >
                <Typography variant="h6" fontWeight={900} lineHeight={1.2}>{stat.value}</Typography>
                <Typography variant="caption" color="text.secondary">{stat.label}</Typography>
              </Box>
            ))}
          </Box>
        )}

        {highlights.length > 0 && (
          <Stack
            direction={isArabic ? 'row-reverse' : 'row'}
            spacing={{ xs: 1.5, sm: 2.5 }}
            sx={{ mt: 2.25, overflowX: 'auto', pb: 0.5, '&::-webkit-scrollbar': { display: 'none' } }}
          >
            {highlights.map((item) => (
              <Box
                key={item.id}
                component="button"
                type="button"
                onClick={() => onHighlight?.(item.id)}
                sx={{
                  border: 0,
                  p: 0,
                  bgcolor: 'transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0.75,
                  flexShrink: 0,
                  '&:hover .highlight-ring': { borderColor: 'primary.main', transform: 'scale(1.04)' },
                }}
              >
                <Box
                  className="highlight-ring"
                  sx={{
                    width: 62,
                    height: 62,
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    color: 'primary.main',
                    border: '2px solid',
                    borderColor: 'divider',
                    background: 'linear-gradient(135deg, rgba(25,118,210,.12), rgba(38,166,154,.12))',
                    transition: 'transform .2s ease, border-color .2s ease',
                  }}
                >
                  {item.icon}
                </Box>
                <Typography variant="caption" fontWeight={700} color="text.secondary" align="center" sx={{ maxWidth: 78 }}>
                  {item.label}
                  {item.count > 0 ? ` · ${item.count}` : ''}
                </Typography>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Paper>
  );
}
