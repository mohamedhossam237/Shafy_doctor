'use client';

import * as React from 'react';
import { Box, Button, Chip, Paper } from '@mui/material';

/**
 * Sticky segmented navigation for the profile. Keeps the long page grouped
 * into the same mental model as a social profile.
 */
export default function ProfileTabs({ tabs = [], value, onChange, isArabic }) {
  return (
    <Paper
      elevation={0}
      sx={{
        position: 'sticky',
        top: 8,
        zIndex: 20,
        mb: 2,
        p: 0.5,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        gap: 0.5,
        overflowX: 'auto',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <Button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            startIcon={tab.icon}
            sx={{
              flex: { xs: '0 0 auto', md: 1 },
              borderRadius: 2.5,
              py: 0.75,
              px: 1.5,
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
                sx={{ ml: isArabic ? 0 : 0.75, mr: isArabic ? 0.75 : 0, height: 18, fontSize: 11, fontWeight: 800 }}
              />
            )}
          </Button>
        );
      })}
      <Box sx={{ flex: 1 }} />
    </Paper>
  );
}
