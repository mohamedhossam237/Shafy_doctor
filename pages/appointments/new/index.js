// /pages/appointments/new.js — add-or-select patient + additional fees + synced doctor timing + clinic selection
"use client";

import * as React from "react";
import { useRouter } from "next/router";
import {
  Container,
  Box,
  Stack,
  Typography,
  Paper,
  TextField,
  Button,
  Snackbar,
  Alert,
  Autocomplete,
  CircularProgress,
  Divider,
  MenuItem,
  FormControlLabel,
  Checkbox,
  InputAdornment,
  Grid,
  Chip,
  IconButton,
} from "@mui/material";

import Protected from "@/components/Protected";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/providers/AuthProvider";

import { db } from "@/lib/firebase";
import {
  collection,
  getDocs,
  getDoc,
  query,
  where,
  serverTimestamp,
  doc,
} from "firebase/firestore";
import { addDoc } from "@/lib/offlineFirestore";

import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";
import PersonAddAlt1Icon from "@mui/icons-material/PersonAddAlt1";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import LocalHospitalIcon from "@mui/icons-material/LocalHospital";
import MonetizationOnIcon from "@mui/icons-material/MonetizationOn";
import NoteAltIcon from "@mui/icons-material/NoteAlt";

/* ---------------- helpers ---------------- */
const pad = (n) => String(n).padStart(2, "0");
const toYMD = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekdayKey = (date) =>
  ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][date.getDay()];
const parseDayRanges = (val) => {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : String(val).split(",");
  const toMin = (s) => {
    const [h, m] = s.split(":").map((x) => parseInt(x, 10));
    return (isFinite(h) ? h : 0) * 60 + (isFinite(m) ? m : 0);
  };
  const out = [];
  for (const raw of arr) {
    const [a, b] = String(raw).trim().split("-");
    if (a && b) out.push([toMin(a.trim()), toMin(b.trim())]);
  }
  return out;
};
const buildSlotsForRanges = (ranges, stepMin = 30) => {
  const slots = [];
  for (const [start, end] of ranges) {
    for (let t = start; t + stepMin <= end; t += stepMin) {
      const hh = Math.floor(t / 60);
      const mm = t % 60;
      slots.push(`${pad(hh)}:${pad(mm)}`);
    }
  }
  return slots;
};
const toRangeStringFromHoursDay = (dayObj) => {
  if (!dayObj || dayObj.open !== true) return "";
  const start = dayObj.start || "09:00";
  const end = dayObj.end || "17:00";
  return `${start}-${end}`;
};
const deriveDurationMinutes = (sourceObj) => {
  const pick = (...vals) => {
    for (const v of vals) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return null;
  };
  // doctor root fields
  const root = pick(
    sourceObj?.appointmentDuration,
    sourceObj?.slotMinutes,
    sourceObj?.slot_duration,
    sourceObj?.durationMinutes,
    sourceObj?.duration
  );
  if (root) return root;
  // working hours object may carry appointmentDuration
  const wh =
    sourceObj?.working_hours ||
    sourceObj?.workingHours ||
    sourceObj?.clinic?.working_hours ||
    sourceObj?.clinic?.workingHours;
  if (wh && typeof wh === "object") {
    const whDur = pick(
      wh.appointmentDuration,
      wh.slotMinutes,
      wh.slot_duration,
      wh.durationMinutes,
      wh.duration
    );
    if (whDur) return whDur;
  }
  return 30; // sensible default
};
const normalizeHoursFromAny = (sourceObj) => {
  if (!sourceObj || typeof sourceObj !== "object") {
    return { sun: "", mon: "", tue: "", wed: "", thu: "", fri: "", sat: "" };
  }
  const src =
    sourceObj.working_hours ||
    sourceObj.workingHours ||
    (sourceObj.clinic &&
      (sourceObj.clinic.working_hours || sourceObj.clinic.workingHours)) ||
    null;
  if (src && typeof src === "object" && typeof src.sun === "string") return src;
  if (src && typeof src === "object" && typeof src.sun === "object") {
    const out = {};
    for (const k of ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]) {
      out[k] = toRangeStringFromHoursDay(src[k]);
    }
    return out;
  }
  return { sun: "", mon: "", tue: "", wed: "", thu: "", fri: "", sat: "" };
};

/* ---------------- page ---------------- */
export default function NewAppointmentPage() {
  const router = useRouter();
  const { user } = useAuth();

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith("ar");
    if (q.ar) return q.ar === "1" || String(q.ar).toLowerCase() === "true";
    return false;
  }, [router?.query]);

  /* patients */
  const [loadingPatients, setLoadingPatients] = React.useState(false);
  const [patients, setPatients] = React.useState([]);
  const [selectedPatient, setSelectedPatient] = React.useState(null);
  const [addNewPatient, setAddNewPatient] = React.useState(false);
  const [newPatientName, setNewPatientName] = React.useState("");
  const [newPatientPhone, setNewPatientPhone] = React.useState("");
  const [newPatientRelation, setNewPatientRelation] = React.useState("himself");
  const [newPatientLinkedTo, setNewPatientLinkedTo] = React.useState(null);
  const [showRelationPicker, setShowRelationPicker] = React.useState(false);

  /* doctor & clinic */
  const [doctor, setDoctor] = React.useState(null);
  const [clinics, setClinics] = React.useState([]);
  const [extraServices, setExtraServices] = React.useState([]); // Loaded from doctor.extraServices
  const [selectedClinicId, setSelectedClinicId] = React.useState("");
  const [hours, setHours] = React.useState(null);
  const [slotMinutes, setSlotMinutes] = React.useState(30);

  /* appointment form */
  const [dateStr, setDateStr] = React.useState(toYMD(new Date()));
  const [timeStr, setTimeStr] = React.useState("");
  const [note, setNote] = React.useState("");
  const [appointmentType, setAppointmentType] = React.useState("checkup"); // checkup | followup
  const [additionalFees, setAdditionalFees] = React.useState("");
  const [extraServiceName, setExtraServiceName] = React.useState(""); // Service name/reason (mandatory if fees > 0)
  const [totalAmount, setTotalAmount] = React.useState(0);

  /* available slots */
  const [availableSlots, setAvailableSlots] = React.useState([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);

  /* ui */
  const [error, setError] = React.useState("");
  const [successMsg, setSuccessMsg] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  /* ---- Load doctor ---- */
  React.useEffect(() => {
    if (!user?.uid) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, "doctors", String(user.uid)));
        if (!snap.exists()) return;
        const d = { id: snap.id, ...snap.data() };
        setDoctor(d);
        setClinics(d.clinics || []);
        // Load extra services (filter active ones)
        const services = (d.extraServices || []).filter((s) => s.active !== false);
        setExtraServices(services);
        if (d.clinics?.length === 1) setSelectedClinicId(d.clinics[0].id);
        setHours(normalizeHoursFromAny(d));
        setSlotMinutes(deriveDurationMinutes(d));
        setTotalAmount(Number(d.checkupPrice || 0));
      } catch (err) {
        console.error(err);
      }
    })();
  }, [user?.uid]);

  /* ---- Load patients ---- */
  const loadPatients = async () => {
    if (!user?.uid) return;
    setLoadingPatients(true);
    try {
      const qRef = query(collection(db, "patients"), where("registeredBy", "==", user.uid));
      const snap = await getDocs(qRef);
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setPatients(rows);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingPatients(false);
    }
  };

  /* ---- Load available slots ---- */
  React.useEffect(() => {
    if (!doctor || !dateStr) return;
    setLoadingSlots(true);
    (async () => {
      try {
        const d = new Date(dateStr + "T00:00:00");
        const weekday = weekdayKey(d);
        const ranges = parseDayRanges(hours?.[weekday]);
        const step = Number(slotMinutes) > 0 ? Number(slotMinutes) : 30;
        let slots = buildSlotsForRanges(ranges, step);

        // Fetch booked appointments for doctor on that date
        const qRef = query(
          collection(db, "appointments"),
          where("doctorId", "==", user.uid),
          where("date", "==", dateStr)
        );
        const snap = await getDocs(qRef);
        const bookedTimes = snap.docs.map((doc) => doc.data().time);

        // Remove booked slots
        const available = slots.filter((s) => !bookedTimes.includes(s));
        setAvailableSlots(available);
      } catch (e) {
        console.error(e);
        setAvailableSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    })();
  }, [doctor, dateStr, hours, user?.uid, slotMinutes]);

  /* ---- Update total ---- */
  React.useEffect(() => {
    let base = 0;
    if (appointmentType === "checkup") {
      base = Number(doctor?.checkupPrice || 0);
    } else {
      base = Number(doctor?.followUpPrice || 0);
    }
    const extra = Number(additionalFees || 0);
    setTotalAmount(base + extra);
  }, [doctor?.checkupPrice, doctor?.followUpPrice, additionalFees, appointmentType]);

  /* ---- Submit ---- */
  async function handleSubmit(e) {
    e.preventDefault();
    if (!user?.uid) return;

    let patientId = selectedPatient?.id;
    let patientName = selectedPatient?.name || "";
    let patientPhone = selectedPatient?.phone || "";

    if (addNewPatient) {
      if (!newPatientName.trim() || !newPatientPhone.trim()) {
        setError(isArabic ? "الرجاء إدخال اسم ورقم المريض" : "Please enter name and phone");
        return;
      }
      
      const normalizePhone = (raw = '') => {
        const s = String(raw || '').trim();
        if (!s) return '';
        const d = s.replace(/\D/g, '');
        if (!d) return '';
        let phoneDigits = d.replace(/^0+/, '');
        if (phoneDigits.startsWith('20')) {
          return `+${phoneDigits}`;
        } else {
          return `+20${phoneDigits}`;
        }
      };
      const normalizedPhone = normalizePhone(newPatientPhone);

      // Check if a patient with the same name already exists for this doctor
      const patientsCol = collection(db, 'patients');
      const nameQuery = query(
        patientsCol,
        where('associatedDoctors', 'array-contains', user.uid),
        where('name', '==', newPatientName.trim())
      );
      const nameSnap = await getDocs(nameQuery);
      
      if (!nameSnap.empty) {
        setError(isArabic ? 'يوجد مريض بهذا الاسم بالفعل في قائمتك.' : 'A patient with this name already exists in your list.');
        return;
      }

      // Check if the phone number already exists for this doctor
      const phoneQuery = query(
        patientsCol,
        where('associatedDoctors', 'array-contains', user.uid),
        where('phone', '==', normalizedPhone)
      );
      const phoneSnap = await getDocs(phoneQuery);

      if (!phoneSnap.empty && !showRelationPicker) {
        const primary = phoneSnap.docs.find(d => d.data().familyRelation === 'himself') || phoneSnap.docs[0];
        setNewPatientLinkedTo(primary.id);
        setShowRelationPicker(true);
        return;
      }

      const pRef = await addDoc(collection(db, "patients"), {
        name: newPatientName.trim(),
        phone: normalizedPhone,
        familyRelation: newPatientRelation,
        linkedTo: newPatientLinkedTo || null,
        registeredBy: user.uid,
        associatedDoctors: [user.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      patientId = pRef.id;
      patientName = newPatientName.trim();
      patientPhone = normalizedPhone;
    } else if (!selectedPatient) {
      setError(isArabic ? "الرجاء اختيار مريض" : "Please select a patient");
      return;
    }

    if (!dateStr || !timeStr) {
      setError(isArabic ? "اختر التاريخ والوقت" : "Please choose date & time");
      return;
    }

    if (!selectedClinicId) {
      setError(isArabic ? "الرجاء اختيار العيادة" : "Please select a clinic");
      return;
    }

    // Validate extra service name if additional fees are provided
    const feesAmount = Number(additionalFees || 0);
    if (feesAmount > 0 && !extraServiceName.trim()) {
      setError(isArabic ? "الرجاء إدخال سبب الرسوم الإضافية" : "Please enter the reason for additional fees");
      return;
    }

    // Check for duplicates (same doctor, date, time)
    try {
      setSubmitting(true);
      
      const qDup = query(
        collection(db, "appointments"),
        where("doctorId", "==", user.uid),
        where("date", "==", dateStr),
        where("time", "==", timeStr),
        where("status", "!=", "cancelled")
      );
      const snapDup = await getDocs(qDup);
      if (!snapDup.empty) {
        setSubmitting(false);
        setError(isArabic ? "هذا الموعد محجوز بالفعل" : "This slot is already booked");
        return;
      }
    } catch (err) {
      console.error("Duplicate check error:", err);
      // We continue if check fails? Better to stop to be safe, or warn? 
      // Let's stop and show error.
      setSubmitting(false);
      setError(isArabic ? "حدث خطأ أثناء التحقق من الموعد" : "Error checking slot availability");
      return;
    }

    try {
      setSubmitting(true);
      
      // Prepare extra fees as an array (matching the format used elsewhere)
      const extraFeesData = feesAmount > 0 && extraServiceName.trim()
        ? [{
            name: extraServiceName.trim(),
            name_ar: extraServiceName.trim(), // For backward compatibility
            name_en: extraServiceName.trim(),
            amount: feesAmount,
            price: feesAmount, // Also save as price for consistency
          }]
        : [];

      await addDoc(collection(db, "appointments"), {
        doctorId: user.uid,
        doctorName_ar: doctor?.name_ar || "",
        doctorName_en: doctor?.name_en || "",
        doctorPrice: appointmentType === "checkup" ? (doctor?.checkupPrice || 0) : (doctor?.followUpPrice || 0),
        appointmentType,
        additionalFees: feesAmount, // Keep for backward compatibility
        extraFees: extraFeesData, // Save as extra services array
        totalAmount,
        clinicId: selectedClinicId,
        date: dateStr,
        time: timeStr,
        patientUid: patientId,
        patientName,
        patientPhone,
        familyRelation: addNewPatient ? newPatientRelation : (selectedPatient?.familyRelation || 'himself'),
        patientId, // Added for new data schema
        note: note.trim(),
        status: "confirmed",
        source: 'Doctor_app', // Tag to identify bookings from doctor app
        fromDoctorApp: true, // Boolean flag for easy filtering
        createdAt: serverTimestamp(),
      });

      setSuccessMsg(isArabic ? "تم إنشاء الموعد بنجاح ✅" : "Appointment created successfully ✅");
      setAddNewPatient(false);
      setNewPatientName("");
      setNewPatientPhone("");
      setNewPatientRelation("himself");
      setNewPatientLinkedTo(null);
      setShowRelationPicker(false);
      setSelectedPatient(null);
      setAdditionalFees("");
      setExtraServiceName("");
      setTimeStr("");
      setNote("");
      setSelectedClinicId("");
    } catch (e) {
      console.error(e);
      setError(e.message || (isArabic ? "فشل في إنشاء الموعد" : "Failed to create appointment"));
    } finally {
      setSubmitting(false);
    }
  }

  const backHref = `/appointments${isArabic ? "?lang=ar" : ""}`;

  return (
    <Protected>
      <AppLayout>
        <Container maxWidth="sm">
          <Stack spacing={2} sx={{ mt: 2 }}>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="h5" fontWeight={700}>
                {isArabic ? "إنشاء موعد جديد" : "Create New Appointment"}
              </Typography>
              <Button variant="text" onClick={() => router.push(backHref)}>
                {isArabic ? "العودة" : "Back"}
              </Button>
            </Stack>

            <Paper sx={{ p: 2.5, borderRadius: 2 }}>
              <form onSubmit={handleSubmit}>
                <Stack spacing={2}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={addNewPatient}
                        onChange={(e) => setAddNewPatient(e.target.checked)}
                      />
                    }
                    label={isArabic ? "إضافة مريض جديد" : "Add new patient"}
                  />

                  {!addNewPatient ? (
                    <Autocomplete
                      onOpen={loadPatients}
                      options={patients}
                      loading={loadingPatients}
                      getOptionLabel={(o) => {
                        const name = o.name || (isArabic ? 'بدون اسم' : 'Unnamed');
                        const r = o.familyRelation;
                        if (!r || r === 'himself') return name;
                        const relLabel = (() => {
                          if (!isArabic) return r.charAt(0).toUpperCase() + r.slice(1);
                          const map = { son: 'ابن', wife: 'زوجة', mom: 'أم', dad: 'أب' };
                          return map[r] || r;
                        })();
                        return `${name} (${relLabel})`;
                      }}
                      isOptionEqualToValue={(a, b) => a?.id === b?.id}
                      value={selectedPatient}
                      onChange={(_, v) => setSelectedPatient(v)}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label={isArabic ? "المريض" : "Patient"}
                          placeholder={isArabic ? "ابحث عن مريض..." : "Search patient..."}
                          InputProps={{
                            ...params.InputProps,
                            endAdornment: (
                              <>
                                {loadingPatients ? <CircularProgress size={18} /> : null}
                                {params.InputProps.endAdornment}
                              </>
                            ),
                          }}
                        />
                      )}
                    />
                  ) : (
                    <Stack spacing={1}>
                      <TextField
                        label={isArabic ? "اسم المريض" : "Patient Name"}
                        value={newPatientName}
                        onChange={(e) => setNewPatientName(e.target.value)}
                      />
                      <TextField
                        label={isArabic ? "رقم الهاتف" : "Phone Number"}
                        value={newPatientPhone}
                        onChange={(e) => setNewPatientPhone(e.target.value)}
                      />
                      {showRelationPicker && (
                        <Box sx={{ p: 1.5, borderRadius: 1.5, bgcolor: 'rgba(255, 152, 0, 0.05)', border: '1px solid', borderColor: 'warning.light' }}>
                          <Typography variant="caption" fontWeight={700} color="warning.main" display="block" gutterBottom>
                            {isArabic ? 'رقم الهاتف مسجل بالفعل. ما صلة القرابة؟' : 'Phone already registered. What is the relation?'}
                          </Typography>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            value={newPatientRelation}
                            onChange={(e) => setNewPatientRelation(e.target.value)}
                          >
                            <MenuItem value="himself">{isArabic ? 'نفسه' : 'Himself'}</MenuItem>
                            <MenuItem value="son">{isArabic ? 'ابن' : 'Son'}</MenuItem>
                            <MenuItem value="wife">{isArabic ? 'زوجة' : 'Wife'}</MenuItem>
                            <MenuItem value="mom">{isArabic ? 'أم' : 'Mom'}</MenuItem>
                            <MenuItem value="dad">{isArabic ? 'أب' : 'Dad'}</MenuItem>
                          </TextField>
                        </Box>
                      )}
                    </Stack>
                  )}

                  <Divider />

                  {/* Clinic selection */}
                  {clinics.length > 0 && (
                    <TextField
                      select
                      label={isArabic ? "العيادة" : "Clinic"}
                      value={selectedClinicId}
                      onChange={(e) => {
                        setSelectedClinicId(e.target.value);
                        const selected = clinics.find((c) => c.id === e.target.value);
                        setHours(normalizeHoursFromAny(selected));
                      }}
                    >
                      {clinics.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {isArabic ? c.name_ar || c.name_en : c.name_en || c.name_ar}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}

                  <Divider />

                  {/* Appointment Type Selection */}
                  <Stack direction="row" spacing={2} alignItems="center">
                    <Typography variant="subtitle2" sx={{ minWidth: 80 }}>
                      {isArabic ? "نوع الكشف:" : "Type:"}
                    </Typography>
                    <Stack direction="row" spacing={1}>
                      <Button
                        variant={appointmentType === "checkup" ? "contained" : "outlined"}
                        onClick={() => setAppointmentType("checkup")}
                        size="small"
                        sx={{
                          borderRadius: 4,
                          textTransform: "none",
                          boxShadow: "none",
                        }}
                      >
                        {isArabic ? "كشف جديد" : "Examination"}
                      </Button>
                      <Button
                        variant={appointmentType === "followup" ? "contained" : "outlined"}
                        onClick={() => setAppointmentType("followup")}
                        size="small"
                        sx={{
                          borderRadius: 4,
                          textTransform: "none",
                          boxShadow: "none",
                        }}
                      >
                        {isArabic ? "إعادة كشف" : "Re-examination"}
                      </Button>
                    </Stack>
                  </Stack>

                  <TextField
                    label={isArabic ? "التاريخ" : "Date"}
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ min: toYMD(new Date()) }}
                  />

                  <TextField
                    select
                    label={isArabic ? "الوقت" : "Time"}
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    disabled={loadingSlots}
                    helperText={
                      loadingSlots
                        ? isArabic
                          ? "جاري تحميل المواعيد..."
                          : "Loading slots..."
                        : ""
                    }
                  >
                    {availableSlots.map((s) => (
                      <MenuItem key={s} value={s}>
                        {s}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    label={isArabic ? "رسوم إضافية" : "Additional Fees"}
                    type="number"
                    value={additionalFees}
                    onChange={(e) => {
                      setAdditionalFees(e.target.value);
                      // Clear service name if fees are cleared
                      if (!e.target.value || Number(e.target.value) === 0) {
                        setExtraServiceName("");
                      }
                    }}
                    InputProps={{
                      startAdornment: <InputAdornment position="start">EGP</InputAdornment>,
                    }}
                  />

                  {/* Extra Service Name/Reason (mandatory if fees > 0) */}
                  {Number(additionalFees || 0) > 0 && (
                    <Autocomplete
                      freeSolo
                      options={extraServices.map((s) => (isArabic ? s.name_ar : s.name_en) || s.name_ar || s.name_en || "")}
                      value={extraServiceName}
                      onChange={(_, newValue) => {
                        setExtraServiceName(newValue || "");
                        // Auto-fill price if selecting from existing services
                        if (newValue) {
                          const selected = extraServices.find(
                            (s) => (isArabic ? s.name_ar : s.name_en) === newValue || s.name_ar === newValue || s.name_en === newValue
                          );
                          if (selected && selected.price) {
                            setAdditionalFees(String(selected.price));
                          }
                        }
                      }}
                      onInputChange={(_, newValue) => setExtraServiceName(newValue)}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label={isArabic ? "سبب الرسوم الإضافية (مطلوب)" : "Reason for Additional Fees (Required)"}
                          required
                          error={!extraServiceName.trim()}
                          helperText={
                            !extraServiceName.trim()
                              ? (isArabic ? "هذا الحقل مطلوب عند إضافة رسوم إضافية" : "This field is required when adding additional fees")
                              : ""
                          }
                        />
                      )}
                    />
                  )}

                  <TextField
                    label={isArabic ? "الإجمالي" : "Total"}
                    value={totalAmount}
                    InputProps={{
                      readOnly: true,
                      startAdornment: <InputAdornment position="start">EGP</InputAdornment>,
                    }}
                  />

                  <TextField
                    label={isArabic ? "ملاحظات (اختياري)" : "Notes (optional)"}
                    multiline
                    minRows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />

                  <Divider />

                  <Stack direction="row" justifyContent="flex-end" spacing={1.5}>
                    <Button variant="outlined" onClick={() => router.push(backHref)}>
                      {isArabic ? "إلغاء" : "Cancel"}
                    </Button>
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={submitting}
                      sx={{ backgroundColor: "#5D4042", "&:hover": { backgroundColor: "#7b5557" } }}
                    >
                      {submitting
                        ? isArabic
                          ? "جاري الحجز..."
                          : "Booking..."
                        : isArabic
                          ? "تأكيد الحجز"
                          : "Book"}
                    </Button>
                  </Stack>
                </Stack>
              </form>
            </Paper>
          </Stack>

          <Snackbar
            open={Boolean(error)}
            autoHideDuration={4000}
            onClose={() => setError("")}
            anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
          >
            <Alert severity="error" onClose={() => setError("")}>
              {error}
            </Alert>
          </Snackbar>

          <Snackbar
            open={Boolean(successMsg)}
            autoHideDuration={3500}
            onClose={() => setSuccessMsg("")}
            anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
          >
            <Alert severity="success" onClose={() => setSuccessMsg("")}>
              {successMsg}
            </Alert>
          </Snackbar>
        </Container>
      </AppLayout>
    </Protected>
  );
}
