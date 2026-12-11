import { Box, Button, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

export default function EmptyPrompt({ rtl, text, actionLabel, onAction }) {
  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 2.5,
        border: "1px dashed",
        borderColor: "divider",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 1,
      }}
    >
      <InfoOutlinedIcon sx={{ color: "text.disabled" }} />
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
        {text}
      </Typography>
      {onAction && (
        <Button variant="outlined" size="small" onClick={onAction} sx={{ borderRadius: 2, fontWeight: 700 }}>
          {actionLabel}
        </Button>
      )}
    </Box>
  );
}
