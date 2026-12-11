'use client';

import * as React from 'react';
import { Box, Button, Chip, Paper } from '@mui/material';

/**
 * Sticky segmented navigation. Horizontally scrollable on phones with snap,
 * equal-width segments on desktop. Icons are intentionally omitted: six
 * Arabic labels need the horizontal room more than the decoration.
 */
export default function ProfileTabs({ tabs = [], value, onChange, isArabic }) {
  return (
    <Paper
      elevation={0}
      sx={{
        position: 'sticky',
        top: { xs: 4, md: 12 },
        zIndex: 20,
        mb: { xs: 1.5, sm: 2 },
        p: 0.5,
        minWidth: 0,
        maxWidth: '100%',
        borderRadius: 2.5,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: '0 6px 18px -16px rgba(15,23,42,.55)',
        display: 'flex',
        gap: 0.5,
        overflowX: 'auto',
        scrollSnapType: 'x proximity',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <Button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            sx={{
              flex: { xs: '0 0 auto', md: '1 1 0' },
              scrollSnapAlign: 'start',
              borderRadius: 2,
              py: 0.65,
              px: { xs: 1.25, sm: 1.25 },
              minWidth: 0,
              fontSize: { xs: 12.5, sm: 13 },
              fontWeight: 800,
              whiteSpace: 'nowrap',
              color: active ? 'primary.main' : 'text.secondary',
              bgcolor: active ? 'action.selected' : 'transparent',
              '&:hover': { bgcolor: active ? 'action.selected' : 'action.hover' },
            }}
          >
            {tab.label}
            {tab.count > 0 && (
              <Chip
                size="small"
                label={tab.count}
                sx={{
                  display: { xs: 'none', sm: 'inline-flex' },
                  ml: isArabic ? 0 : 0.6,
                  mr: isArabic ? 0.6 : 0,
                  height: 17,
                  minWidth: 17,
                  fontSize: 10,
                  fontWeight: 800,
                  '& .MuiChip-label': { px: 0.4 },
                }}
              />
            )}
          </Button>
        );
      })}
      <Box sx={{ flex: 1 }} />
    </Paper>
  );
}
