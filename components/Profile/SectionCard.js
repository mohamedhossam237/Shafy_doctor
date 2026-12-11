'use client';

import { Paper, Stack, Typography, Divider, Box, alpha } from "@mui/material";

/**
 * One surface style for every profile section. Kept intentionally quiet:
 * white card, hairline border, soft shadow — no glass gradients that break in
 * dark mode or on mobile GPUs.
 */
export default function SectionCard({ id, icon, title, action, rtl, dense, children, bleedTop }) {
  return (
    <Paper
      id={id}
      elevation={0}
      sx={{
        p: { xs: 2, sm: dense ? 2 : 2.5 },
        borderRadius: 3,
        mt: 0,
        height: '100%',
        minWidth: 0,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 1px 2px rgba(16,24,40,.04)',
        transition: 'border-color .2s ease, box-shadow .2s ease',
        '&:hover': { boxShadow: '0 10px 28px -22px rgba(15,23,42,.5)', borderColor: 'action.disabled' },
      }}
    >
      <Stack
        direction={rtl ? "row-reverse" : "row"}
        alignItems="center"
        justifyContent="space-between"
        spacing={1.5}
        sx={{ mb: children ? 1.75 : 0 }}
      >
        <Stack direction={rtl ? "row-reverse" : "row"} spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          {icon && (
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: 2,
                flexShrink: 0,
                display: 'grid',
                placeItems: 'center',
                bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
                color: 'primary.main',
                '& svg': { fontSize: 19 },
              }}
            >
              {icon}
            </Box>
          )}
          <Typography variant="subtitle1" fontWeight={800} sx={{ fontSize: { xs: 15, sm: 16 }, lineHeight: 1.3 }} noWrap>
            {title}
          </Typography>
        </Stack>
        {action}
      </Stack>
      {children && <Divider sx={{ mb: 2, opacity: 0.7 }} />}
      {children}
    </Paper>
  );
}
