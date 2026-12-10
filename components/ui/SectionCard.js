'use client';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';

/**
 * One visual language for every dashboard/report/file card: a titled panel with a
 * single primary action, optional secondary actions and an optional alert.
 * Replaces the ad-hoc Paper/Stack blocks so spacing, borders and hierarchy match.
 */
export default function SectionCard({
  icon = null,
  title,
  subtitle,
  actions = null,
  alert = null,
  children,
  dense = false,
  sx = {},
  ...rest
}) {
  return (
    <Paper variant="outlined" sx={{ p: dense ? 2 : 2.5, borderRadius: 4, ...sx }} {...rest}>
      <Stack spacing={dense ? 1.5 : 2}>
        {(title || actions) && (
          <Stack direction="row" alignItems="center" spacing={1.25} useFlexGap flexWrap="wrap">
            {icon}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {title && <Typography variant="h6" fontWeight={800} sx={{ lineHeight: 1.25 }}>{title}</Typography>}
              {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
            </Box>
            {actions}
          </Stack>
        )}
        {alert}
        {children}
      </Stack>
    </Paper>
  );
}

/** A single, honest empty state: one line of copy and one call to action. */
export function EmptyState({ title, description, action = null, icon = null }) {
  return (
    <Stack alignItems="center" spacing={1} sx={{ py: 4, textAlign: 'center' }}>
      {icon}
      <Typography fontWeight={800}>{title}</Typography>
      {description && <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>{description}</Typography>}
      {action}
    </Stack>
  );
}

/** Soft warning strip used for safety alerts and mode notices. */
export function InlineAlert({ severity = 'warning', children, action = null }) {
  return <Alert severity={severity} action={action} sx={{ borderRadius: 3, fontWeight: 600 }}>{children}</Alert>;
}

/** A single primary action row: one filled button, the rest quiet. */
export function ActionRow({ primary, secondary = [], sx = {} }) {
  return (
    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={sx}>
      {primary}
      {secondary.map((action, index) => (
        <Button key={action.key || index} variant="outlined" {...action.props}>{action.label}</Button>
      ))}
    </Stack>
  );
}
