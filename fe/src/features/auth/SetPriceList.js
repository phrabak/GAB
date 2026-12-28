"use client";

import { useEffect, useRef, useState } from "react";
import { keyframes } from "@emotion/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import AddIcon from "@mui/icons-material/Add";
import EditNoteIcon from "@mui/icons-material/EditNote";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import { locales, useTranslation } from "@/i18n/useTranslation";
import PriceList from "@/features/content/PriceList";
import { getPriceList, savePriceList } from "@/features/content/priceListApi";
import { DEFAULT_UNIT, resolvePriceList, toPayload } from "@/features/content/priceListData";
import { pulseOrangeFieldSx } from "@/theme/pulseOrange";

// Mirror the API's limits.
const TEXT_MAX = 1000;
const NUMBER_MAX = 7;
const MAX_ROWS = 50;
const MAX_GROUPS = 20;

const GROUP_BG = "#fbfbfb";

// Silver fields, matching the title row; white while editing.
const inputSx = {
  "& .MuiOutlinedInput-root": { bgcolor: "#eeeeee", "&.Mui-focused": { bgcolor: "#ffffff" } },
};

// Price item fields share the group background.
const itemInputSx = {
  "& .MuiOutlinedInput-root": { bgcolor: GROUP_BG, "&.Mui-focused": { bgcolor: "#ffffff" } },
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
function PriceListEditor({ initial, locale, onSave, heading }) {
  const { t } = useTranslation();
  const [tables, setTables] = useState(initial);
  // Group index and row index awaiting delete confirmation; null means the dialog is closed.
  const [deleteTarget, setDeleteTarget] = useState(null);
  // Index of the group awaiting delete confirmation; null means the dialog is closed.
  const [deleteGroupIndex, setDeleteGroupIndex] = useState(null);
  // Drag-and-drop state: the group being dragged and the group it is currently over.
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const nextGroupId = useRef(0);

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

  const setRow = (group, index, changes) =>
    setTables((prev) =>
      prev.map((table, g) =>
        g === group ? { ...table, rows: table.rows.map((row, i) => (i === index ? { ...row, ...changes } : row)) } : table,
      ),
    );

  const setTitle = (group, title) =>
    setTables((prev) => prev.map((table, g) => (g === group ? { ...table, title } : table)));

  // Blank labels for every language keep the new row from picking up a default text; it is saved on blur.
  const addRow = (group) =>
    setTables((prev) =>
      prev.map((table, g) =>
        g === group
          ? {
              ...table,
              rows: [
                ...table.rows,
                {
                  label: "",
                  labels: Object.fromEntries(locales.map(({ code }) => [code, ""])),
                  number: "",
                  unit: DEFAULT_UNIT,
                  isNew: true,
                },
              ],
            }
          : table,
      ),
    );

  // A removed row cannot fire blur, so deleting saves right away.
  const removeRow = ({ group, index }) => {
    const next = tables.map((table, g) =>
      g === group ? { ...table, rows: table.rows.filter((_, i) => i !== index) } : table,
    );
    setTables(next);
    persist(next);
  };

  // Blank titles for every language keep the new group from picking up a default text; it is added at the top.
  const addGroup = () =>
    setTables((prev) => [
      {
        key: `g${Date.now().toString(36)}${nextGroupId.current++}`,
        title: "",
        titles: Object.fromEntries(locales.map(({ code }) => [code, ""])),
        rows: [],
        isNew: true,
      },
      ...prev,
    ]);

  // Removing and moving a group save right away, like rows.
  const removeGroup = (group) => {
    const next = tables.filter((_, g) => g !== group);
    setTables(next);
    persist(next);
  };

  const moveGroup = (from, to) => {
    const next = [...tables];
    next.splice(to, 0, ...next.splice(from, 1));
    setTables(next);
    persist(next);
  };

  const clearDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  // Only the handle is draggable, so text inside the fields stays selectable.
  const handleDragStart = (index) => (event) => {
    event.dataTransfer.effectAllowed = "move";
    // Firefox requires data to be set for the drag to start.
    event.dataTransfer.setData("text/plain", String(index));
    const row = event.currentTarget.parentElement;
    // The browser snapshots the row for the drag image, so the colour is set only for that moment.
    row.style.backgroundColor = "#ffcc80";
    event.dataTransfer.setDragImage(row, 0, 0);
    setTimeout(() => {
      row.style.backgroundColor = "";
    }, 0);
    setDragIndex(index);
  };

  const handleDragOver = (index) => (event) => {
    if (dragIndex === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (overIndex !== index) setOverIndex(index);
  };

  const handleDrop = (index) => (event) => {
    event.preventDefault();
    if (dragIndex !== null && dragIndex !== index) moveGroup(dragIndex, index);
    clearDrag();
  };

  return (
    <Stack spacing={1} onBlur={handleBlur}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        {heading}
        <Button size="small" startIcon={<AddIcon />} disabled={tables.length >= MAX_GROUPS} onClick={addGroup} sx={{ flexShrink: 0 }}>
          {t("setPriceList.addGroup")}
        </Button>
      </Stack>
      <Stack spacing={2}>
      {tables.map((table, group) => (
        <Stack
          key={table.key}
          spacing={1}
          onDragOver={handleDragOver(group)}
          onDrop={handleDrop(group)}
          sx={{
            pb: 1,
            overflow: "hidden",
            // Rows below the title row stay inset from the group edges.
            "& > :not(:first-of-type)": { mx: 1 },
            border: "1px solid",
            borderColor: "grey.500",
            borderRadius: 2,
            bgcolor: GROUP_BG,
            opacity: dragIndex === group ? 0.4 : 1,
            // Marks the drop position with a bar above the group.
            boxShadow:
              dragIndex !== null && overIndex === group && dragIndex !== group
                ? (theme) => `0 -2px 0 0 ${theme.palette.primary.main}`
                : "none",
          }}
        >
          <Stack direction="row" spacing={1} sx={{ p: 1, bgcolor: "#eeeeee", alignItems: "flex-start" }}>
            <Box
              draggable
              onDragStart={handleDragStart(group)}
              onDragEnd={clearDrag}
              aria-label={t("settings.moveService")}
              sx={{ mt: 1, display: "flex", cursor: "grab", color: "action.active", "&:active": { cursor: "grabbing" } }}
            >
              <DragIndicatorIcon />
            </Box>
            <TextField
              value={table.title}
              onChange={(e) => setTitle(group, e.target.value)}
              slotProps={{ htmlInput: { maxLength: TEXT_MAX, "aria-label": t("setPriceList.groupLabel") } }}
              multiline
              fullWidth
              size="small"
              // A field of a group added in this session keeps pulsing until it is filled in.
              sx={[inputSx, table.isNew && !table.title.trim() && pulseOrangeFieldSx]}
            />
            <Tooltip title={t("setPriceList.deleteGroup")}>
              <IconButton
                color="error"
                onClick={() => setDeleteGroupIndex(group)}
                aria-label={t("setPriceList.deleteGroup")}
              >
                <DeleteOutlinedIcon />
              </IconButton>
            </Tooltip>
          </Stack>
          {table.rows.map((row, index) => (
            <Stack key={index} direction="row" spacing={1}>
              <TextField
                label={t("setPriceList.rowLabel")}
                value={row.label}
                onChange={(e) => setRow(group, index, { label: e.target.value })}
                slotProps={{ htmlInput: { maxLength: TEXT_MAX } }}
                fullWidth
                size="small"
                // A field of a row added in this session keeps pulsing until it is filled in.
                sx={[itemInputSx, row.isNew && !row.label.trim() && pulseOrangeFieldSx]}
              />
              <TextField
                label={t("setPriceList.priceLabel")}
                value={row.number}
                onChange={(e) => setRow(group, index, { number: e.target.value.replace(/\D/g, "").slice(0, NUMBER_MAX) })}
                slotProps={{
                  htmlInput: { inputMode: "numeric", maxLength: NUMBER_MAX },
                  // The currency unit is fixed and cannot be edited.
                  input: { endAdornment: <InputAdornment position="end">{row.unit}</InputAdornment> },
                }}
                size="small"
                sx={[itemInputSx, { width: { xs: 170, sm: 220 }, flexShrink: 0 }, row.isNew && !row.number && pulseOrangeFieldSx]}
              />
              <Tooltip title={t("setPriceList.deleteRow")}>
                <IconButton
                  color="error"
                  onClick={() => setDeleteTarget({ group, index })}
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
                  disabled={table.rows.length >= MAX_ROWS}
                  onClick={() => addRow(group)}
                  aria-label={t("setPriceList.addRow")}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      ))}
      </Stack>
      <ConfirmDeleteDialog
        open={deleteTarget !== null}
        title={t("setPriceList.deleteRow")}
        text={t("setPriceList.deleteRowConfirm")}
        name={deleteTarget ? tables[deleteTarget.group].rows[deleteTarget.index]?.label : ""}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          removeRow(deleteTarget);
          setDeleteTarget(null);
        }}
      />
      <ConfirmDeleteDialog
        open={deleteGroupIndex !== null}
        title={t("setPriceList.deleteGroup")}
        text={t("setPriceList.deleteGroupConfirm")}
        name={deleteGroupIndex !== null ? tables[deleteGroupIndex]?.title : ""}
        onCancel={() => setDeleteGroupIndex(null)}
        onConfirm={() => {
          removeGroup(deleteGroupIndex);
          setDeleteGroupIndex(null);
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

  const heading = (
    <Typography variant="h5" component="h1">
      {t("setPriceList.title")}
    </Typography>
  );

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
          bgcolor: "#ffffff",
          borderRadius: 2,
          // Scales fonts, lines and spacing together.
          zoom: 0.93,
        }}
      >
        <Stack spacing={1}>
          {isPending ? (
            <>
              {heading}
              <CircularProgress size={24} />
            </>
          ) : (
            <PriceListEditor
              key={locale}
              heading={heading}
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
