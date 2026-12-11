import { Paper, Stack, Typography, Box, alpha } from "@mui/material";

export default function InfoTile({ icon, title, value, rtl }) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: 1.5,
        borderRadius: 2.5,
        height: "100%",
        bgcolor: "background.default",
        border: "1px solid",
        borderColor: "divider",
        transition: "border-color .2s ease, background-color .2s ease",
        "&:hover": { borderColor: "action.disabled" },
      }}
    >
      <Stack direction={rtl ? "row-reverse" : "row"} alignItems="center" spacing={1.25}>
        <Box
          sx={{
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: 2,
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
            color: "primary.main",
            display: "grid",
            placeItems: "center",
            "& svg": { fontSize: 19 },
          }}
        >
          {icon}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: "block", lineHeight: 1.4 }}>
            {title}
          </Typography>
          <Typography variant="body2" fontWeight={800} color="text.primary" noWrap title={String(value || "")}>
            {value || "—"}
          </Typography>
        </Box>
      </Stack>
    </Paper>
  );
}
