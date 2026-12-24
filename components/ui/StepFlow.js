'use client';
import { Box, Button } from '@mui/material';

/**
 * The single step navigator used by authored forms (prescription/report, visits).
 * It shows one step at a time, keeps completed steps ticked, and stays reachable
 * while scrolling so the doctor always knows where they are.
 */
export default function StepFlow({ steps = [], value = 0, onChange, isArabic = true, sticky = true, sx = {} }) {
  return (
    <Box
      dir={isArabic ? 'rtl' : 'ltr'}
      role="tablist"
      aria-label={isArabic ? 'خطوات النموذج' : 'Form steps'}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.75,
        overflowX: 'auto',
        p: 0.75,
        borderRadius: 3,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        ...(sticky && {
          position: 'sticky',
          top: 82,
          zIndex: 40,
          boxShadow: '0 8px 22px -14px rgba(15, 23, 42, 0.28)',
        }),
        ...sx,
      }}
    >
      {steps.map((step, index) => {
        const active = index === value;
        return (
          <Button
            key={step.id || step.label || index}
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(index)}
            size="small"
            variant={active ? 'contained' : 'text'}
            sx={{
              borderRadius: 999,
              px: 1.5,
              py: 0.5,
              minHeight: 34,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              fontWeight: 800,
              fontSize: '0.8rem',
              color: active ? 'primary.contrastText' : step.done ? 'primary.main' : 'text.secondary',
              bgcolor: active ? 'primary.main' : step.done ? 'action.hover' : 'transparent',
              '&:hover': { bgcolor: active ? 'primary.dark' : 'action.hover' },
            }}
          >
            <Box
              component="span"
              sx={{
                display: 'inline-grid',
                flexShrink: 0,
                placeItems: 'center',
                width: 20,
                height: 20,
                mr: isArabic ? 0 : 0.75,
                ml: isArabic ? 0.75 : 0,
                borderRadius: '50%',
                fontSize: '0.68rem',
                fontWeight: 900,
                bgcolor: active ? 'rgba(255,255,255,0.24)' : step.done ? 'success.main' : 'action.selected',
                color: active ? 'inherit' : step.done ? '#fff' : 'text.secondary',
              }}
            >
              {step.done ? '✓' : index + 1}
            </Box>
            {step.label}
          </Button>
        );
      })}
    </Box>
  );
}
