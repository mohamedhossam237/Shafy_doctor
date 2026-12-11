'use client';

import * as React from 'react';
import {
  Avatar, Box, Button, Card, CardContent, CardMedia, Chip, IconButton, Paper, Stack, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import FavoriteIcon from '@mui/icons-material/Favorite';
import BookmarkBorderIcon from '@mui/icons-material/BookmarkBorder';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import LightbulbIcon from '@mui/icons-material/Lightbulb';
import ImageIcon from '@mui/icons-material/Image';

const TEMPLATES = {
  ar: [
    'نصيحة سريعة: شرب الماء بكمية كافية يوميًا يحسّن صحة الفم والأسنان.',
    'تذكير: الكشف الدوري كل ٦ أشهر يوفّر عليك علاجات أكبر.',
    'سؤال للمرضى: إيه أكتر حاجة بتضايقك في زيارات العيادة؟',
  ],
  en: [
    'Quick tip: drinking enough water every day improves oral health.',
    'Reminder: a checkup every 6 months saves bigger treatments later.',
    'Question for patients: what bothers you most about clinic visits?',
  ],
};

export default function PostsSection({ posts = [], isArabic, t, onSave, saving }) {
  const [text, setText] = React.useState('');
  const [image, setImage] = React.useState('');
  const [showImage, setShowImage] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const list = React.useMemo(
    () => (Array.isArray(posts) ? posts.filter(Boolean) : []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    [posts],
  );

  const commit = async (next) => {
    if (!onSave) return;
    setBusy(true);
    try { await onSave(next); } finally { setBusy(false); }
  };

  const add = async () => {
    const body = text.trim();
    if (!body) return;
    const post = {
      id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: body,
      image: image.trim() || '',
      createdAt: new Date().toISOString(),
      likes: 0,
      saves: 0,
    };
    await commit([post, ...list]);
    setText('');
    setImage('');
    setShowImage(false);
  };

  const toggle = async (post, key) => {
    const next = list.map((item) => (item.id === post.id
      ? { ...item, [key]: Math.max(0, Number(item[key] || 0) + (Number(item[`_${key}`]) ? -1 : 1)), [`_${key}`]: !item[`_${key}`] }
      : item));
    await commit(next);
  };

  const remove = async (post) => {
    if (typeof window !== 'undefined' && !window.confirm(t('Delete this post?', 'حذف المنشور؟'))) return;
    await commit(list.filter((item) => item.id !== post.id));
  };

  return (
    <Stack spacing={2}>
      <Paper elevation={0} sx={{ p: 2, borderRadius: 4, border: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1.25} alignItems="flex-start">
          <Avatar sx={{ bgcolor: 'primary.main', width: 38, height: 38 }}>{isArabic ? 'أنا' : 'Me'}</Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <TextField
              fullWidth
              multiline
              minRows={2}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={t('Share a tip, an update, or a before/after story…', 'شارك نصيحة أو تحديث أو قصة قبل/بعد…')}
              variant="outlined"
            />
            {showImage && (
              <TextField
                fullWidth
                size="small"
                sx={{ mt: 1 }}
                value={image}
                onChange={(event) => setImage(event.target.value)}
                placeholder={t('Image URL (optional)', 'لينك صورة (اختياري)')}
                inputProps={{ dir: 'ltr' }}
              />
            )}
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1, flexWrap: 'wrap' }} useFlexGap>
              <Tooltip title={t('Add image', 'أضف صورة')}>
                <IconButton size="small" onClick={() => setShowImage((value) => !value)} color={showImage ? 'primary' : 'default'}>
                  <ImageIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" color="text.secondary">{text.length}/600</Typography>
              <Button variant="contained" startIcon={<AddIcon />} onClick={add} disabled={!text.trim() || busy || saving} sx={{ borderRadius: 999, fontWeight: 800 }}>
                {t('Publish', 'انشر')}
              </Button>
            </Stack>
          </Box>
        </Stack>
        <Stack direction="row" spacing={0.75} sx={{ mt: 1.5, flexWrap: 'wrap' }} useFlexGap alignItems="center">
          <LightbulbIcon sx={{ fontSize: 16, color: 'warning.main' }} />
          {(TEMPLATES[isArabic ? 'ar' : 'en'] || []).map((template) => (
            <Chip key={template} size="small" label={template.length > 44 ? `${template.slice(0, 44)}…` : template} onClick={() => setText(template)} sx={{ maxWidth: 260 }} />
          ))}
        </Stack>
      </Paper>

      {list.length === 0 ? (
        <Paper elevation={0} sx={{ p: 4, borderRadius: 4, border: '1px dashed', borderColor: 'divider', textAlign: 'center' }}>
          <Typography color="text.secondary">{t('No posts yet. The first one makes the profile feel alive.', 'لا توجد منشورات بعد. أول منشور بيخلي الملف حي.')}</Typography>
        </Paper>
      ) : (
        list.map((post) => (
          <Card key={post.id} elevation={0} sx={{ borderRadius: 4, border: '1px solid', borderColor: 'divider' }}>
            <CardContent sx={{ pb: 1 }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 13, fontWeight: 800 }}>{isArabic ? 'د' : 'Dr'}</Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={800}>{t('Clinic post', 'منشور العيادة')}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {post.createdAt ? new Date(post.createdAt).toLocaleDateString(isArabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' }) : ''}
                  </Typography>
                </Box>
                <IconButton size="small" onClick={() => remove(post)}><DeleteOutlineIcon fontSize="small" /></IconButton>
              </Stack>
              <Typography variant="body1" sx={{ mt: 1.25, whiteSpace: 'pre-line', lineHeight: 1.7 }}>{post.text}</Typography>
            </CardContent>
            {post.image && (
              <CardMedia component="img" image={post.image} alt="" sx={{ maxHeight: 320, objectFit: 'cover' }} />
            )}
            <Stack direction="row" spacing={0.5} sx={{ px: 1.5, py: 0.75, borderTop: '1px solid', borderColor: 'divider' }}>
              <Button size="small" startIcon={post._likes ? <FavoriteIcon color="error" /> : <FavoriteBorderIcon />} onClick={() => toggle(post, 'likes')} sx={{ color: 'text.secondary' }}>
                {Number(post.likes || 0)}
              </Button>
              <Button size="small" startIcon={post._saves ? <BookmarkIcon color="primary" /> : <BookmarkBorderIcon />} onClick={() => toggle(post, 'saves')} sx={{ color: 'text.secondary' }}>
                {Number(post.saves || 0)}
              </Button>
            </Stack>
          </Card>
        ))
      )}
    </Stack>
  );
}
