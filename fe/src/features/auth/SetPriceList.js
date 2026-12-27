"use client";

import { useEffect, useRef, useState } from "react";
import { keyframes } from "@emotion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import AddIcon from "@mui/icons-material/Add";
import EditNoteIcon from "@mui/icons-material/EditNote";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { locales, useTranslation } from "@/i18n/useTranslation";
import PriceList from "@/features/content/PriceList";
import { getPriceList, savePriceList } from "@/features/content/priceListApi";
import { DEFAULT_UNIT, TABLE_KEYS, resolvePriceList, toPayload } from "@/features/content/priceListData";
import { pulseOrangeFieldSx } from "@/theme/pulseOrange";

// Mirror the API's limits.
const TEXT_MAX = 1000;
const NUMBER_MAX = 7;
const MAX_ROWS = 50;

// Same light silver as the area behind; white while editing.
const inputSx = {
  "& .MuiOutlinedInput-root": { bgcolor: "#eeeeee", "&.Mui-focused": { bgcolor: "#ffffff" } },
};

const reveal = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
`;

const pulse = keyframes`
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(0, 0, 0, 0.35); }
  50% { transform: scale(1.12); box-shadow: 0 0 0 10px rgba(0, 0, 0, 0); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(0, 0, 0, 0); }
`;

// Changes are saved when focus leaves the editor or the page closes.
function PriceListEditor({ initial, locale, onSave }) {
  const { t } = useTranslation();
  const [tables, setTables] = useState(initial);
  // Table key and row index awaiting delete confirmation; null means the dialog is closed.
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Refs let the unmount cleanup save the latest values.
  const tablesRef = useRef(tables);
  tablesRef.current = tables;
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const savedRef = useRef(JSON.stringify(toPayload(initial, locale)));

  const persist = (value = tablesRef.current) => {
    const payload = toPayload(value, locale);
    const json = JSON.stringify(payload);
    if (json === savedRef.current) return;
    savedRef.current = json;
    onSaveRef.current(payload);
  };

  useEffect(() => () => persist(), []);

  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) persist();
  };

  const setRow = (key, index, changes) =>
    setTables((prev) => ({
      ...prev,
      [key]: prev[key].map((row, i) => (i === index ? { ...row, ...changes } : row)),
    }));

  // Blank labels for every language keep the new row from picking up a default text; it is saved on blur.
  const addRow = (key) =>
    setTables((prev) => ({
      ...prev,
      [key]: [
        ...prev[key],
        {
          label: "",
          labels: Object.fromEntries(locales.map(({ code }) => [code, ""])),
          number: "",
          unit: DEFAULT_UNIT,
          isNew: true,
        },
      ],
    }));

  // A removed row cannot fire blur, so deleting saves right away.
  const removeRow = ({ key, index }) => {
    const next = { ...tables, [key]: tables[key].filter((_, i) => i !== index) };
    setTables(next);
    persist(next);
  };

  return (
    <Stack spacing={2} onBlur={handleBlur} sx={{ p: 1, borderRadius: 1, bgcolor: "#eeeeee" }}>
      {TABLE_KEYS.map((key) => (
        <Stack key={key} spacing={1}>
          <Typography
            sx={{
              px: 2,
              py: 1.25,
              borderRadius: 1,
              bgcolor: "grey.500",
              color: "common.white",
              fontWeight: 700,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              fontSize: "0.875rem",
            }}
          >
            {t(`priceList.tables.${key}.title`)}
          </Typography>
          {tables[key].map((row, index) => (
            <Stack key={index} direction="row" spacing={1}>
              <TextField
                label={t("setPriceList.rowLabel")}
                value={row.label}
                onChange={(e) => setRow(key, index, { label: e.target.value })}
                slotProps={{ htmlInput: { maxLength: TEXT_MAX } }}
                fullWidth
                size="small"
                // A field of a row added in this session keeps pulsing until it is filled in.
                sx={[inputSx, row.isNew && !row.label.trim() && pulseOrangeFieldSx]}
              />
              <TextField
                label={t("setPriceList.priceLabel")}
                value={row.number}
                onChange={(e) => setRow(key, index, { number: e.target.value.replace(/\D/g, "").slice(0, NUMBER_MAX) })}
                slotProps={{
                  htmlInput: { inputMode: "numeric", maxLength: NUMBER_MAX },
                  // The currency unit is fixed and cannot be edited.
                  input: { endAdornment: <InputAdornment position="end">{row.unit}</InputAdornment> },
                }}
                size="small"
                sx={[inputSx, { width: { xs: 170, sm: 220 }, flexShrink: 0 }, row.isNew && !row.number && pulseOrangeFieldSx]}
              />
              <Tooltip title={t("setPriceList.deleteRow")}>
                <IconButton
                  color="error"
                  onClick={() => setDeleteTarget({ key, index })}
                  aria-label={t("setPriceList.deleteRow")}
                >
                  <DeleteOutlinedIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          ))}
          <Stack direction="row">
            <Tooltip title={t("setPriceList.addRow")}>
              <span>
                <IconButton
                  size="small"
                  color="primary"
                  disabled={tables[key].length >= MAX_ROWS}
                  onClick={() => addRow(key)}
                  aria-label={t("setPriceList.addRow")}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      ))}
      <ConfirmDeleteDialog
        open={deleteTarget !== null}
        title={t("setPriceList.deleteRow")}
        text={t("setPriceList.deleteRowConfirm")}
        name={deleteTarget ? tables[deleteTarget.key][deleteTarget.index]?.label : ""}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          removeRow(deleteTarget);
          setDeleteTarget(null);
        }}
      />
    </Stack>
  );
}

export default function SetPriceList() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState(false);

  const { data: stored, isPending, isError: loadError } = useQuery({
    queryKey: ["priceList"],
    queryFn: getPriceList,
  });

  const mutation = useMutation({
    mutationFn: savePriceList,
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ["priceList"] });
      queryClient.setQueryData(["priceList"], next);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["priceList"] }),
  });

  return (
    <>
      <Tooltip title={t(preview ? "setPriceList.backToEdit" : "setPriceList.showPreview")} placement="right">
        <IconButton
          key={preview ? "edit" : "preview"}
          onClick={() => setPreview((value) => !value)}
          aria-label={t(preview ? "setPriceList.backToEdit" : "setPriceList.showPreview")}
          sx={{
            position: "fixed",
            top: { xs: "auto", md: 80 },
            bottom: { xs: 16, md: "auto" },
            left: 16,
            zIndex: "speedDial",
            color: "common.white",
            bgcolor: preview ? "secondary.main" : "primary.main",
            animation: `${pulse} 1.6s ease-in-out infinite`,
            "&:hover": { bgcolor: preview ? "secondary.dark" : "primary.dark" },
          }}
        >
          {preview ? <EditNoteIcon /> : <VisibilityIcon />}
        </IconButton>
      </Tooltip>
      {preview && (
        <Box sx={{ animation: `${reveal} 0.6s ease-out` }}>
          <PriceList />
        </Box>
      )}
      <Box
        sx={{
          display: preview ? "none" : "block",
          // Restarts each time display switches back from none.
          animation: `${reveal} 0.6s ease-out`,
          p: 2,
          mx: { md: "-3%" },
          bgcolor: "rgba(255, 255, 255, 0.8)",
          borderRadius: 2,
        }}
      >
        <Typography variant="h5" component="h1" gutterBottom>
          {t("setPriceList.title")}
        </Typography>

        <Stack spacing={1}>
          {isPending ? (
            <CircularProgress size={24} />
          ) : (
            <PriceListEditor
              key={locale}
              initial={resolvePriceList(stored, locale)}
              locale={locale}
              onSave={(payload) => mutation.mutate(payload)}
            />
          )}
          {loadError && <Alert severity="error">{t("setPriceList.loadFailed")}</Alert>}
          {mutation.isError && <Alert severity="error">{t("setPriceList.saveFailed")}</Alert>}
        </Stack>
      </Box>
    </>
  );
}
