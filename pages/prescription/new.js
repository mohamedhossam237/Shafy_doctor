// /pages/prescription/new.js
'use client';
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  Box,
  Container,
  Stack,
  Typography,
  Paper,
  Button,
  TextField,
  Autocomplete,
  CircularProgress,
  Grid,
  IconButton,
  Snackbar,
  Alert,
  LinearProgress,
  Tooltip,
  MenuItem,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  Chip,
  Fade,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import MedicationIcon from '@mui/icons-material/Medication';
import ScienceIcon from '@mui/icons-material/Science';
import PrintIcon from '@mui/icons-material/Print';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PersonIcon from '@mui/icons-material/Person';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternate';
import NoteAltIcon from '@mui/icons-material/NoteAlt';
import EventIcon from '@mui/icons-material/Event';
import HealingIcon from '@mui/icons-material/Healing';
import FavoriteIcon from '@mui/icons-material/Favorite';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CalculateRoundedIcon from '@mui/icons-material/CalculateRounded';
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import { alpha } from '@mui/material/styles';
import { uploadImageToImgbb } from '@/components/reports/utils/imgbb';
import { db } from '@/lib/firebase';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import { addDoc, updateDoc } from '@/lib/offlineFirestore';
import AppLayout from '@/components/AppLayout';
import Protected from '@/components/Protected';
import { useAuth } from '@/providers/AuthProvider';
import StepFlow from '@/components/ui/StepFlow';
import ClinicalNoteFields from '@/components/clinical/ClinicalNoteFields';
import { allTeeth, FINDINGS, isDentistProfile, toothStates } from '@/lib/dental';
import { useDentalRecords } from '@/lib/dentalRecords';
import { EgyptianDrugHelperStrip } from '@/components/ai/EgyptianDrugHelper';

// Dental/AI panels are only needed once a dentist opens the relevant step;
// loading them on demand cuts the initial prescription bundle substantially.
const DentalCasePanel = dynamic(() => import('@/components/dental/DentalCasePanel'), { ssr: false });
const DentalNoteTemplates = dynamic(() => import('@/components/dental/DentalNoteTemplates'), { ssr: false });
const DentalRxPresets = dynamic(() => import('@/components/dental/DentalRxPresets'), { ssr: false });
const ClinicalCalculatorsDialog = dynamic(() => import('@/components/ai/ClinicalCalculatorsDialog'), { ssr: false });
const EgyptianDrugAlternativesDialog = dynamic(
  () => import('@/components/ai/EgyptianDrugHelper').then((m) => m.EgyptianDrugAlternativesDialog),
  { ssr: false }
);
import { checkMedicationSafetyWeb } from '@/lib/proactiveAI';
import { fetchPatientLabHistory, findLatestCreatinine } from '@/lib/labTrends';

export default function NewPrescriptionPage() {
  const router = useRouter();
  const { user, isDentist, doctorUid } = useAuth();

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    if (q.ar) return q.ar === '1' || String(q.ar).toLowerCase() === 'true';
    return true;
  }, [router.query]);

  const t = React.useCallback((en, ar) => (isArabic ? ar : en), [isArabic]);
  const dir = isArabic ? 'rtl' : 'ltr';
  const [step, setStep] = React.useState(0);

  // State
  const [patients, setPatients] = React.useState([]);
  const [patientsLoading, setPatientsLoading] = React.useState(false);
  const [selectedPatient, setSelectedPatient] = React.useState(null);
  const [patientInfo, setPatientInfo] = React.useState({
    mrn: '',
    sex: '',
    dobStr: '',
    phone: '',
    age: '',
    bloodType: '',
    allergies: '',
    conditions: '',
    isDiabetic: false,
    isPregnant: false,
  });

  // Form state (all fields from dialog)
  const [form, setForm] = React.useState({
    titleAr: '',
    titleEn: '',
    dateStr: '',
    diagnosis: '',
    findings: '',
    procedures: '',
    chiefComplaint: '',
    tooth: '',
    vitalsBP: '',
    vitalsHR: '',
    vitalsTemp: '',
    vitalsSpO2: '',
  });

  // Attachment state
  const [previewURL, setPreviewURL] = React.useState('');
  const [fileName, setFileName] = React.useState('');
  const [imgbbURL, setImgbbURL] = React.useState('');
  const [attaching, setAttaching] = React.useState(false);

  // Vitals extra fields
  const [extraVitalsFields, setExtraVitalsFields] = React.useState([]);
  const [vitalsDialogOpen, setVitalsDialogOpen] = React.useState(false);
  const [selectedVitalField, setSelectedVitalField] = React.useState('');
  const [customVitalField, setCustomVitalField] = React.useState('');

  // AI suggestions for clinical fields
  const [aiSuggestions, setAiSuggestions] = React.useState({ field: '', items: [] });
  const [aiLoading, setAiLoading] = React.useState(false);
  const [titleAutoGenerated, setTitleAutoGenerated] = React.useState({ ar: false, en: false });
  const [titleGenerating, setTitleGenerating] = React.useState(false);

  const [medicationsList, setMedicationsList] = React.useState([
    { name: '', dose: '', frequency: '', duration: '', notes: '' },
  ]);

  const [testsList, setTestsList] = React.useState([{ name: '', notes: '' }]);

  const [drugOptions, setDrugOptions] = React.useState([]);
  const [drugLoading, setDrugLoading] = React.useState(true);

  const [allTests, setAllTests] = React.useState([]);
  const [testsLoading, setTestsLoading] = React.useState(true);

  const [submitting, setSubmitting] = React.useState(false);
  const [snack, setSnack] = React.useState({ open: false, msg: '', severity: 'success' });
  const [errors, setErrors] = React.useState({});
  
  // Doctor specialty
  const [doctorSpecialty, setDoctorSpecialty] = React.useState({ key: '', ar: '', en: '' });

  // Proactive AI: Calculators, Egyptian Drug Alternatives, Safety Check
  const [calcOpen, setCalcOpen] = React.useState(false);
  const [clinicalScores, setClinicalScores] = React.useState([]);
  const [latestCreatinine, setLatestCreatinine] = React.useState(null);
  const [altDialog, setAltDialog] = React.useState({ open: false, index: -1, drugName: '', matched: null });
  const [checkingSafety, setCheckingSafety] = React.useState(false);
  const [safetyReport, setSafetyReport] = React.useState(null);

  // Dental file of the selected patient — shown to dentists and used as AI context.
  const dental = useDentalRecords({
    doctorUid: isDentist ? (doctorUid || user?.uid) : null,
    patientId: selectedPatient?.id || null,
  });
  const dentalToothStates = React.useMemo(() => toothStates(dental.rows), [dental.rows]);
  const dentalChartText = React.useMemo(() => Object.values(dentalToothStates)
    .filter((row) => row.finding && row.finding !== 'sound')
    .map((row) => `${row.tooth}: ${FINDINGS[row.finding]?.label || row.finding}${row.surfaces?.length ? ` (${row.surfaces.join('')})` : ''}`)
    .join('، '), [dentalToothStates]);
  const dentalPlanText = React.useMemo(() => dental.rows
    .filter((row) => row.kind === 'plans' && row.status !== 'declined')
    .map((row) => `${row.procedure}${row.tooth ? ` (${row.tooth})` : ''} ${Number(row.estimate || 0)} EGP`)
    .join('، '), [dental.rows]);
  const dentalContext = isDentist
    ? [dentalChartText && `dental chart (FDI): ${dentalChartText}`, dentalPlanText && `treatment plan: ${dentalPlanText}`].filter(Boolean).join('; ')
    : '';

  // A dental appointment can deep-link here with the tooth already chosen.
  React.useEffect(() => {
    const queryTooth = router.query?.tooth;
    if (!isDentist || typeof queryTooth !== 'string' || !allTeeth.includes(queryTooth)) return;
    setForm((current) => (current.tooth ? current : { ...current, tooth: queryTooth }));
  }, [isDentist, router.query?.tooth]);

  React.useEffect(() => {
    if (!selectedPatient?.id || !user?.uid) {
      setLatestCreatinine(null);
      return;
    }
    fetchPatientLabHistory({ patientId: selectedPatient.id, doctorUid: user.uid })
      .then((hist) => setLatestCreatinine(findLatestCreatinine(hist)))
      .catch(() => setLatestCreatinine(null));
  }, [selectedPatient?.id, user?.uid]);

  const handleApplyEgyptianDrug = React.useCallback((index, drug) => {
    setMedicationsList((prev) =>
      prev.map((m, idx) =>
        idx === index
          ? {
              ...m,
              name: drug.brand,
              dose: m.dose || drug.defaultDose || '',
              frequency: m.frequency || drug.defaultFrequency || '',
              duration: m.duration || drug.defaultDuration || '',
            }
          : m
      )
    );
  }, []);

  const handleInsertCalcScore = React.useCallback((score) => {
    if (!score?.reportLine) return;
    setClinicalScores((prev) => [
      ...prev.filter((s) => s.id !== score.id),
      { id: score.id, name: score.name, scoreText: score.scoreText, levelAr: score.levelAr, reportLine: score.reportLine },
    ]);
    setForm((prev) => ({
      ...prev,
      findings: prev.findings ? `${prev.findings}\n${score.reportLine}` : score.reportLine,
    }));
    setSnack({
      open: true,
      severity: 'success',
      msg: isArabic ? `تم إدراج ${score.name} في نتائج الفحص` : `${score.name} inserted into findings`,
    });
  }, [isArabic]);

  const handleCheckDrugSafety = React.useCallback(async () => {
    const activeMeds = medicationsList.filter((m) => m.name?.trim());
    if (!activeMeds.length) {
      setSnack({
        open: true,
        severity: 'warning',
        msg: isArabic ? 'أضف اسم دواء واحد على الأقل للفحص.' : 'Add at least one medication to check.',
      });
      return;
    }
    setCheckingSafety(true);
    setSafetyReport(null);
    const listStr = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : String(v || '').trim());
    const res = await checkMedicationSafetyWeb({
      drugName: activeMeds.map((m) => [m.name, m.dose, m.frequency].filter(Boolean).join(' ')).join(', '),
      patientAge: patientInfo?.age || selectedPatient?.age || '',
      gender: patientInfo?.sex || selectedPatient?.gender || '',
      pregnant: Boolean(patientInfo?.isPregnant || selectedPatient?.isPregnant),
      conditions: [listStr(patientInfo?.conditions), listStr(selectedPatient?.conditions), form.diagnosis].filter(Boolean).join(', '),
      allergies: listStr(patientInfo?.allergies || selectedPatient?.allergies),
      currentMeds: listStr(selectedPatient?.medications || selectedPatient?.currentMedications),
      language: isArabic ? 'ar' : 'en',
    });
    setCheckingSafety(false);
    if (res.success && res.data) {
      setSafetyReport(res.data);
    } else {
      setSnack({
        open: true,
        severity: 'error',
        msg: res.error || (isArabic ? 'تعذر إجراء فحص الأمان.' : 'Safety check failed.'),
      });
    }
  }, [medicationsList, patientInfo, selectedPatient, form.diagnosis, isArabic]);

  // Load doctor specialty
  React.useEffect(() => {
    if (!user?.uid) return;
    
    let isMounted = true;
    
    const loadDoctorSpecialty = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'doctors', user.uid));
        if (!isMounted) return;
        
        if (docSnap.exists()) {
          const data = docSnap.data();
          // Dentists always get dental-oriented AI prompt examples, even when the
          // profile has no free-text specialty recorded.
          const dental = isDentistProfile(data);
          setDoctorSpecialty({
            key: data.specialty_key || (dental ? 'dentistry' : ''),
            ar: data.specialty_ar || (dental ? 'طب الأسنان' : ''),
            en: data.specialty_en || (dental ? 'Dentistry' : ''),
          });
        }
      } catch (err) {
        console.error('Failed to load doctor specialty:', err);
      }
    };
    
    loadDoctorSpecialty();
    
    return () => { isMounted = false; };
  }, [user?.uid]);

  // Load patients
  React.useEffect(() => {
    if (!user?.uid) return;

    let isMounted = true;
    let unsub1 = null;
    let unsub2 = null;

    setPatientsLoading(true);
    
      const col = collection(db, 'patients');
      const q1 = query(col, where('associatedDoctors', 'array-contains', user.uid));
      const q2 = query(col, where('registeredBy', '==', user.uid));

    let data1 = [];
    let data2 = [];

    const updatePatients = () => {
      if (!isMounted) return;

          const combined = [...data1, ...data2];
          const unique = Object.values(
            combined.reduce((acc, cur) => {
              acc[cur.id] = cur;
              return acc;
            }, {})
          );

          const withPhone = unique.filter(
            (p) => typeof p.phone === 'string' && p.phone.trim() !== ''
          );

          withPhone.sort((a, b) =>
            (a?.name ?? '').localeCompare(b?.name ?? '', undefined, { sensitivity: 'base' })
          );

          setPatients(withPhone);
          setPatientsLoading(false);
    };

    try {
      unsub1 = onSnapshot(q1, (snap1) => {
        if (!isMounted) return;
        data1 = snap1.docs.map((d) => ({ id: d.id, ...d.data() }));
        updatePatients();
      }, (err) => {
        console.error('Error loading associated patients:', err);
        if (isMounted) {
          setPatientsLoading(false);
        }
      });

      unsub2 = onSnapshot(q2, (snap2) => {
        if (!isMounted) return;
        data2 = snap2.docs.map((d) => ({ id: d.id, ...d.data() }));
        updatePatients();
      }, (err) => {
        console.error('Error loading registered patients:', err);
        if (isMounted) {
          setPatientsLoading(false);
        }
      });
    } catch (err) {
      console.error(err);
      if (isMounted) {
      setPatientsLoading(false);
    }
    }

    return () => {
      isMounted = false;
      if (unsub1) unsub1();
      if (unsub2) unsub2();
    };
  }, [user?.uid]);

  // Fetch patient demographics
  const fetchPatientInfo = React.useCallback(async (patientId) => {
    try {
      if (!patientId) {
        setPatientInfo({ mrn: '', sex: '', dobStr: '', phone: '' });
        return;
      }

      const snap = await getDoc(doc(db, 'patients', patientId));
      const data = snap.exists() ? snap.data() : {};

      const dob =
        data?.dob instanceof Date
          ? data.dob
          : data?.dob?.toDate
          ? data.dob.toDate()
          : data?.dob
          ? new Date(data.dob)
          : null;

      const dobStr = dob && !isNaN(dob.getTime()) ? dob.toISOString().slice(0, 10) : '';

      // Normalize phone number with +20 (Egypt country code) if not already normalized
      const normalizePhoneForDisplay = (raw = '') => {
        const s = String(raw || '').trim();
        if (!s) return '';
        // If already starts with +20, return as is
        if (s.startsWith('+20') && s.length > 3) return s;
        const d = s.replace(/\D/g, '');
        if (!d) return s; // Return original if no digits
        let phoneDigits = d.replace(/^0+/, '');
        if (phoneDigits.startsWith('20')) return `+${phoneDigits}`;
        else return `+20${phoneDigits}`;
      };
      
      const phone = data?.phone || data?.mobile || '';
      setPatientInfo({
        mrn: data?.mrn || data?.medicalRecordNumber || '',
        sex: data?.sex || data?.gender || '',
        dobStr,
        phone: normalizePhoneForDisplay(phone),
        age: data?.age ?? '',
        bloodType: data?.bloodType || '',
        allergies: data?.allergies || '',
        conditions: data?.conditions || '',
        isDiabetic: !!data?.isDiabetic,
        isPregnant: !!data?.isPregnant,
      });
    } catch (err) {
      console.error(err);
    }
  }, []);

  // Store patientId from appointment to use when patients are loaded
  const [pendingPatientId, setPendingPatientId] = React.useState(null);

  // Fetch patientId from appointment if appointmentId is provided
  React.useEffect(() => {
    let isMounted = true;
    
    const appointmentId = router.query?.appointmentId;
    const patientIdFromQuery = router.query?.patientId;
    
    console.log('[Prescription] Router query:', { appointmentId, patientIdFromQuery });
    
    // If patientId is directly provided, use it
    if (patientIdFromQuery) {
      console.log('[Prescription] Setting pendingPatientId from query:', patientIdFromQuery);
      if (isMounted) {
      setPendingPatientId(String(patientIdFromQuery));
      }
      return () => { isMounted = false; };
    }
    
    // If appointmentId is provided but patientId is not, fetch patientId from appointment
    if (appointmentId && !patientIdFromQuery) {
      console.log('[Prescription] Fetching appointment:', appointmentId);
      (async () => {
        try {
          const apptSnap = await getDoc(doc(db, 'appointments', String(appointmentId)));
          if (!isMounted) return;
          
          if (apptSnap.exists()) {
            const apptData = apptSnap.data();
            const apptPatientId = apptData.patientId || apptData.patientUID || apptData.patientID;
            console.log('[Prescription] Appointment data:', { 
              patientId: apptData.patientId, 
              patientUID: apptData.patientUID, 
              patientID: apptData.patientID,
              resolved: apptPatientId 
            });
            if (apptPatientId && isMounted) {
              console.log('[Prescription] Setting pendingPatientId from appointment:', apptPatientId);
              setPendingPatientId(String(apptPatientId));
            }
          } else {
            console.warn('[Prescription] Appointment not found:', appointmentId);
          }
        } catch (err) {
          console.error('[Prescription] Failed to load appointment for patient selection:', err);
        }
      })();
    }
    
    return () => { isMounted = false; };
  }, [router.query?.appointmentId, router.query?.patientId]);

  // Cleanup object URL on unmount to prevent memory leaks
  React.useEffect(() => {
    return () => {
      if (previewURL) {
        URL.revokeObjectURL(previewURL);
      }
    };
  }, [previewURL]);

  // Auto-select patient when patients are loaded and we have a pending patientId
  React.useEffect(() => {
    console.log('[Prescription] Auto-select check:', { 
      selectedPatient: !!selectedPatient, 
      pendingPatientId, 
      patientsCount: patients.length 
    });
    
    if (selectedPatient) {
      console.log('[Prescription] Patient already selected, skipping');
      return;
    }
    
    if (!pendingPatientId) {
      console.log('[Prescription] No pendingPatientId, skipping');
      return;
    }
    
    if (patients.length === 0) {
      console.log('[Prescription] Patients not loaded yet, skipping');
      return;
    }
    
    console.log('[Prescription] Searching for patient with ID:', pendingPatientId);
    console.log('[Prescription] Patients list:', patients.map(p => ({ id: p.id, name: p.name })));
    
    const patient = patients.find((p) => {
      const pId = String(p.id || '').trim();
      const pendingId = String(pendingPatientId || '').trim();
      return pId === pendingId || pId === String(pendingId);
    });
    
    if (patient) {
      console.log('[Prescription] ✅ Patient found, setting:', patient.name, 'ID:', patient.id);
      setSelectedPatient(patient);
      fetchPatientInfo(patient.id);
    } else {
      console.warn('[Prescription] ❌ Patient not found in patients list.');
      console.warn('[Prescription] Looking for:', pendingPatientId);
      console.warn('[Prescription] Available IDs:', patients.map(p => ({ id: p.id, name: p.name })));
    }
  }, [pendingPatientId, patients, selectedPatient, fetchPatientInfo]);

  // Load medicines
  React.useEffect(() => {
    const loadMedicines = async () => {
      try {
        const res = await fetch('/data/medicines.min.json');
        const json = await res.json();
        setDrugOptions(json);
      } catch (err) {
        console.error('Failed loading medicines:', err);
      } finally {
        setDrugLoading(false);
      }
    };
    loadMedicines();
  }, []);

  // Load tests
  React.useEffect(() => {
    const loadTests = async () => {
      try {
        const res = await fetch('/data/medical_tests_list.json');
        if (!res.ok) throw new Error('Failed to load test list');
        const data = await res.json();
        const names = data.map((t) => t.TestName?.trim()).filter(Boolean);
        setAllTests(names);
      } catch (err) {
        console.error('Error loading JSON:', err);
        setAllTests([]);
      } finally {
        setTestsLoading(false);
      }
    };
    loadTests();
  }, []);

  // Medications handlers
  const addMedication = () =>
    setMedicationsList((prev) => [
      ...prev,
      { name: '', dose: '', frequency: '', duration: '', notes: '' },
    ]);

  const removeMedication = (i) =>
    setMedicationsList((prev) => prev.filter((_, idx) => idx !== i));

  const updateMedication = (i, key, val) =>
    setMedicationsList((prev) =>
      prev.map((m, idx) => (idx === i ? { ...m, [key]: val } : m))
    );

  // Tests handlers
  const addTest = () => setTestsList((prev) => [...prev, { name: '', notes: '' }]);

  const removeTest = (i) => setTestsList((prev) => prev.filter((_, idx) => idx !== i));

  const updateTest = (i, key, val) =>
    setTestsList((prev) => prev.map((m, idx) => (idx === i ? { ...m, [key]: val } : m)));

  // Filter drugs
  const filterDrugs = React.useCallback((q = '', list = []) => {
    const n = q.toLowerCase().trim();
    if (!n) return list.slice(0, 100);
    return list
      .filter(
        (d) =>
          d.displayName?.toLowerCase().includes(n) ||
          d.genericName?.toLowerCase().includes(n) ||
          d.brandName?.toLowerCase().includes(n)
      )
      .slice(0, 100);
  }, []);

  // Filter tests
  const filterTests = React.useCallback((q = '') => {
    if (!q) return allTests.slice(0, 50);
    const qLower = q.toLowerCase();
    return allTests.filter((t) => t.toLowerCase().includes(qLower)).slice(0, 30);
  }, [allTests]);

  // Form change handler
  const handleFormChange = (key) => (e) => {
    const val = e.target.value;
    setForm((f) => ({ ...f, [key]: val }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    
    // AI suggestions for clinical fields
    if (['diagnosis', 'findings', 'procedures', 'chiefComplaint'].includes(key)) {
      const debounceRef = setTimeout(() => {
        fetchAiSuggestions(key, val);
      }, 600);
      return () => clearTimeout(debounceRef);
    }
  };

  // Handle field focus - show mockups immediately for all fields
  const handleFieldFocus = (field) => () => {
    loadFieldMockups(field);
  };

  // Component to render AI suggestions above any field
  const AISuggestionsBox = ({ field, onSelect }) => {
    if (aiSuggestions.field !== field) return null;
    
    if (aiLoading) {
      return (
        <Box sx={{ mb: 1.5, textAlign: 'center', py: 1 }}>
          <CircularProgress size={20} sx={{ color: '#8a4baf' }} />
        </Box>
      );
    }

    if (aiSuggestions.items.length === 0) return null;

    return (
      <Fade in timeout={400}>
        <Paper 
          elevation={0}
          sx={{ 
            mb: 1.5, 
            p: 2, 
            borderRadius: 3, 
            background: 'linear-gradient(135deg, rgba(138, 75, 175, 0.08) 0%, rgba(186, 104, 200, 0.05) 100%)',
            border: '1.5px solid',
            borderColor: 'rgba(138, 75, 175, 0.2)',
            boxShadow: '0 4px 12px rgba(138, 75, 175, 0.1)',
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <AutoAwesomeIcon fontSize="small" sx={{ color: '#8a4baf' }} />
            <Typography variant="caption" fontWeight={700} color="#8a4baf">
              {t('AI Suggestions', 'اقتراحات الذكاء الاصطناعي')}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {aiSuggestions.items
              .map(s => {
                // Helper function to extract text from JSON-like strings
                const extractText = (text) => {
                  let result = String(text || '').trim();
                  
                  // Skip common JSON/technical keywords
                  const skipKeywords = ['json', 'JSON', 'array', 'object', 'string', 'null', 'true', 'false'];
                  if (skipKeywords.includes(result.toLowerCase())) {
                    return '';
                  }
                  
                  // Match patterns like: "chief_complaint": "text here" or {"field": "text"}
                  // Skip if field name is a JSON keyword
                  const jsonMatch1 = result.match(/["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["']/);
                  if (jsonMatch1 && jsonMatch1[1] && jsonMatch1[2] && 
                      !skipKeywords.includes(jsonMatch1[1].toLowerCase()) &&
                      jsonMatch1[2].trim().length > 0 &&
                      !skipKeywords.includes(jsonMatch1[2].trim().toLowerCase())) {
                    result = jsonMatch1[2];
                  }
                  
                  // Handle object notation: {"field": "value"} or {field: "value"}
                  // Extract the actual value, skip if it's a JSON keyword
                  const objMatch = result.match(/\{[\s\S]*?["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["'][\s\S]*?\}/);
                  if (objMatch && objMatch[1] && objMatch[2] && 
                      !skipKeywords.includes(objMatch[1].toLowerCase()) &&
                      objMatch[2].trim().length > 0 &&
                      !skipKeywords.includes(objMatch[2].trim().toLowerCase())) {
                    result = objMatch[2];
                  }
                  
                  // Handle patterns without quotes around the value (for Unicode text)
                  const noQuotesMatch = result.match(/["']?([\w_]+)\s*["']?\s*:\s*([\s\S]+?)(?:\s*[,}]\s*|$)/);
                  if (noQuotesMatch && noQuotesMatch[1] && noQuotesMatch[2] && 
                      !skipKeywords.includes(noQuotesMatch[1].toLowerCase()) &&
                      noQuotesMatch[2].trim().length > 5 &&
                      !skipKeywords.includes(noQuotesMatch[2].trim().toLowerCase())) {
                    const extracted = noQuotesMatch[2].trim().replace(/^["']|["']$/g, '');
                    if (extracted.length > 0) {
                      result = extracted;
                    }
                  }
                  
                  // If the result is still a JSON keyword, try to find actual content
                  if (skipKeywords.includes(result.toLowerCase())) {
                    // Try to extract from array notation: ["actual text", "json"]
                    const arrayMatch = result.match(/\[[\s\S]*?["']([\s\S]*?)["'][\s\S]*?\]/);
                    if (arrayMatch && arrayMatch[1] && !skipKeywords.includes(arrayMatch[1].trim().toLowerCase())) {
                      result = arrayMatch[1];
                    } else {
                      return ''; // Skip if it's just a keyword
                    }
                  }
                  
                  // Remove any remaining JSON structure indicators and quotes
                  result = result
                    .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
                    .replace(/^\s*["']?(json|JSON|array|object|string)\s*["']?\s*:\s*/i, '') // Remove JSON keyword prefixes
                    .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
                    .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
                    .replace(/^\s*\[|\]\s*$/g, '') // Remove brackets
                    .replace(/,\s*$/, '') // Remove trailing comma
                    .trim();
                  
                  // Final check: skip if it's a JSON keyword or too short
                  if (skipKeywords.includes(result.toLowerCase()) || result.length < 3) {
                    return '';
                  }
                  
                  return result;
                };
                
                // Ensure all items are strings and extract text from JSON-like strings
                let text = '';
                
                if (typeof s === 'object' && s !== null) {
                  const keys = Object.keys(s);
                  if (keys.length > 0) {
                    const firstValue = s[keys[0]];
                    text = typeof firstValue === 'string' ? firstValue : JSON.stringify(s);
                  } else {
                    text = JSON.stringify(s);
                  }
                } else {
                  text = String(s || '');
                }
                
                return extractText(text);
              })
              .filter(s => s && s.length > 0)
              .map((s, i) => (
              <Chip
                key={i}
                label={s}
                onClick={() => onSelect(s)}
                variant="outlined"
                sx={{
                  borderColor: '#8a4baf',
                  color: '#8a4baf',
                  fontWeight: 600,
                  borderRadius: '20px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  '&:hover': { 
                    bgcolor: '#8a4baf', 
                    color: '#fff', 
                    borderColor: '#8a4baf',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 4px 8px rgba(138, 75, 175, 0.3)',
                  },
                }}
              />
            ))}
          </Stack>
        </Paper>
      </Fade>
    );
  };

  // Load AI suggestions mockups on field focus (no text needed)
  const loadFieldMockups = async (field) => {
    if (!doctorSpecialty.key && !doctorSpecialty.ar) {
      setAiSuggestions({ field: '', items: [] });
      return;
    }
    
    setAiLoading(true);
    setAiSuggestions({ field, items: [] });
    
    try {
      const token = user ? await user.getIdToken() : '';
      
      const specialtyName = isArabic ? doctorSpecialty.ar : doctorSpecialty.en;
      const specialtyKey = doctorSpecialty.key;
      const dentalHint = dentalContext
        ? ` The patient's dental file: ${dentalContext}. Base the examples on these recorded findings and procedures.`
        : '';
      
      // Field-specific prompts with specialty - generate mockups directly
      // Note: titleAr and titleEn are auto-generated, not via suggestions
      const fieldPrompts = {
        chiefComplaint: `Generate 5 professional chief complaint mockup/template examples for a ${specialtyName} (${specialtyKey}) specialist. These should be complete, ready-to-use sentences that a ${specialtyName} doctor would typically document. Return a JSON array of 5 complete mockup sentences in ${isArabic ? 'Arabic' : 'English'}.${dentalHint}`,
        diagnosis: `Generate 5 professional diagnosis mockup/template examples for a ${specialtyName} (${specialtyKey}) specialist. Include common diagnoses with ICD codes if relevant. Return a JSON array of 5 complete diagnosis statements in ${isArabic ? 'Arabic' : 'English'}.${dentalHint}`,
        findings: `Generate 5 clinical examination findings mockup/template examples for a ${specialtyName} (${specialtyKey}) specialist. These should be complete findings statements that a ${specialtyName} doctor would typically document. Return a JSON array of 5 complete findings statements in ${isArabic ? 'Arabic' : 'English'}.${dentalHint}`,
        procedures: `Generate 5 medical procedures/treatments mockup/template examples for a ${specialtyName} (${specialtyKey}) specialist. Include common procedures with CPT codes if relevant. Return a JSON array of 5 complete procedure statements in ${isArabic ? 'Arabic' : 'English'}.${dentalHint}`,
      };
      
      // Handle dynamic fields (if any remain in the future)
      let baseField = field;
      
      const prompt = fieldPrompts[baseField] || fieldPrompts[field] || `Generate 5 professional ${baseField || field} mockup examples for a ${specialtyName} specialist. Return a JSON array.`;
      
      const res = await fetch('/api/ask-shafy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: prompt,
          lang: isArabic ? 'ar' : 'en',
          enable_rag: false,
          use_server_context: false,
        }),
      });

      const data = await res.json();
      const raw = data?.text || '';
      let parsed = [];

      // Helper function to extract text from JSON-like strings
      const extractText = (text) => {
        let result = String(text || '').trim();
        
        // Skip common JSON/technical keywords
        const skipKeywords = ['json', 'JSON', 'array', 'object', 'string', 'null', 'true', 'false'];
        if (skipKeywords.includes(result.toLowerCase())) {
          return '';
        }
        
        // Match patterns like: "chief_complaint": "text here" or {"field": "text"}
        // Skip if field name is a JSON keyword
        const jsonMatch1 = result.match(/["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["']/);
        if (jsonMatch1 && jsonMatch1[1] && jsonMatch1[2] && 
            !skipKeywords.includes(jsonMatch1[1].toLowerCase()) &&
            jsonMatch1[2].trim().length > 0 &&
            !skipKeywords.includes(jsonMatch1[2].trim().toLowerCase())) {
          result = jsonMatch1[2];
        }
        
        // Handle object notation: {"field": "value"} or {field: "value"}
        // Extract the actual value, skip if it's a JSON keyword
        const objMatch = result.match(/\{[\s\S]*?["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["'][\s\S]*?\}/);
        if (objMatch && objMatch[1] && objMatch[2] && 
            !skipKeywords.includes(objMatch[1].toLowerCase()) &&
            objMatch[2].trim().length > 0 &&
            !skipKeywords.includes(objMatch[2].trim().toLowerCase())) {
          result = objMatch[2];
        }
        
        // Handle patterns without quotes around the value (for Unicode text)
        const noQuotesMatch = result.match(/["']?([\w_]+)\s*["']?\s*:\s*([\s\S]+?)(?:\s*[,}]\s*|$)/);
        if (noQuotesMatch && noQuotesMatch[1] && noQuotesMatch[2] && 
            !skipKeywords.includes(noQuotesMatch[1].toLowerCase()) &&
            noQuotesMatch[2].trim().length > 5 &&
            !skipKeywords.includes(noQuotesMatch[2].trim().toLowerCase())) {
          const extracted = noQuotesMatch[2].trim().replace(/^["']|["']$/g, '');
          if (extracted.length > 0) {
            result = extracted;
          }
        }
        
        // If the result is still a JSON keyword, try to find actual content
        if (skipKeywords.includes(result.toLowerCase())) {
          // Try to extract from array notation: ["actual text", "json"]
          const arrayMatch = result.match(/\[[\s\S]*?["']([\s\S]*?)["'][\s\S]*?\]/);
          if (arrayMatch && arrayMatch[1] && !skipKeywords.includes(arrayMatch[1].trim().toLowerCase())) {
            result = arrayMatch[1];
          } else {
            return ''; // Skip if it's just a keyword
          }
        }
        
        // Remove any remaining JSON structure indicators and quotes
        result = result
          .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
          .replace(/^\s*["']?(json|JSON|array|object|string)\s*["']?\s*:\s*/i, '') // Remove JSON keyword prefixes
          .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
          .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
          .replace(/^\s*\[|\]\s*$/g, '') // Remove brackets
          .replace(/,\s*$/, '') // Remove trailing comma
          .trim();
        
        // Final check: skip if it's a JSON keyword or too short
        if (skipKeywords.includes(result.toLowerCase()) || result.length < 3) {
          return '';
        }
        
        return result;
      };

      try {
        const j = JSON.parse(raw);
        if (Array.isArray(j)) {
          parsed = j.map(item => {
            let text = '';
            if (typeof item === 'object' && item !== null) {
              // If item is an object, try to extract a string value
              const keys = Object.keys(item);
              if (keys.length > 0) {
                const firstValue = item[keys[0]];
                text = typeof firstValue === 'string' ? firstValue : JSON.stringify(item);
              } else {
                text = JSON.stringify(item);
              }
            } else {
              text = String(item || '');
            }
            return extractText(text);
          }).filter(Boolean);
        } else if (typeof j === 'object' && j !== null) {
          parsed = Object.values(j).map(item => {
            let text = '';
            if (typeof item === 'object' && item !== null) {
              text = JSON.stringify(item);
            } else {
              text = String(item || '');
            }
            return extractText(text);
          }).filter(Boolean);
        } else if (typeof j === 'string') {
          parsed = j.split(/[\n,]+/).map(x => extractText(x.trim())).filter(x => x.length > 1);
        }
      } catch {
        const skipKeywords = ['json', 'JSON', 'array', 'object', 'string', 'null', 'true', 'false'];
        parsed =
          raw
            ?.split(/[\n,]+/)
            ?.map((x) => {
              // Extract text from JSON-like strings even in catch block
              // Use improved pattern to handle Unicode/Arabic text
              let text = x.trim();
              
              // Skip if it's a JSON keyword
              if (skipKeywords.includes(text.toLowerCase())) {
                return '';
              }
              
              const jsonMatch = text.match(/["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["']/);
              if (jsonMatch && jsonMatch[1] && jsonMatch[2] && 
                  !skipKeywords.includes(jsonMatch[1].toLowerCase()) &&
                  !skipKeywords.includes(jsonMatch[2].trim().toLowerCase())) {
                text = jsonMatch[2];
              }
              
              text = text
                .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
                .replace(/^\s*["']?(json|JSON|array|object|string)\s*["']?\s*:\s*/i, '') // Remove JSON keyword prefixes
                .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
                .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
                .trim();
              
              // Skip if it's a JSON keyword or too short
              if (skipKeywords.includes(text.toLowerCase()) || text.length < 3) {
                return '';
              }
              
              return text;
            })
            ?.filter((x) => x && x.length > 1) || [];
      }

      if (!Array.isArray(parsed)) parsed = [];
      // Ensure all items are strings and clean
      parsed = parsed.map(item => extractText(item)).filter(item => item.length > 0);
      setAiSuggestions({ field, items: parsed.slice(0, 5) });
    } catch (err) {
      console.error('AI suggest error:', err);
      setAiSuggestions({ field: '', items: [] });
    } finally {
      setAiLoading(false);
    }
  };

  // AI suggestions with doctor specialty context (for when user types)
  const fetchAiSuggestions = async (field, text) => {
    if (!text || text.length < 3) {
      // If no text, show mockups instead
      if (aiSuggestions.field === field) return; // Already showing mockups
      await loadFieldMockups(field);
      return;
    }
    setAiLoading(true);
    try {
      const token = user ? await user.getIdToken() : '';
      
      // Get specialty context
      const specialtyContext = doctorSpecialty.key 
        ? `in a ${isArabic ? doctorSpecialty.ar : doctorSpecialty.en} (${doctorSpecialty.key}) context`
        : 'in a medical context';
      const dentalHint = dentalContext
        ? ` The patient's dental file: ${dentalContext}.${form.tooth ? ` This note is about tooth ${form.tooth} (FDI).` : ''}`
        : '';
      
      // Field-specific prompts with specialty
      const fieldPrompts = {
        chiefComplaint: `Generate a professional chief complaint mockup/template based on the specialty "${isArabic ? doctorSpecialty.ar : doctorSpecialty.en}" for a patient presenting with: "${text}". Return a JSON array of 3-5 complete mockup sentences that a ${isArabic ? doctorSpecialty.ar || 'doctor' : doctorSpecialty.en || 'doctor'} would typically document.${dentalHint}`,
        diagnosis: `Suggest professional diagnosis mockups/templates based on the specialty "${isArabic ? doctorSpecialty.ar : doctorSpecialty.en}" for: "${text}". Include ICD codes if relevant. Return a JSON array of 3-5 complete diagnosis statements that a ${isArabic ? doctorSpecialty.ar || 'doctor' : doctorSpecialty.en || 'doctor'} would typically use.${dentalHint}`,
        findings: `Generate clinical examination findings mockup/template based on the specialty "${isArabic ? doctorSpecialty.ar : doctorSpecialty.en}" for: "${text}". Return a JSON array of 3-5 complete findings statements that a ${isArabic ? doctorSpecialty.ar || 'doctor' : doctorSpecialty.en || 'doctor'} would typically document.${dentalHint}`,
        procedures: `Suggest medical procedures/treatments mockup/template based on the specialty "${isArabic ? doctorSpecialty.ar : doctorSpecialty.en}" for: "${text}". Include CPT codes if relevant. Return a JSON array of 3-5 complete procedure statements that a ${isArabic ? doctorSpecialty.ar || 'doctor' : doctorSpecialty.en || 'doctor'} would typically document.${dentalHint}`,
      };
      
      const prompt = fieldPrompts[field] || `Suggest relevant ${field} terms or phrases for "${text}" ${specialtyContext}. Return a JSON array of short suggestions.`;
      
      const res = await fetch('/api/ask-shafy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: prompt,
          lang: isArabic ? 'ar' : 'en',
          enable_rag: false,
          use_server_context: false,
        }),
      });

      const data = await res.json();
      const raw = data?.text || '';
      let parsed = [];

      // Helper function to extract text from JSON-like strings
      const extractText = (text) => {
        let result = String(text || '').trim();
        
        // Skip common JSON/technical keywords
        const skipKeywords = ['json', 'JSON', 'array', 'object', 'string', 'null', 'true', 'false'];
        if (skipKeywords.includes(result.toLowerCase())) {
          return '';
        }
        
        // Match patterns like: "chief_complaint": "text here" or {"field": "text"}
        // Skip if field name is a JSON keyword
        const jsonMatch1 = result.match(/["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["']/);
        if (jsonMatch1 && jsonMatch1[1] && jsonMatch1[2] && 
            !skipKeywords.includes(jsonMatch1[1].toLowerCase()) &&
            jsonMatch1[2].trim().length > 0 &&
            !skipKeywords.includes(jsonMatch1[2].trim().toLowerCase())) {
          result = jsonMatch1[2];
        }
        
        // Handle object notation: {"field": "value"} or {field: "value"}
        // Extract the actual value, skip if it's a JSON keyword
        const objMatch = result.match(/\{[\s\S]*?["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["'][\s\S]*?\}/);
        if (objMatch && objMatch[1] && objMatch[2] && 
            !skipKeywords.includes(objMatch[1].toLowerCase()) &&
            objMatch[2].trim().length > 0 &&
            !skipKeywords.includes(objMatch[2].trim().toLowerCase())) {
          result = objMatch[2];
        }
        
        // Handle patterns without quotes around the value (for Unicode text)
        const noQuotesMatch = result.match(/["']?([\w_]+)\s*["']?\s*:\s*([\s\S]+?)(?:\s*[,}]\s*|$)/);
        if (noQuotesMatch && noQuotesMatch[1] && noQuotesMatch[2] && 
            !skipKeywords.includes(noQuotesMatch[1].toLowerCase()) &&
            noQuotesMatch[2].trim().length > 5 &&
            !skipKeywords.includes(noQuotesMatch[2].trim().toLowerCase())) {
          const extracted = noQuotesMatch[2].trim().replace(/^["']|["']$/g, '');
          if (extracted.length > 0) {
            result = extracted;
          }
        }
        
        // If the result is still a JSON keyword, try to find actual content
        if (skipKeywords.includes(result.toLowerCase())) {
          // Try to extract from array notation: ["actual text", "json"]
          const arrayMatch = result.match(/\[[\s\S]*?["']([\s\S]*?)["'][\s\S]*?\]/);
          if (arrayMatch && arrayMatch[1] && !skipKeywords.includes(arrayMatch[1].trim().toLowerCase())) {
            result = arrayMatch[1];
          } else {
            return ''; // Skip if it's just a keyword
          }
        }
        
        // Remove any remaining JSON structure indicators and quotes
        result = result
          .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
          .replace(/^\s*["']?(json|JSON|array|object|string)\s*["']?\s*:\s*/i, '') // Remove JSON keyword prefixes
          .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
          .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
          .replace(/^\s*\[|\]\s*$/g, '') // Remove brackets
          .replace(/,\s*$/, '') // Remove trailing comma
          .trim();
        
        // Final check: skip if it's a JSON keyword or too short
        if (skipKeywords.includes(result.toLowerCase()) || result.length < 3) {
          return '';
        }
        
        return result;
      };

      try {
        const j = JSON.parse(raw);
        if (Array.isArray(j)) {
          parsed = j.map(item => {
            let text = '';
            if (typeof item === 'object' && item !== null) {
              // If item is an object, try to extract a string value
              const keys = Object.keys(item);
              if (keys.length > 0) {
                const firstValue = item[keys[0]];
                text = typeof firstValue === 'string' ? firstValue : JSON.stringify(item);
              } else {
                text = JSON.stringify(item);
              }
            } else {
              text = String(item || '');
            }
            return extractText(text);
          }).filter(Boolean);
        } else if (typeof j === 'object' && j !== null) {
          parsed = Object.values(j).map(item => {
            let text = '';
            if (typeof item === 'object' && item !== null) {
              text = JSON.stringify(item);
            } else {
              text = String(item || '');
            }
            return extractText(text);
          }).filter(Boolean);
        } else if (typeof j === 'string') {
          parsed = j.split(/[\n,]+/).map(x => extractText(x.trim())).filter(x => x.length > 1);
        }
      } catch {
        const skipKeywords = ['json', 'JSON', 'array', 'object', 'string', 'null', 'true', 'false'];
        parsed =
          raw
            ?.split(/[\n,]+/)
            ?.map((x) => {
              // Extract text from JSON-like strings even in catch block
              // Use improved pattern to handle Unicode/Arabic text
              let text = x.trim();
              
              // Skip if it's a JSON keyword
              if (skipKeywords.includes(text.toLowerCase())) {
                return '';
              }
              
              const jsonMatch = text.match(/["']?([\w_]+)\s*["']?\s*:\s*["']([\s\S]*?)["']/);
              if (jsonMatch && jsonMatch[1] && jsonMatch[2] && 
                  !skipKeywords.includes(jsonMatch[1].toLowerCase()) &&
                  !skipKeywords.includes(jsonMatch[2].trim().toLowerCase())) {
                text = jsonMatch[2];
              }
              
              text = text
                .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
                .replace(/^\s*["']?(json|JSON|array|object|string)\s*["']?\s*:\s*/i, '') // Remove JSON keyword prefixes
                .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
                .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
                .trim();
              
              // Skip if it's a JSON keyword or too short
              if (skipKeywords.includes(text.toLowerCase()) || text.length < 3) {
                return '';
              }
              
              return text;
            })
            ?.filter((x) => x && x.length > 1) || [];
      }

      if (!Array.isArray(parsed)) parsed = [];
      // Ensure all items are strings and clean
      parsed = parsed.map(item => extractText(item)).filter(item => item.length > 0);
      setAiSuggestions({ field, items: parsed.slice(0, 5) });
    } catch (err) {
      console.error('AI suggest error:', err);
      setAiSuggestions({ field: '', items: [] });
    } finally {
      setAiLoading(false);
    }
  };

  const insertSuggestion = (field, val) => {
    // Helper function to extract text from JSON-like strings
    const extractText = (text) => {
      let result = String(text || '').trim();
      
      // Match patterns like: "chief_complaint": "text here" or {"field": "text"}
      // Use [\s\S]*? to match any character including Unicode/Arabic (non-greedy)
      const jsonMatch1 = result.match(/["']?[\w_]+\s*["']?\s*:\s*["']([\s\S]*?)["']/);
      if (jsonMatch1 && jsonMatch1[1] && jsonMatch1[1].trim().length > 0) {
        result = jsonMatch1[1];
      }
      
      // Handle object notation: {"field": "value"} or {field: "value"}
      const objMatch = result.match(/\{[\s\S]*?["']?[\w_]+\s*["']?\s*:\s*["']([\s\S]*?)["'][\s\S]*?\}/);
      if (objMatch && objMatch[1] && objMatch[1].trim().length > 0) {
        result = objMatch[1];
      }
      
      // Handle patterns without quotes around the value (for Unicode text)
      const noQuotesMatch = result.match(/["']?[\w_]+\s*["']?\s*:\s*([\s\S]+?)(?:\s*[,}]\s*|$)/);
      if (noQuotesMatch && noQuotesMatch[1] && noQuotesMatch[1].trim().length > 5) {
        const extracted = noQuotesMatch[1].trim().replace(/^["']|["']$/g, '');
        if (extracted.length > 0) {
          result = extracted;
        }
      }
      
      // Remove any remaining JSON structure indicators and quotes
      result = result
        .replace(/^["'`]|["'`]$/g, '') // Remove quotes at start/end
        .replace(/^\s*["']?[\w_]+\s*["']?\s*:\s*/g, '') // Remove field: prefix
        .replace(/^\s*\{|\}\s*$/g, '') // Remove braces
        .replace(/^\s*\[|\]\s*$/g, '') // Remove brackets
        .replace(/,\s*$/, '') // Remove trailing comma
        .trim();
      
      return result;
    };
    
    // Ensure val is a string and clean it from JSON-like structures
    let stringVal = val;
    if (typeof val === 'object' && val !== null) {
      const keys = Object.keys(val);
      if (keys.length > 0) {
        const firstValue = val[keys[0]];
        stringVal = typeof firstValue === 'string' ? firstValue : JSON.stringify(val);
      } else {
        stringVal = JSON.stringify(val);
      }
    } else {
      stringVal = String(val || '');
    }
    
    stringVal = extractText(stringVal);
    
    setForm((prev) => ({ ...prev, [field]: stringVal }));
    setAiSuggestions({ field: '', items: [] });
  };

  // Attachment handlers
  const handleFilePick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type?.startsWith('image/')) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Only image files are supported.', 'الصور فقط مدعومة.'),
      });
      return;
    }

    if (previewURL) URL.revokeObjectURL(previewURL);
    setPreviewURL(URL.createObjectURL(f));
    setFileName(f.name);

    setAttaching(true);
    try {
      const hosted = await uploadImageToImgbb(f);
      setImgbbURL(hosted);
      setSnack({
        open: true,
        severity: 'success',
        msg: t('Image uploaded successfully.', 'تم رفع الصورة بنجاح.'),
      });
    } catch (err) {
      console.error(err);
      setImgbbURL('');
      setSnack({
        open: true,
        severity: 'error',
        msg: err?.message || t('Failed to upload image.', 'فشل رفع الصورة.'),
      });
    } finally {
      setAttaching(false);
    }
  };

  const clearFile = () => {
    if (previewURL) URL.revokeObjectURL(previewURL);
    setPreviewURL('');
    setFileName('');
    setImgbbURL('');
  };

  // Vitals handlers
  const handleVitalsChange = (field) => (e) => {
    setForm((prev) => ({
      ...prev,
      [`vitals${field.toUpperCase()}`]: e.target.value,
    }));
  };

  const availableVitalsFields = [
    { key: 'weight', label: t('Weight', 'الوزن'), unit: 'kg' },
    { key: 'height', label: t('Height', 'الطول'), unit: 'cm' },
    { key: 'bmi', label: t('BMI', 'مؤشر كتلة الجسم') },
    { key: 'sugar', label: t('Blood Sugar', 'سكر الدم'), unit: 'mg/dL' },
    { key: 'resp', label: t('Respiratory Pattern', 'نمط التنفس') },
    { key: 'pain', label: t('Pain Level', 'مستوى الألم') },
  ];

  const handleAddVitalField = () => {
    if (selectedVitalField === 'custom' && customVitalField.trim()) {
      setExtraVitalsFields((prev) => [
        ...prev,
        { key: customVitalField.toLowerCase().replace(/\s+/g, ''), label: customVitalField, custom: true },
      ]);
    } else {
      const field = availableVitalsFields.find((f) => f.key === selectedVitalField);
      if (field && !extraVitalsFields.some((ef) => ef.key === field.key)) {
        setExtraVitalsFields((prev) => [...prev, field]);
      }
    }
    setVitalsDialogOpen(false);
    setSelectedVitalField('');
    setCustomVitalField('');
  };

  // Auto BMI
  React.useEffect(() => {
    const weight = parseFloat(form.vitalsWEIGHT);
    const height = parseFloat(form.vitalsHEIGHT);
    if (weight && height) {
      const bmi = (weight / ((height / 100) ** 2)).toFixed(1);
      setForm((prev) => ({ ...prev, vitalsBMI: bmi }));
    }
  }, [form.vitalsWEIGHT, form.vitalsHEIGHT]);

  // Auto-generate title with AI after filling all fields
  const autoGenerateTitle = React.useCallback(async () => {
    // Check if main clinical fields are filled (all important fields must have data)
    const hasAllMainData = 
      (form.diagnosis?.trim() || form.chiefComplaint?.trim() || form.findings?.trim()) &&
      (medicationsList.some((m) => m.name?.trim()) || testsList.some((t) => t.name?.trim()) || form.procedures?.trim());

    // Only generate if all main fields are filled
    if (!hasAllMainData) return;

    // Don't regenerate if titles are already generated (user might have edited them)
    // Once generated, never regenerate automatically
    if (titleAutoGenerated.ar && titleAutoGenerated.en) return;

    // If titles exist but weren't auto-generated, mark them as generated to prevent regeneration
    if (form.titleAr?.trim() && form.titleEn?.trim() && !titleAutoGenerated.ar && !titleAutoGenerated.en) {
      // User might have manually entered titles, mark as generated to prevent auto-generation
      setTitleAutoGenerated({ ar: true, en: true });
      return;
    }

    setTitleGenerating(true);

    try {
      const token = user ? await user.getIdToken() : '';
      const specialtyName = doctorSpecialty.key 
        ? (isArabic ? doctorSpecialty.ar : doctorSpecialty.en)
        : 'medical';
      
      const dataSummary = [
        form.diagnosis && `التشخيص / Diagnosis: ${form.diagnosis}`,
        form.chiefComplaint && `الشكوى الرئيسية / Chief Complaint: ${form.chiefComplaint}`,
        form.findings && `النتائج / Findings: ${form.findings.substring(0, 150)}`,
        form.procedures && `الإجراءات / Procedures: ${form.procedures.substring(0, 150)}`,
        medicationsList.filter((m) => m.name?.trim()).length > 0 && `الأدوية / Medications: ${medicationsList.filter((m) => m.name?.trim()).map(m => m.name).join(', ')}`,
        testsList.filter((t) => t.name?.trim()).length > 0 && `الفحوصات / Tests: ${testsList.filter((t) => t.name?.trim()).map(t => t.name).join(', ')}`,
      ].filter(Boolean).join('\n\n');

      if (!dataSummary) {
        setTitleGenerating(false);
        return;
      }

      // Generate both Arabic and English titles in parallel
      const generateTitle = async (lang, isAr) => {
        // Only generate if title is empty
        if (isAr && form.titleAr?.trim()) return form.titleAr;
        if (!isAr && form.titleEn?.trim()) return form.titleEn;

        try {
      const res = await fetch('/api/ask-shafy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
              message: `Based on this medical report data for a ${specialtyName} specialist, generate a concise, professional medical report title in ${lang} (maximum 60 characters, no quotes, no explanation):\n\n${dataSummary}\n\nReturn only the title text.`,
              lang: isAr ? 'ar' : 'en',
          enable_rag: false,
          use_server_context: false,
        }),
      });

      const data = await res.json();
          const title = (data?.text || '').trim()
            .replace(/^["']+|["']+$/g, '') // Remove surrounding quotes
            .replace(/["']/g, '') // Remove any remaining quotes
            .replace(/\n.*$/g, '') // Remove newlines and everything after
            .substring(0, 60)
            .trim();
          
          return title || '';
        } catch (err) {
          console.error(`Error generating ${lang} title:`, err);
          return '';
        }
      };

      // Generate both titles in parallel
      const [titleAr, titleEn] = await Promise.all([
        !form.titleAr?.trim() ? generateTitle('Arabic', true) : Promise.resolve(form.titleAr || ''),
        !form.titleEn?.trim() ? generateTitle('English', false) : Promise.resolve(form.titleEn || ''),
      ]);

      // Update form with generated titles
      if (titleAr && !form.titleAr?.trim()) {
        setForm((prev) => ({ ...prev, titleAr }));
        setTitleAutoGenerated((prev) => ({ ...prev, ar: true }));
      }
      if (titleEn && !form.titleEn?.trim()) {
        setForm((prev) => ({ ...prev, titleEn }));
        setTitleAutoGenerated((prev) => ({ ...prev, en: true }));
      }
    } catch (err) {
      console.error('AI title generation error:', err);
    } finally {
      setTitleGenerating(false);
    }
  }, [
    form.diagnosis, 
    form.findings, 
    form.procedures, 
    form.chiefComplaint,
    form.titleAr,
    form.titleEn,
    medicationsList, 
    testsList, 
    isArabic, 
    user,
    doctorSpecialty,
    titleAutoGenerated
  ]);

  // Auto-generate title when all fields are filled
  React.useEffect(() => {
    const timer = setTimeout(() => {
      autoGenerateTitle();
    }, 2000);
    return () => clearTimeout(timer);
  }, [autoGenerateTitle]);

  // Save prescription
  const handleSave = async () => {
    if (!selectedPatient) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please select a patient.', 'يرجى اختيار المريض.'),
      });
      return;
    }

    // Check if at least one field has data
    const hasAnyData = 
      form.titleAr?.trim() ||
      form.titleEn?.trim() ||
      form.diagnosis?.trim() ||
      form.findings?.trim() ||
      form.procedures?.trim() ||
      form.chiefComplaint?.trim() ||
      form.vitalsBP?.trim() ||
      form.vitalsHR?.trim() ||
      form.vitalsTemp?.trim() ||
      form.vitalsSpO2?.trim() ||
      extraVitalsFields.some((f) => form[`vitals${f.key.toUpperCase()}`]?.trim()) ||
      medicationsList.some((m) => m.name?.trim()) ||
      testsList.some((t) => t.name?.trim()) ||
      imgbbURL?.trim();

    if (!hasAnyData) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please fill at least one field.', 'يرجى ملء حقل واحد على الأقل.'),
      });
      return;
    }

    setSubmitting(true);
    try {
      // Filter valid medications and tests (keep all entered data)
      const validMedications = medicationsList.filter((m) => m.name?.trim());
      const validTests = testsList.filter((t) => t.name?.trim());

      // Prepare all data
      const allData = {
        ...form,
        medicationsList: validMedications,
        testsList: validTests,
        clinicalScores: clinicalScores.length ? clinicalScores : null,
        imgbbURL,
        extraVitalsFields: extraVitalsFields.map((f) => ({
          key: f.key,
          label: f.label,
          value: form[`vitals${f.key.toUpperCase()}`] || '',
        })),
      };

      // Save to reports collection (for reports list)
      await addDoc(collection(db, 'reports'), {
        type: 'clinical',
        patientID: selectedPatient.id,
        patientName: selectedPatient.name,
        ...allData,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        appointmentId: router.query.appointmentId || null,
      });

      // Save to patient profile (all data)
      const patientRef = doc(db, 'patients', selectedPatient.id);
      const prescriptionData = {
        ...allData,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        appointmentId: router.query.appointmentId || null,
      };

      // Add to prescriptions array in patient profile
      await updateDoc(patientRef, {
        prescriptions: arrayUnion(prescriptionData),
        updatedAt: serverTimestamp(),
      });

      setSnack({
        open: true,
        severity: 'success',
        msg: t('Prescription saved successfully!', 'تم حفظ الوصفة بنجاح!'),
      });

      // Reset form
      setSelectedPatient(null);
      setPatientInfo({ mrn: '', sex: '', dobStr: '', phone: '' });
      setForm({
        titleAr: '',
        titleEn: '',
        dateStr: '',
        diagnosis: '',
        findings: '',
        procedures: '',
        chiefComplaint: '',
        tooth: '',
        vitalsBP: '',
        vitalsHR: '',
        vitalsTemp: '',
        vitalsSpO2: '',
      });
      setPreviewURL('');
      setFileName('');
      setImgbbURL('');
      setExtraVitalsFields([]);
      setMedicationsList([{ name: '', dose: '', frequency: '', duration: '', notes: '' }]);
      setTestsList([{ name: '', notes: '' }]);
      setClinicalScores([]);
      setSafetyReport(null);
      setTitleAutoGenerated({ ar: false, en: false });
      setTitleGenerating(false);

      // Redirect after a short delay
      setTimeout(() => {
        router.push(`/patient-reports${isArabic ? '?lang=ar' : ''}`);
      }, 1500);
    } catch (err) {
      console.error(err);
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Failed to save prescription.', 'فشل حفظ الوصفة.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Share prescription via WhatsApp
  const handleWhatsAppShare = () => {
    if (!selectedPatient) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please select a patient first.', 'يرجى اختيار المريض أولاً.'),
      });
      return;
    }

    const hasMedications = medicationsList.some((m) => m.name?.trim());
    const hasTests = testsList.some((t) => t.name?.trim());

    if (!hasMedications && !hasTests) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please add at least one medication or test.', 'يرجى إضافة دواء أو فحص واحد على الأقل.'),
      });
      return;
    }

    const patientPhone = patientInfo.phone || selectedPatient.phone || '';
    if (!patientPhone) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Patient phone number is required for WhatsApp sharing.', 'رقم هاتف المريض مطلوب للمشاركة عبر واتساب.'),
      });
      return;
    }

    // Format phone number (remove non-digits, ensure Egyptian format with +20)
    const phoneRaw = String(patientPhone || '').replace(/\D/g, '');
    if (!phoneRaw) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Invalid phone number.', 'رقم الهاتف غير صحيح.'),
      });
      return;
    }
    
    // Always treat as Egyptian number: +20 (Egypt country code for WhatsApp)
    // Remove leading zeros and ensure it starts with +20
    let phoneDigits = phoneRaw.replace(/^0+/, '');
    let formattedPhone;
    
    if (phoneDigits.startsWith('20')) {
      // Already starts with 20
      formattedPhone = `+${phoneDigits}`;
    } else {
      // Add +20 (Egypt country code for WhatsApp)
      formattedPhone = `+20${phoneDigits}`;
    }

    // Build prescription message
    const patientName = selectedPatient.name || selectedPatient.id || t('Patient', 'المريض');
    const today = new Date().toLocaleDateString(isArabic ? 'ar-EG' : 'en-US');
    
    const messageLines = [
      isArabic ? '📋 وصفة طبية' : '📋 Medical Prescription',
      '',
      `${isArabic ? 'اسم المريض' : 'Patient Name'}: ${patientName}`,
      `${isArabic ? 'التاريخ' : 'Date'}: ${today}`,
      '',
    ];

    // Add medications
    const medications = medicationsList.filter((m) => m.name?.trim());
    if (medications.length > 0) {
      messageLines.push(isArabic ? '💊 الأدوية:' : '💊 Medications:');
      medications.forEach((m) => {
        const medLine = `• ${m.name || ''}`;
        const details = [];
        if (m.dose) details.push(`${isArabic ? 'الجرعة' : 'Dose'}: ${m.dose}`);
        if (m.frequency) details.push(`${isArabic ? 'التكرار' : 'Frequency'}: ${m.frequency}`);
        if (m.duration) details.push(`${isArabic ? 'المدة' : 'Duration'}: ${m.duration}`);
        if (m.notes) details.push(m.notes);
        messageLines.push(medLine + (details.length > 0 ? ` (${details.join(', ')})` : ''));
      });
      messageLines.push('');
    }

    // Add tests
    const tests = testsList.filter((t) => t.name?.trim());
    if (tests.length > 0) {
      messageLines.push(isArabic ? '🔬 الفحوصات المطلوبة:' : '🔬 Required Tests:');
      tests.forEach((t) => {
        const testLine = `• ${t.name || ''}`;
        if (t.notes) {
          messageLines.push(`${testLine} - ${t.notes}`);
        } else {
          messageLines.push(testLine);
        }
      });
    }

    const message = messageLines.join('\n');
    const waUrl = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // Print prescription
  const handlePrint = () => {
    if (!selectedPatient) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please select a patient first.', 'يرجى اختيار المريض أولاً.'),
      });
      return;
    }

    const hasMedications = medicationsList.some((m) => m.name?.trim());
    const hasTests = testsList.some((t) => t.name?.trim());

    if (!hasMedications && !hasTests) {
      setSnack({
        open: true,
        severity: 'error',
        msg: t('Please add at least one medication or test.', 'يرجى إضافة دواء أو فحص واحد على الأقل.'),
      });
      return;
    }

    // Create print window
    const printWindow = window.open('', '_blank', 'width=600,height=800');
    if (!printWindow) {
      setSnack({
        open: true,
        severity: 'warning',
        msg: t('Please enable popups to print.', 'يرجى تفعيل النوافذ المنبثقة للطباعة.'),
      });
      return;
    }

    const doctorName = user?.displayName || user?.email || '';
    const today = new Date().toLocaleDateString(isArabic ? 'ar-EG' : 'en-US');

    const medicationsHtml = medicationsList
      .filter((m) => m.name?.trim())
      .map(
        (m) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${m.name || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${m.dose || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${m.frequency || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${m.duration || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${m.notes || ''}</td>
      </tr>
    `
      )
      .join('');

    const testsHtml = testsList
      .filter((t) => t.name?.trim())
      .map(
        (t) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${t.name || ''}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">${t.notes || ''}</td>
      </tr>
    `
      )
      .join('');

    const html = `
      <!DOCTYPE html>
      <html dir="${dir}" lang="${isArabic ? 'ar' : 'en'}">
      <head>
        <meta charset="UTF-8">
        <title>${t('Prescription', 'وصفة طبية')}</title>
        <style>
          @page {
            size: 165mm 250mm;
            margin: 15mm;
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: 'Arial', 'Tahoma', sans-serif;
            font-size: 12px;
            line-height: 1.6;
            color: #000;
            padding: 20px;
            direction: ${dir};
            text-align: ${isArabic ? 'right' : 'left'};
          }
          .header {
            border-bottom: 2px solid #000;
            padding-bottom: 10px;
            margin-bottom: 15px;
          }
          .header h1 {
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 5px;
          }
          .patient-info {
            margin-bottom: 15px;
            padding: 10px;
            background: #f5f5f5;
            border-radius: 5px;
          }
          .patient-info p {
            margin: 3px 0;
            font-size: 11px;
          }
          .section {
            margin-bottom: 20px;
          }
          .section-title {
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 10px;
            padding-bottom: 5px;
            border-bottom: 1px solid #ccc;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 15px;
          }
          table th {
            background: #f0f0f0;
            padding: 8px;
            text-align: ${isArabic ? 'right' : 'left'};
            font-weight: bold;
            font-size: 11px;
            border: 1px solid #ddd;
          }
          table td {
            padding: 8px;
            border: 1px solid #ddd;
            font-size: 11px;
          }
          .footer {
            margin-top: 20px;
            padding-top: 10px;
            border-top: 1px solid #ccc;
            text-align: ${isArabic ? 'right' : 'left'};
            font-size: 10px;
          }
          .signature {
            margin-top: 30px;
            text-align: ${isArabic ? 'right' : 'left'};
          }
          @media print {
            body {
              padding: 0;
            }
            .no-print {
              display: none;
            }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${t('Medical Prescription', 'وصفة طبية')}</h1>
        </div>

        <div class="patient-info">
          <p><strong>${t('Patient Name', 'اسم المريض')}:</strong> ${selectedPatient.name}</p>
          ${patientInfo.mrn ? `<p><strong>${t('MRN', 'رقم الملف')}:</strong> ${patientInfo.mrn}</p>` : ''}
          ${patientInfo.phone ? `<p><strong>${t('Phone', 'الهاتف')}:</strong> ${patientInfo.phone}</p>` : ''}
          <p><strong>${t('Date', 'التاريخ')}:</strong> ${today}</p>
        </div>

        ${medicationsHtml ? `
        <div class="section">
          <div class="section-title">${t('Medications', 'الأدوية')}</div>
          <table>
            <thead>
              <tr>
                <th>${t('Medicine', 'الدواء')}</th>
                <th style="text-align: center;">${t('Dose', 'الجرعة')}</th>
                <th style="text-align: center;">${t('Frequency', 'التكرار')}</th>
                <th style="text-align: center;">${t('Duration', 'المدة')}</th>
                <th>${t('Notes', 'ملاحظات')}</th>
              </tr>
            </thead>
            <tbody>
              ${medicationsHtml}
            </tbody>
          </table>
        </div>
        ` : ''}

        ${testsHtml ? `
        <div class="section">
          <div class="section-title">${t('Medical Tests', 'الفحوصات الطبية')}</div>
          <table>
            <thead>
              <tr>
                <th>${t('Test Name', 'اسم الفحص')}</th>
                <th>${t('Notes / Instructions', 'ملاحظات / تعليمات')}</th>
              </tr>
            </thead>
            <tbody>
              ${testsHtml}
            </tbody>
          </table>
        </div>
        ` : ''}

        ${isDentist && (form.tooth || form.chiefComplaint || form.findings || form.diagnosis || form.procedures) ? `
        <div class="section">
          <div class="section-title">${t('Dental Clinical Note', 'ملاحظة سريرية سنية')}</div>
          <p><strong>${t('Tooth (FDI)', 'السن (FDI)')}:</strong> ${form.tooth || '—'}</p>
          ${form.chiefComplaint ? `<p><strong>${t('Chief Complaint', 'الشكوى')}:</strong> ${form.chiefComplaint}</p>` : ''}
          ${form.findings ? `<p><strong>${t('Findings', 'الفحص')}:</strong> ${form.findings}</p>` : ''}
          ${form.diagnosis ? `<p><strong>${t('Diagnosis', 'التشخيص')}:</strong> ${form.diagnosis}</p>` : ''}
          ${form.procedures ? `<p><strong>${t('Procedure', 'الإجراء')}:</strong> ${form.procedures}</p>` : ''}
        </div>
        ` : ''}

        <div class="footer">
          <div class="signature">
            <p><strong>${t('Doctor', 'الطبيب')}:</strong> ${doctorName}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();

    // Wait for content to load, then print
    setTimeout(() => {
      printWindow.print();
    }, 250);
  };

  const applyNormalVitals = () => {
    setForm((prev) => ({
      ...prev,
      vitalsBP: '120/80',
      vitalsHR: '75',
      vitalsTemp: '37.0',
      vitalsSpO2: '98',
    }));
  };

  const quickAddLabTest = (testName) => {
    setTestsList((prev) => {
      if (prev.some((x) => String(x.name || '').toLowerCase() === testName.toLowerCase())) {
        return prev;
      }
      if (prev.length === 1 && !prev[0].name?.trim() && !prev[0].notes?.trim()) {
        return [{ name: testName, notes: '' }];
      }
      return [...prev, { name: testName, notes: '' }];
    });
  };

  const filledMedsCount = medicationsList.filter((m) => String(m?.name || '').trim()).length;
  const filledTestsCount = testsList.filter((x) => String(x?.name || '').trim()).length;
  const hasClinicalFilled = Boolean(form.chiefComplaint.trim() || form.diagnosis.trim() || form.findings.trim());
  const hasVitalsFilled = Boolean(form.vitalsBP || form.vitalsHR || form.vitalsTemp || form.vitalsSpO2);

  // One section at a time: the doctor moves through the report in clear steps instead of
  // scrolling past six stacked panels.
  const WIZARD_STEPS = [
    { id: 'rx-sec-patient', label: t('Patient', 'المريض'), done: Boolean(selectedPatient) },
    { id: 'rx-sec-clinical', label: t('Clinical', 'التشخيص'), done: hasClinicalFilled },
    { id: 'rx-sec-vitals', label: t('Vitals', 'العلامات'), done: hasVitalsFilled },
    { id: 'rx-sec-meds', label: `${t('Meds', 'الأدوية')} (${filledMedsCount})`, done: filledMedsCount > 0 },
    { id: 'rx-sec-tests', label: `${t('Tests', 'الفحوصات')} (${filledTestsCount})`, done: filledTestsCount > 0 },
    { id: 'rx-sec-meta', label: t('Title & attachment', 'العنوان والمرفق'), done: Boolean(form.titleAr || form.titleEn || previewURL) },
    { id: 'rx-sec-review', label: t('Review', 'المراجعة'), done: false },
  ];
  const goStep = (next) => {
    setStep(Math.max(0, Math.min(WIZARD_STEPS.length - 1, next)));
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const patientAllergiesList = String(patientInfo.allergies || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !['none', 'لا يوجد'].includes(s.toLowerCase()));
  const patientConditionsList = String(patientInfo.conditions || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Protected>
      <AppLayout
        title={t('New Prescription & Clinical Report', 'وصفة طبية وتقرير سريري جديد')}
        subtitle={t('Fast structured clinical entry with AI suggestions & 1-tap presets', 'إدخال سريري سريع مع اقتراحات ذكية وقوالب جاهزة للجرعات والفحوصات')}
      >
        <Box dir={dir} sx={{ pb: 11 }}>
          <Container maxWidth="lg" disableGutters>
            {/* Royal Sapphire Hero Header */}
            <div className="shafy-hero-shell" style={{ padding: '22px 26px', marginBottom: '18px' }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                justifyContent="space-between"
                spacing={2}
                sx={{ position: 'relative', zIndex: 2 }}
              >
                <Box>
                  <Typography variant="h4" fontWeight={900} sx={{ color: '#ffffff', fontSize: { xs: '1.35rem', md: '1.68rem' } }}>
                    {t('New Prescription & Clinical Report', 'كتابة وصفة وتقرير سريري')}
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#dbeafe', mt: 0.4, fontWeight: 600 }}>
                    {selectedPatient
                      ? `${t('Patient:', 'المريض:')} ${selectedPatient.name}`
                      : t('Select a patient and document clinical findings, vitals, medications & tests', 'اختر المريض وسجّل التشخيص، العلامات الحيوية، الأدوية والفحوصات')}
                  </Typography>
                </Box>

                <Stack direction="row" spacing={1.25} flexWrap="wrap">
                  <Button
                    component={Link}
                    href={`/patient-reports${isArabic ? '?lang=ar' : ''}`}
                    startIcon={isArabic ? null : <ArrowBackIcon />}
                    endIcon={isArabic ? <ArrowBackIcon /> : null}
                    sx={{
                      borderRadius: '12px',
                      color: '#ffffff',
                      bgcolor: 'rgba(255,255,255,0.14)',
                      border: '1px solid rgba(255,255,255,0.28)',
                      px: 2,
                      '&:hover': { bgcolor: 'rgba(255,255,255,0.22)' },
                    }}
                  >
                    {t('Back', 'رجوع')}
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<WhatsAppIcon />}
                    onClick={handleWhatsAppShare}
                    sx={{
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                      boxShadow: '0 6px 16px rgba(37, 211, 102, 0.35)',
                    }}
                  >
                    {t('WhatsApp', 'واتساب')}
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<PrintIcon />}
                    onClick={handlePrint}
                    sx={{
                      borderRadius: '12px',
                      bgcolor: '#ffffff !important',
                      background: '#ffffff !important',
                      color: '#1d4ed8 !important',
                    }}
                  >
                    {t('Print', 'طباعة')}
                  </Button>
                </Stack>
              </Stack>
            </div>

            {/* One step at a time: no more six stacked sections */}
            <StepFlow steps={WIZARD_STEPS} value={step} onChange={goStep} isArabic={isArabic} sx={{ mb: 2.5 }} />
            <style>{WIZARD_STEPS.map((section, index) => (index === step ? '' : `#${section.id}{display:none !important}`)).join('\n')}</style>

            {/* 1. Patient Selection + Clinical Safety Banner */}
            <Paper
              id="rx-sec-patient"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #2563eb',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2.5 }}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 6px 16px -4px rgba(37, 99, 235, 0.36)',
                    }}
                  >
                    <PersonIcon sx={{ color: 'white', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                      {t('1. Patient Information', '١. اختيار المريض')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                      {t('Search by name or phone number', 'ابحث بالاسم أو رقم الهاتف لعرض ملف المريض وتنبيهات الحساسية')}
                    </Typography>
                  </Box>
                </Stack>
              </Stack>

              <Autocomplete
                options={patients}
                loading={patientsLoading}
                value={selectedPatient}
                onChange={async (_, value) => {
                  setSelectedPatient(value);
                  await fetchPatientInfo(value?.id);
                }}
                getOptionLabel={(opt) => opt?.name || ''}
                isOptionEqualToValue={(opt, val) => opt.id === val.id}
                noOptionsText={t('No patients found', 'لا يوجد مرضى')}
                filterOptions={(options, { inputValue }) => {
                  if (!inputValue) return options;
                  const q = inputValue.toLowerCase();
                  return options.filter((opt) => {
                    const name = (opt.name || '').toLowerCase();
                    const phone = (opt.phone || '').toLowerCase();
                    return name.includes(q) || phone.includes(q);
                  });
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label={t('Select Patient *', 'اختر المريض *')}
                    placeholder={t('Search by name or phone', 'ابحث بالاسم أو الهاتف')}
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <>
                          {patientsLoading && <CircularProgress size={18} />}
                          {params.InputProps.endAdornment}
                        </>
                      ),
                    }}
                  />
                )}
              />

              {selectedPatient && (
                <>
                  <Grid container spacing={1.5} sx={{ mt: 1.5 }}>
                    {[
                      { label: t('Phone', 'الهاتف'), value: patientInfo.phone },
                      { label: t('Age', 'العمر'), value: patientInfo.age || '—' },
                      { label: t('Gender', 'النوع'), value: patientInfo.sex || '—' },
                      { label: t('Blood Type', 'فصيلة الدم'), value: patientInfo.bloodType || '—' },
                    ].map((item, idx) => (
                      <Grid item xs={6} sm={3} key={idx}>
                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: '13px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>{item.label}</div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 900, color: '#0f172a', marginTop: '2px' }}>
                            {item.value || '—'}
                          </div>
                        </div>
                      </Grid>
                    ))}
                  </Grid>

                  {/* Live Clinical Safety Banner inside Prescription Form */}
                  {(patientAllergiesList.length > 0 || patientConditionsList.length > 0 || patientInfo.isDiabetic || patientInfo.isPregnant) && (
                    <div
                      style={{
                        marginTop: '14px',
                        padding: '11px 14px',
                        borderRadius: '13px',
                        background: '#fef2f2',
                        border: '1.5px solid #fecaca',
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', fontWeight: 900, color: '#b91c1c' }}>
                        {t('⚠ Patient Safety Alerts:', '⚠ تنبيهات هامة قبل وصف الأدوية:')}
                      </span>
                      {patientAllergiesList.map((al, i) => (
                        <span key={`rx-al-${i}`} style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: '#ef4444', color: '#ffffff' }}>
                          {t('Allergy:', 'حساسية:')} {al}
                        </span>
                      ))}
                      {patientConditionsList.map((cd, i) => (
                        <span key={`rx-cd-${i}`} style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: '#f59e0b', color: '#ffffff' }}>
                          {cd}
                        </span>
                      ))}
                      {patientInfo.isDiabetic && (
                        <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: '#d97706', color: '#ffffff' }}>
                          {t('Diabetic', 'مريض سكري')}
                        </span>
                      )}
                      {patientInfo.isPregnant && (
                        <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '3px 10px', borderRadius: '999px', background: '#db2777', color: '#ffffff' }}>
                          {t('Pregnant', 'حامل')}
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </Paper>

            {isDentist && selectedPatient ? (
              <DentalCasePanel
                patientId={selectedPatient.id}
                patientName={selectedPatient.name || ''}
                doctorUid={doctorUid || user?.uid}
                isArabic={isArabic}
                appointmentId={router.query.appointmentId || ''}
                sx={{ mb: 2.5 }}
                onInsert={(field, text) => setForm((current) => ({
                  ...current,
                  [field]: current[field] ? `${current[field]}\n${text}` : text,
                }))}
              />
            ) : null}

            {/* 2. Clinical Section */}
            <Paper
              id="rx-sec-clinical"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #10b981',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2.5 }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '13px',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 6px 16px -4px rgba(16, 185, 129, 0.36)',
                  }}
                >
                  <HealingIcon sx={{ color: 'white', fontSize: 22 }} />
                </Box>
                <Box>
                  <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                    {t('2. Clinical Assessment & Diagnosis', '٢. التقييم السريري والتشخيص')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                    {t('Focus any field for AI clinical suggestions', 'اضغط داخل أي خانة للحصول على اقتراحات طبية ذكية')}
                  </Typography>
                </Box>
              </Stack>
              {isDentist && (
                <Box sx={{ mb: 2.5 }}>
                  <DentalNoteTemplates
                    isArabic={isArabic}
                    onApply={(template) => {
                      const written = [form.chiefComplaint, form.findings, form.diagnosis, form.procedures]
                        .some((value) => String(value || '').trim());
                      if (written && !window.confirm(t(
                        'This replaces the clinical text already written. Continue?',
                        'هيتم استبدال النص السريري المكتوب. تكمل؟'
                      ))) return;
                      setForm((current) => ({
                        ...current,
                        chiefComplaint: template.complaint,
                        findings: template.findings,
                        diagnosis: template.diagnosis,
                        procedures: template.plan,
                      }));
                    }}
                  />
                </Box>
              )}
              <ClinicalNoteFields
                isArabic={isArabic}
                isDental={isDentist}
                value={{ complaint: form.chiefComplaint, findings: form.findings, diagnosis: form.diagnosis, procedure: form.procedures }}
                onChange={(key, value) => {
                  const target = key === 'complaint' ? 'chiefComplaint' : key === 'procedure' ? 'procedures' : key;
                  handleFormChange(target)({ target: { value } });
                }}
                fieldExtra={(key) => {
                  const target = key === 'complaint' ? 'chiefComplaint' : key === 'procedure' ? 'procedures' : key;
                  return <AISuggestionsBox field={target} onSelect={(val) => insertSuggestion(target, val)} />;
                }}
                before={isDentist ? (
                  <Grid item xs={12} sm={6} md={4}>
                    <TextField
                      select
                      fullWidth
                      label={t('Tooth (FDI)', 'السن (FDI)')}
                      value={form.tooth}
                      onChange={handleFormChange('tooth')}
                      helperText={t('Optional — attaches the report to one tooth', 'اختياري — يربط التقرير بسن واحد')}
                    >
                      <MenuItem value="">—</MenuItem>
                      {allTeeth.map((tooth) => <MenuItem key={tooth} value={tooth}>{tooth}</MenuItem>)}
                    </TextField>
                  </Grid>
                ) : null}
                config={{
                  complaint: { multiline: false, maxLength: 160, onFocus: handleFieldFocus('chiefComplaint') },
                  findings: { minRows: 3, maxLength: 800, onFocus: handleFieldFocus('findings') },
                  diagnosis: { multiline: false, maxLength: 200, onFocus: handleFieldFocus('diagnosis') },
                  procedure: { minRows: 3, maxLength: 600, onFocus: handleFieldFocus('procedures') },
                }}
              />
            </Paper>

            {/* 3. Vitals Section with 1-Click Normal Preset */}
            <Paper
              id="rx-sec-vitals"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #ef4444',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1.5} sx={{ mb: 2.5 }}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 6px 16px -4px rgba(239, 68, 68, 0.36)',
                    }}
                  >
                    <FavoriteIcon sx={{ color: 'white', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                      {t('3. Vital Signs', '٣. العلامات الحيوية')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                      {t('Use 1-click preset for normal vitals or pick values', 'املأ القيم الطبيعية بضغطة واحدة أو عدّلها يدوياً')}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setCalcOpen(true)}
                    startIcon={<CalculateRoundedIcon sx={{ fontSize: 16 }} />}
                    sx={{
                      borderRadius: '11px',
                      borderColor: '#bfdbfe',
                      bgcolor: '#eff6ff',
                      color: '#1d4ed8',
                      fontWeight: 800,
                      textTransform: 'none',
                      '&:hover': { bgcolor: '#dbeafe', borderColor: '#2563eb' },
                    }}
                  >
                    {t('Clinical Calculators (CHA₂DS₂ / eGFR / BMI)', 'حاسبات طبية (CHA₂DS₂ / eGFR / BMI)')}
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={applyNormalVitals}
                    startIcon={<AutoAwesomeIcon sx={{ fontSize: 16 }} />}
                    sx={{
                      borderRadius: '11px',
                      borderColor: '#fecaca',
                      bgcolor: '#fef2f2',
                      color: '#b91c1c',
                      fontWeight: 800,
                      '&:hover': { bgcolor: '#fee2e2', borderColor: '#ef4444' },
                    }}
                  >
                    {t('Normal Vitals (120/80 • 75 • 37°C • 98%)', 'قيم طبيعية سريعة (120/80 • 75 • 37°)')}
                  </Button>
                </Stack>
              </Stack>
              {clinicalScores.length > 0 && (
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                  {clinicalScores.map((s) => (
                    <Chip
                      key={s.id}
                      size="small"
                      icon={<CalculateRoundedIcon sx={{ fontSize: 15 }} />}
                      label={`${s.name}: ${s.scoreText} (${s.levelAr})`}
                      sx={{ fontWeight: 800, bgcolor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                    />
                  ))}
                </Stack>
              )}
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    freeSolo
                    options={['100/60', '105/65', '110/70', '115/75', '120/80', '125/85', '130/90', '135/95', '140/100']}
                    value={form.vitalsBP || null}
                    onChange={(event, newValue) => {
                      setForm((prev) => ({ ...prev, vitalsBP: newValue || '' }));
                    }}
                    onInputChange={(event, newInputValue) => {
                      setForm((prev) => ({ ...prev, vitalsBP: newInputValue }));
                    }}
                    renderInput={(params) => (
                  <TextField
                        {...params}
                    label={t('Blood Pressure', 'ضغط الدم')}
                    InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <>
                              <InputAdornment position="end" sx={{ mr: 1 }}>mmHg</InputAdornment>
                              {params.InputProps.endAdornment}
                            </>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    freeSolo
                    options={['55', '60', '65', '70', '75', '80', '85', '90', '95', '100', '110']}
                    value={form.vitalsHR || null}
                    onChange={(event, newValue) => {
                      setForm((prev) => ({ ...prev, vitalsHR: newValue || '' }));
                    }}
                    onInputChange={(event, newInputValue) => {
                      setForm((prev) => ({ ...prev, vitalsHR: newInputValue }));
                    }}
                    renderInput={(params) => (
                  <TextField
                        {...params}
                    label={t('Heart Rate', 'نبض القلب')}
                    InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <>
                              <InputAdornment position="end" sx={{ mr: 1 }}>bpm</InputAdornment>
                              {params.InputProps.endAdornment}
                            </>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    freeSolo
                    options={['36.0', '36.3', '36.5', '36.7', '37.0', '37.3', '37.5', '37.8', '38.0', '38.5', '39.0']}
                    value={form.vitalsTemp || null}
                    onChange={(event, newValue) => {
                      setForm((prev) => ({ ...prev, vitalsTemp: newValue || '' }));
                    }}
                    onInputChange={(event, newInputValue) => {
                      setForm((prev) => ({ ...prev, vitalsTemp: newInputValue }));
                    }}
                    renderInput={(params) => (
                  <TextField
                        {...params}
                    label={t('Temperature', 'درجة الحرارة')}
                    InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <>
                              <InputAdornment position="end" sx={{ mr: 1 }}>°C</InputAdornment>
                              {params.InputProps.endAdornment}
                            </>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <Autocomplete
                    freeSolo
                    options={['90', '92', '93', '94', '95', '96', '97', '98', '99', '100']}
                    value={form.vitalsSpO2 || null}
                    onChange={(event, newValue) => {
                      setForm((prev) => ({ ...prev, vitalsSpO2: newValue || '' }));
                    }}
                    onInputChange={(event, newInputValue) => {
                      setForm((prev) => ({ ...prev, vitalsSpO2: newInputValue }));
                    }}
                    renderInput={(params) => (
                  <TextField
                        {...params}
                    label={t('SpO₂', 'نسبة الأوكسجين')}
                    InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <>
                              <InputAdornment position="end" sx={{ mr: 1 }}>%</InputAdornment>
                              {params.InputProps.endAdornment}
                            </>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                {extraVitalsFields.map((field) => (
                  <Grid item xs={12} sm={6} md={3} key={field.key}>
                    <TextField
                      label={field.label}
                      value={form[`vitals${field.key.toUpperCase()}`] || ''}
                      onChange={handleVitalsChange(field.key)}
                      fullWidth
                      InputProps={{
                        endAdornment: field.unit ? <InputAdornment position="end">{field.unit}</InputAdornment> : null,
                      }}
                    />
                  </Grid>
                ))}
              </Grid>
              <Box sx={{ mt: 3 }}>
                <Button
                  startIcon={<AddCircleOutlineIcon />}
                  onClick={() => setVitalsDialogOpen(true)}
                  variant="outlined"
                >
                  {t('Add Field', 'إضافة حقل جديد')}
                </Button>
              </Box>
              <Dialog open={vitalsDialogOpen} onClose={() => setVitalsDialogOpen(false)}>
                <DialogTitle>{t('Add New Field', 'إضافة حقل جديد')}</DialogTitle>
                <DialogContent sx={{ pt: 2 }}>
                  <FormControl fullWidth sx={{ mb: 2 }}>
                    <InputLabel>{t('Select Field', 'اختر الحقل')}</InputLabel>
                    <Select
                      value={selectedVitalField}
                      label={t('Select Field', 'اختر الحقل')}
                      onChange={(e) => setSelectedVitalField(e.target.value)}
                    >
                      {availableVitalsFields.map((f) => (
                        <MenuItem key={f.key} value={f.key}>{f.label}</MenuItem>
                      ))}
                      <MenuItem value="custom">{t('Custom Field', 'حقل مخصص')}</MenuItem>
                    </Select>
                  </FormControl>
                  {selectedVitalField === 'custom' && (
                    <TextField
                      label={t('Custom Field Name', 'اسم الحقل المخصص')}
                      value={customVitalField}
                      onChange={(e) => setCustomVitalField(e.target.value)}
                      fullWidth
                    />
                  )}
                </DialogContent>
                <DialogActions>
                  <Button onClick={() => setVitalsDialogOpen(false)}>{t('Cancel', 'إلغاء')}</Button>
                  <Button onClick={handleAddVitalField} variant="contained">{t('Add', 'إضافة')}</Button>
                </DialogActions>
              </Dialog>
            </Paper>

            {/* 4. Medications with Quick Dose / Frequency / Duration Chips */}
            <Paper
              id="rx-sec-meds"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #2563eb',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2.5 }}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 6px 16px -4px rgba(37, 99, 235, 0.36)',
                    }}
                  >
                    <MedicationIcon sx={{ color: 'white', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                      {t('4. Prescribed Medications', '٤. الأدوية الموصوفة')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                      {t('Type drug name + tap quick frequency & duration chips', 'ابحث عن الدواء ثم اختر التكرار والمدة بضغطة واحدة')}
                    </Typography>
                  </Box>
                </Stack>
                <Button
                  size="small"
                  startIcon={<AddCircleOutlineIcon />}
                  onClick={addMedication}
                  variant="contained"
                  sx={{ borderRadius: '11px', px: 2 }}
                >
                  {t('Add Drug', 'إضافة دواء')}
                </Button>
              </Stack>

              {isDentist && (
                <Box sx={{ mb: 1.5 }}>
                  <DentalRxPresets
                    isArabic={isArabic}
                    onApply={(preset) => {
                      if (medicationsList.some((med) => med.name?.trim()) && !window.confirm(t(
                        'This replaces the medications already added. Continue?',
                        'هيتم استبدال الأدوية المكتوبة. تكمل؟'
                      ))) return;
                      setMedicationsList(preset.meds.map((med) => ({ ...med, notes: '' })));
                    }}
                  />
                </Box>
              )}

              <Stack spacing={2}>
                {medicationsList.map((m, idx) => (
                  <Paper
                    key={idx}
                    variant="outlined"
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      borderStyle: 'dashed',
                      borderColor: (t) => alpha(t.palette.divider, 0.8),
                      position: 'relative',
                      zIndex: 1,
                      '&:has(.MuiAutocomplete-popper)': {
                        zIndex: 10,
                      },
                    }}
                  >
                    <Grid container spacing={1.5} alignItems="flex-start">
                      <Grid item xs={12} sx={{ width: '100%' }}>
                        <Box sx={{ width: '100%' }}>
                          <Autocomplete
                            freeSolo
                            autoHighlight
                            loading={drugLoading}
                            disablePortal={true}
                            openOnFocus={false}
                            options={filterDrugs(m.name || '', drugOptions)}
                            value={m.name || null}
                            onChange={(event, newValue) => {
                              // Handle selection from list or clearing
                              if (newValue) {
                                const selectedName = typeof newValue === 'string' 
                                  ? newValue 
                                  : (newValue.displayName || newValue.brandName || newValue.genericName || '');
                                updateMedication(idx, 'name', selectedName);
                              } else {
                                // Clear the field
                                updateMedication(idx, 'name', '');
                              }
                            }}
                            onInputChange={(event, newInputValue, reason) => {
                              // Handle typing/free text input
                              // Update only when user types (not when selecting from list or clearing)
                              if (reason === 'input') {
                                updateMedication(idx, 'name', newInputValue || '');
                              }
                            }}
                            getOptionLabel={(opt) => {
                              if (typeof opt === 'string') return opt;
                              return opt.displayName || opt.brandName || opt.genericName || '';
                            }}
                            renderOption={(props, option) => {
                              // Render medicine options with clear display
                              if (typeof option === 'string') {
                                return (
                                  <Box component="li" {...props} sx={{ py: 1.5, whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                    <Typography variant="body2" fontWeight={600} sx={{ width: '100%' }}>
                                      {option}
                                    </Typography>
                                  </Box>
                                );
                              }
                              
                              // Get all possible name fields
                              const displayName = String(option.displayName || option.brandName || option.name || '').trim();
                              const genericName = String(option.genericName || option.scientificName || '').trim();
                              
                              // Always show displayName as primary (it contains the full name with form)
                              // Show genericName if it exists and is different (even if similar, show it for clarity)
                              const primaryName = displayName || genericName || '—';
                              const showGeneric = genericName && genericName.length > 0 && genericName !== primaryName;
                              
                              return (
                                <Box component="li" {...props} sx={{ py: 1.5, px: 1.5, whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                  <Stack spacing={0.5} sx={{ width: '100%' }}>
                                    <Typography 
                                      variant="body2" 
                                      fontWeight={700} 
                                      sx={{ 
                                        color: 'primary.main',
                                        width: '100%',
                                        wordBreak: 'break-word',
                                        lineHeight: 1.4,
                                      }}
                                    >
                                      {primaryName}
                                    </Typography>
                                    {showGeneric && (
                                      <Typography 
                                        variant="caption" 
                                        color="text.secondary" 
                                        sx={{ 
                                          fontSize: '0.75rem',
                                          width: '100%',
                                          wordBreak: 'break-word',
                                          lineHeight: 1.3,
                                        }}
                                      >
                                        {t('Generic', 'الاسم العلمي')}: {genericName}
                                      </Typography>
                                    )}
                                  </Stack>
                                </Box>
                              );
                            }}
                            isOptionEqualToValue={(option, value) => {
                              // Compare options properly
                              if (typeof option === 'string' && typeof value === 'string') {
                                return option === value;
                              }
                              if (typeof option === 'object' && typeof value === 'string') {
                                const optionName = option.displayName || option.brandName || option.genericName || '';
                                return optionName === value;
                              }
                              return false;
                            }}
                            ListboxProps={{
                              sx: {
                                maxHeight: '400px',
                                width: '100%',
                                '& .MuiAutocomplete-option': {
                                  minHeight: 'auto',
                                  padding: '12px 16px',
                                  whiteSpace: 'normal',
                                  wordBreak: 'break-word',
                                },
                              },
                            }}
                            slotProps={{
                              popper: {
                                placement: 'bottom-start',
                                disablePortal: true,
                                modifiers: [
                                  {
                                    name: 'offset',
                                    options: {
                                      offset: [0, 4],
                                    },
                                  },
                                  {
                                    name: 'preventOverflow',
                                    enabled: true,
                                    options: {
                                      altAxis: false,
                                      altBoundary: false,
                                      tether: false,
                                      rootBoundary: 'clippingParents',
                                      padding: 8,
                                    },
                                  },
                                  {
                                    name: 'flip',
                                    enabled: false,
                                  },
                                ],
                              },
                              paper: {
                                sx: {
                                  minWidth: '100%',
                                  width: 'max-content',
                                  maxWidth: '600px',
                                  '@media (min-width: 960px)': {
                                    maxWidth: '800px',
                                  },
                                  mt: 0.5,
                                  boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                                  border: '1px solid',
                                  borderColor: 'divider',
                                },
                              },
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label={t('Medicine name', 'اسم الدواء')}
                                fullWidth
                                size="small"
                                placeholder={t('Type or select medicine', 'اكتب أو اختر الدواء')}
                              />
                            )}
                            sx={{ width: '100%', minWidth: 0 }}
                          />
                          <EgyptianDrugHelperStrip
                            med={m}
                            isArabic={isArabic}
                            onSelectDrug={(drug) => handleApplyEgyptianDrug(idx, drug)}
                            onPickDose={(dose, drug) => {
                              setMedicationsList((prev) =>
                                prev.map((item, j) =>
                                  j === idx
                                    ? { ...item, dose, frequency: item.frequency || drug.defaultFrequency || '' }
                                    : item
                                )
                              );
                            }}
                            onOpenAlternatives={(drugName, matched) =>
                              setAltDialog({ open: true, index: idx, drugName, matched })
                            }
                          />
                        </Box>
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField
                          label={t('Dose', 'الجرعة')}
                          fullWidth
                          size="small"
                          value={m.dose}
                          onChange={(e) => updateMedication(idx, 'dose', e.target.value)}
                        />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField
                          label={t('Frequency', 'التكرار')}
                          fullWidth
                          size="small"
                          value={m.frequency}
                          onChange={(e) => updateMedication(idx, 'frequency', e.target.value)}
                        />
                      </Grid>
                      <Grid item xs={6} md={2}>
                        <TextField
                          label={t('Duration', 'المدة')}
                          fullWidth
                          size="small"
                          value={m.duration}
                          onChange={(e) => updateMedication(idx, 'duration', e.target.value)}
                        />
                      </Grid>
                      <Grid item xs={6} md={1.5}>
                        <IconButton
                          color="error"
                          onClick={() => removeMedication(idx)}
                          size="small"
                        >
                          <DeleteOutlineIcon />
                        </IconButton>
                      </Grid>

                      {/* 1-Click Quick Dose / Frequency / Duration Chips */}
                      <Grid item xs={12}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '4px' }}>
                          {(isArabic
                            ? [
                                { k: 'frequency', v: 'مرة يومياً (1×1)' },
                                { k: 'frequency', v: 'مرتين يومياً (1×2)' },
                                { k: 'frequency', v: '3 مرات يومياً (1×3)' },
                                { k: 'frequency', v: 'عند اللزوم' },
                                { k: 'dose', v: 'قرص بعد الأكل' },
                                { k: 'dose', v: 'قرص قبل الأكل' },
                                { k: 'duration', v: '5 أيام' },
                                { k: 'duration', v: '7 أيام' },
                                { k: 'duration', v: '14 يوم' },
                                { k: 'duration', v: 'شهر' },
                              ]
                            : [
                                { k: 'frequency', v: 'Once daily (OD)' },
                                { k: 'frequency', v: 'Twice daily (BID)' },
                                { k: 'frequency', v: '3x daily (TID)' },
                                { k: 'frequency', v: 'PRN' },
                                { k: 'dose', v: '1 tab after meals' },
                                { k: 'dose', v: '1 tab before meals' },
                                { k: 'duration', v: '5 days' },
                                { k: 'duration', v: '7 days' },
                                { k: 'duration', v: '14 days' },
                                { k: 'duration', v: '1 month' },
                              ]
                          ).map((chip) => {
                            const active = m[chip.k] === chip.v;
                            return (
                              <button
                                key={`${chip.k}-${chip.v}`}
                                type="button"
                                onClick={() => updateMedication(idx, chip.k, chip.v)}
                                style={{
                                  padding: '3px 10px',
                                  borderRadius: '999px',
                                  border: `1px solid ${active ? '#2563eb' : '#e2e8f0'}`,
                                  background: active ? '#eff6ff' : '#f8fafc',
                                  color: active ? '#1d4ed8' : '#475569',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  fontFamily: 'inherit',
                                }}
                              >
                                {chip.v}
                              </button>
                            );
                          })}
                        </div>
                      </Grid>
                    </Grid>
                  </Paper>
                ))}

                {/* Proactive AI Drug Safety Check */}
                <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
                  <Button
                    variant="outlined"
                    color="warning"
                    onClick={handleCheckDrugSafety}
                    disabled={checkingSafety}
                    startIcon={checkingSafety ? <CircularProgress size={16} color="inherit" /> : <SecurityRoundedIcon />}
                    sx={{ borderRadius: '11px', fontWeight: 800, textTransform: 'none' }}
                  >
                    {checkingSafety
                      ? t('Checking interactions & allergies...', 'جارٍ فحص التداخلات والأمان...')
                      : t('AI Drug Safety & Interaction Check', 'فحص أمان الأدوية والتعارضات (AI Safety Check)')}
                  </Button>
                </Stack>

                {safetyReport && (
                  <Alert
                    severity={safetyReport.is_safe === false ? 'error' : 'success'}
                    icon={safetyReport.is_safe === false ? <SecurityRoundedIcon /> : <CheckCircleOutlineRoundedIcon />}
                    sx={{ borderRadius: 2.5 }}
                  >
                    <Typography variant="subtitle2" fontWeight={900}>
                      {safetyReport.is_safe === false
                        ? t('Drug Safety Warning', 'تحذير أمان وتعارضات دوائية')
                        : t('Prescription Looks Safe', 'الأدوية آمنة للاستخدام')}
                    </Typography>
                    {safetyReport.summary && (
                      <Typography variant="body2" fontWeight={700} sx={{ mt: 0.5 }}>
                        {safetyReport.summary}
                      </Typography>
                    )}
                    {Array.isArray(safetyReport.warnings) &&
                      safetyReport.warnings.map((w, i) => (
                        <Typography key={i} variant="body2" sx={{ mt: 0.25 }}>• {w}</Typography>
                      ))}
                    {Array.isArray(safetyReport.alternatives) && safetyReport.alternatives.length > 0 && (
                      <Box sx={{ mt: 1 }}>
                        <Typography variant="caption" fontWeight={900} sx={{ display: 'block' }}>
                          {t('Safer Egyptian Alternatives', 'البدائل المصرية الآمنة')}:
                        </Typography>
                        {safetyReport.alternatives.map((alt, i) => (
                          <Typography key={i} variant="caption" sx={{ display: 'block', fontWeight: 700 }}>
                            ✓ {alt}
                          </Typography>
                        ))}
                      </Box>
                    )}
                  </Alert>
                )}
              </Stack>
            </Paper>

            {/* 5. Medical Tests with 1-Click Common Lab Chips */}
            <Paper
              id="rx-sec-tests"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #0ea5e9',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 6px 16px -4px rgba(14, 165, 233, 0.36)',
                    }}
                  >
                    <ScienceIcon sx={{ color: 'white', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                      {t('5. Requested Tests & Labs', '٥. الفحوصات والتحاليل المطلوبة')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                      {t('Tap common labs below or type any custom investigation', 'أضف التحاليل الشائعة بضغطة واحدة أو ابحث عن أي فحص')}
                    </Typography>
                  </Box>
                </Stack>
                <Button
                  size="small"
                  startIcon={<AddCircleOutlineIcon />}
                  onClick={addTest}
                  variant="outlined"
                  sx={{ borderRadius: '11px' }}
                >
                  {t('Add Test', 'إضافة فحص')}
                </Button>
              </Stack>

              {/* 1-Click Common Lab Chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', marginBottom: '16px' }}>
                {['CBC', 'HbA1c', 'Fasting Blood Sugar', 'Lipid Profile', 'Liver Function (ALT/AST)', 'Kidney Function (Creatinine/Urea)', 'TSH', 'Vitamin D', 'Urine Analysis'].map((lab) => {
                  const selected = testsList.some((x) => String(x.name || '').toLowerCase() === lab.toLowerCase());
                  return (
                    <button
                      key={lab}
                      type="button"
                      onClick={() => quickAddLabTest(lab)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        border: `1px solid ${selected ? '#0284c7' : '#bae6fd'}`,
                        background: selected ? '#0284c7' : '#f0f9ff',
                        color: selected ? '#ffffff' : '#0369a1',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                      }}
                    >
                      {selected ? '✓ ' : '+ '}
                      {lab}
                    </button>
                  );
                })}
              </div>

              <Stack spacing={2}>
                {testsList.map((testItem, idx) => (
                  <Paper
                    key={idx}
                    elevation={0}
                    sx={{
                      p: 2.5,
                      borderRadius: 3,
                      borderStyle: 'dashed',
                      borderWidth: 2,
                      borderColor: (t2) => alpha(t2.palette.info.main, 0.3),
                      background: 'linear-gradient(135deg, rgba(0, 188, 212, 0.02) 0%, rgba(38, 198, 218, 0.01) 100%)',
                      transition: 'all 0.3s ease',
                      '&:hover': {
                        borderColor: (t2) => alpha(t2.palette.info.main, 0.5),
                        background: 'linear-gradient(135deg, rgba(0, 188, 212, 0.04) 0%, rgba(38, 198, 218, 0.02) 100%)',
                        transform: 'translateY(-2px)',
                        boxShadow: '0 4px 12px rgba(0, 188, 212, 0.1)',
                      },
                    }}
                  >
                    <Grid container spacing={1.5} alignItems="center">
                      <Grid item xs={12} sx={{ width: '100%' }}>
                        <Box sx={{ width: '100%' }}>
                          <Autocomplete
                            freeSolo
                            autoHighlight
                            options={filterTests(testItem.name || '')}
                            loading={testsLoading}
                            value={testItem.name || null}
                            onChange={(event, newValue) => {
                              // Handle selection from list or clearing
                              if (newValue) {
                                const selectedName = typeof newValue === 'string' ? newValue : String(newValue || '');
                                updateTest(idx, 'name', selectedName);
                              } else {
                                // Clear the field
                                updateTest(idx, 'name', '');
                              }
                            }}
                            onInputChange={(event, newInputValue, reason) => {
                              // Handle typing/free text input
                              // Update only when user types (not when selecting from list or clearing)
                              if (reason === 'input') {
                                updateTest(idx, 'name', newInputValue || '');
                              }
                            }}
                            getOptionLabel={(opt) => {
                              if (typeof opt === 'string') return opt;
                              return String(opt || '');
                            }}
                            renderOption={(props, option) => {
                              // Render test options with clear display
                              const testName = typeof option === 'string' ? option : String(option || '');
                              return (
                                <Box component="li" {...props} sx={{ py: 1.5, px: 1.5, whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                  <Typography 
                                    variant="body2" 
                                    fontWeight={700} 
                                    sx={{ 
                                      color: 'primary.main',
                                      width: '100%',
                                      wordBreak: 'break-word',
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    {testName}
                                  </Typography>
                                </Box>
                              );
                            }}
                            isOptionEqualToValue={(option, value) => {
                              // Compare options properly
                              if (typeof option === 'string' && typeof value === 'string') {
                                return option === value;
                              }
                              return String(option || '') === String(value || '');
                            }}
                            ListboxProps={{
                              sx: {
                                maxHeight: '400px',
                                width: '100%',
                                '& .MuiAutocomplete-option': {
                                  minHeight: 'auto',
                                  padding: '12px 16px',
                                  whiteSpace: 'normal',
                                  wordBreak: 'break-word',
                                },
                              },
                            }}
                            slotProps={{
                              popper: {
                                placement: 'bottom-start',
                                disablePortal: true,
                                modifiers: [
                                  {
                                    name: 'offset',
                                    options: {
                                      offset: [0, 4],
                                    },
                                  },
                                  {
                                    name: 'preventOverflow',
                                    enabled: true,
                                    options: {
                                      altAxis: false,
                                      altBoundary: false,
                                      tether: false,
                                      rootBoundary: 'clippingParents',
                                      padding: 8,
                                    },
                                  },
                                  {
                                    name: 'flip',
                                    enabled: false,
                                  },
                                ],
                              },
                              paper: {
                                sx: {
                                  minWidth: '100%',
                                  width: 'max-content',
                                  maxWidth: '600px',
                                  '@media (min-width: 960px)': {
                                    maxWidth: '800px',
                                  },
                                  mt: 0.5,
                                  boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
                                  border: '1px solid',
                                  borderColor: 'divider',
                                },
                              },
                            }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                label={t('Test / Investigation', 'الفحص / التحليل')}
                                placeholder={t('Type or select test', 'اكتب أو اختر الفحص')}
                                fullWidth
                                size="small"
                              />
                            )}
                            sx={{ width: '100%', minWidth: 0 }}
                          />
                        </Box>
                      </Grid>
                      <Grid item xs={12} md={6}>
                        <TextField
                          label={t('Notes / Instructions', 'ملاحظات / تعليمات')}
                          fullWidth
                          size="small"
                          value={testItem.notes}
                          onChange={(e) => updateTest(idx, 'notes', e.target.value)}
                          placeholder={t('Fasting 8 hours, etc.', 'صيام ٨ ساعات مثلاً')}
                        />
                      </Grid>
                      <Grid item xs={12} md="auto">
                        <IconButton
                          color="error"
                          onClick={() => removeTest(idx)}
                          size="small"
                        >
                          <DeleteOutlineIcon />
                        </IconButton>
                      </Grid>
                    </Grid>
                  </Paper>
                ))}
              </Stack>
            </Paper>

            {/* 6. Report Meta & Attachment Section */}
            <Paper
              id="rx-sec-meta"
              elevation={0}
              className="glass-panel"
              sx={{
                p: { xs: 2.5, sm: 3 },
                mb: 2.5,
                borderTop: '4px solid #6366f1',
                scrollMarginTop: '148px',
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2.5 }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '13px',
                    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 6px 16px -4px rgba(99, 102, 241, 0.36)',
                  }}
                >
                  <NoteAltIcon sx={{ color: 'white', fontSize: 22 }} />
                </Box>
                <Box>
                  <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                    {t('6. Report Title, Date & Scan Attachment', '٦. عنوان التقرير والتاريخ والمرفق')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                    {t('Titles auto-generate or can be typed manually anytime', 'يتم توليد العنوان تلقائياً أو يمكنك كتابته يدوياً في أي وقت')}
                  </Typography>
                </Box>
              </Stack>

              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label={t('Title (Arabic)', 'العنوان (عربي)')}
                    fullWidth
                    size="small"
                    value={form.titleAr}
                    onChange={handleFormChange('titleAr')}
                    helperText={
                      titleGenerating
                        ? t('Auto-generating...', 'جارٍ التوليد تلقائياً...')
                        : titleAutoGenerated.ar && form.titleAr?.trim()
                        ? t('Auto-generated (editable)', 'مولّد تلقائياً - قابل للتعديل')
                        : ''
                    }
                    InputProps={{
                      endAdornment: titleAutoGenerated.ar && form.titleAr?.trim() && (
                        <InputAdornment position="end">
                          <AutoAwesomeIcon fontSize="small" sx={{ color: '#6366f1' }} />
                        </InputAdornment>
                      ),
                    }}
                    inputProps={{ maxLength: 80 }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    label={t('Title (English)', 'العنوان (إنجليزي)')}
                    fullWidth
                    size="small"
                    value={form.titleEn}
                    onChange={handleFormChange('titleEn')}
                    InputProps={{
                      endAdornment: titleAutoGenerated.en && form.titleEn?.trim() && (
                        <InputAdornment position="end">
                          <AutoAwesomeIcon fontSize="small" sx={{ color: '#6366f1' }} />
                        </InputAdornment>
                      ),
                    }}
                    inputProps={{ maxLength: 80 }}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    type="datetime-local"
                    label={t('Visit Date & Time', 'تاريخ ووقت الزيارة')}
                    value={form.dateStr}
                    onChange={handleFormChange('dateStr')}
                    fullWidth
                    size="small"
                    InputLabelProps={{ shrink: true }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <EventIcon fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>

                {/* Attachment Upload Row */}
                <Grid item xs={12}>
                  <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" sx={{ pt: 1 }}>
                    <Button variant="outlined" startIcon={<AddPhotoAlternateIcon />} component="label" sx={{ borderRadius: '12px' }}>
                      {t('Attach Scan / Image', 'إرفاق صورة أشعة أو تقرير')}
                      <input type="file" hidden accept="image/*" onChange={handleFilePick} />
                    </Button>
                    {fileName && (
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ maxWidth: 260 }}>
                        {fileName}
                      </Typography>
                    )}
                    {previewURL && (
                      <Button color="error" size="small" onClick={clearFile}>
                        {t('Remove', 'إزالة')}
                      </Button>
                    )}
                    {attaching && <CircularProgress size={20} />}
                  </Stack>
                  {!!previewURL && (
                    <Box sx={{ mt: 1.5, maxWidth: 420, borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                      <Box sx={{ aspectRatio: '16 / 9', backgroundImage: `url(${previewURL})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
                    </Box>
                  )}
                </Grid>
              </Grid>
            </Paper>

            {/* 7. Review before saving */}
            <Paper
              id="rx-sec-review"
              elevation={0}
              className="glass-panel"
              sx={{ p: { xs: 2.5, sm: 3 }, mb: 2.5, borderTop: '4px solid #0d9488', scrollMarginTop: '148px' }}
            >
              <Stack spacing={2}>
                <Stack direction="row" alignItems="center" spacing={1.5}>
                  <Box
                    sx={{
                      width: 44, height: 44, borderRadius: '13px',
                      background: 'linear-gradient(135deg, #0d9488 0%, #0f766e 100%)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      boxShadow: '0 6px 16px -4px rgba(13, 148, 136, 0.36)',
                    }}
                  >
                    <CheckCircleOutlineRoundedIcon sx={{ color: '#ffffff', fontSize: 22 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" fontWeight={900} sx={{ color: '#0f172a', lineHeight: 1.2 }}>
                      {t('7. Review & save', '٧. المراجعة والحفظ')}
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                      {t('One last look, then save from the bar below.', 'نظرة أخيرة، وبعدها احفظ من الشريط تحت.')}
                    </Typography>
                  </Box>
                </Stack>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
                  {[
                    [t('Patient', 'المريض'), selectedPatient?.name || t('Not selected', 'غير محدد')],
                    ...(isDentist ? [[t('Tooth (FDI)', 'السن (FDI)'), form.tooth || '—']] : []),
                    [t('Diagnosis', 'التشخيص'), form.diagnosis || '—'],
                    [t('Medications', 'الأدوية'), String(filledMedsCount)],
                    [t('Tests', 'الفحوصات'), String(filledTestsCount)],
                    [t('Attachment', 'المرفق'), previewURL ? t('Attached', 'مرفق') : '—'],
                  ].map(([label, value]) => (
                    <Box key={label} sx={{ p: 1.5, borderRadius: 3, bgcolor: 'action.hover', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" fontWeight={700}>{label}</Typography>
                      <Typography fontWeight={800} noWrap title={String(value)}>{value}</Typography>
                    </Box>
                  ))}
                </Box>

                {form.findings && (
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>{t('Findings', 'الفحص')}</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{form.findings}</Typography>
                  </Box>
                )}
                {form.procedures && (
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>{t('Procedure', 'الإجراء')}</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{form.procedures}</Typography>
                  </Box>
                )}
                {filledMedsCount > 0 && (
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>{t('Medications list', 'قائمة الأدوية')}</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
                      {medicationsList.filter((m) => m.name?.trim())
                        .map((m) => [m.name, m.dose, m.frequency, m.duration].filter(Boolean).join(' • '))
                        .join('\n')}
                    </Typography>
                  </Box>
                )}
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button variant="outlined" startIcon={<PrintIcon />} onClick={handlePrint}>{t('Print', 'طباعة')}</Button>
                  <Button variant="outlined" color="success" startIcon={<WhatsAppIcon />} onClick={handleWhatsAppShare}>{t('WhatsApp', 'واتساب')}</Button>
                </Stack>
              </Stack>
            </Paper>

            {/* Sticky Bottom Clinical Action Bar */}
            <div
              style={{
                position: 'sticky',
                bottom: '14px',
                zIndex: 50,
                padding: '14px 20px',
                borderRadius: '18px',
                background: 'rgba(15, 23, 42, 0.94)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                color: '#ffffff',
                boxShadow: '0 18px 40px -10px rgba(15, 23, 42, 0.42)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.84rem', fontWeight: 800 }}>
                <span style={{ color: '#93c5fd' }}>
                  {selectedPatient?.name || t('No patient selected', 'لم يتم اختيار مريض')}
                </span>
                <span style={{ opacity: 0.4 }}>•</span>
                <span>{filledMedsCount} {t('Meds', 'أدوية')}</span>
                <span style={{ opacity: 0.4 }}>•</span>
                <span>{filledTestsCount} {t('Tests', 'فحوصات')}</span>
              </div>

              <Stack direction="row" spacing={1.25} flexWrap="wrap" alignItems="center">
                <Typography component="span" sx={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 700, mx: 0.5 }}>
                  {`${step + 1}/${WIZARD_STEPS.length}`}
                </Typography>
                {step > 0 && (
                  <Button
                    variant="outlined"
                    onClick={() => goStep(step - 1)}
                    sx={{ borderRadius: '12px', color: '#e2e8f0', borderColor: 'rgba(255,255,255,0.28)' }}
                  >
                    {t('Back', 'السابق')}
                  </Button>
                )}
                <Button
                  variant="outlined"
                  onClick={() => router.push(`/patient-reports${isArabic ? '?lang=ar' : ''}`)}
                  sx={{ borderRadius: '12px', color: '#e2e8f0', borderColor: 'rgba(255,255,255,0.28)' }}
                >
                  {t('Cancel', 'إلغاء')}
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<PrintIcon />}
                  onClick={handlePrint}
                  sx={{ borderRadius: '12px', color: '#ffffff', borderColor: 'rgba(255,255,255,0.38)' }}
                >
                  {t('Print', 'طباعة')}
                </Button>
                {step < WIZARD_STEPS.length - 1 ? (
                  <Button
                    variant="contained"
                    onClick={() => goStep(step + 1)}
                    sx={{
                      minWidth: 170,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                      boxShadow: '0 8px 20px rgba(37, 99, 235, 0.5)',
                    }}
                  >
                    {`${t('Next', 'التالي')}: ${WIZARD_STEPS[step + 1].label}`}
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    onClick={handleSave}
                    disabled={submitting}
                    sx={{
                      minWidth: 150,
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
                      boxShadow: '0 8px 20px rgba(37, 99, 235, 0.5)',
                    }}
                  >
                    {submitting ? <CircularProgress size={20} color="inherit" /> : t('Save Report', 'حفظ التقرير')}
                  </Button>
                )}
              </Stack>
            </div>
          </Container>
        </Box>

        {/* Clinical Calculators Dialog */}
        <ClinicalCalculatorsDialog
          open={calcOpen}
          onClose={() => setCalcOpen(false)}
          patient={{
            ...(selectedPatient || {}),
            age: patientInfo?.age || selectedPatient?.age,
            gender: patientInfo?.sex || selectedPatient?.gender,
            conditions: patientInfo?.conditions || selectedPatient?.conditions,
            isDiabetic: patientInfo?.isDiabetic || selectedPatient?.isDiabetic,
          }}
          vitals={form}
          specialty={doctorSpecialty.ar || doctorSpecialty.en || ''}
          latestCreatinine={latestCreatinine}
          isArabic={isArabic}
          onInsertToReport={handleInsertCalcScore}
        />

        {/* Egyptian Drug Alternatives Dialog */}
        <EgyptianDrugAlternativesDialog
          open={altDialog.open}
          onClose={() => setAltDialog({ open: false, index: -1, drugName: '', matched: null })}
          drugName={altDialog.drugName}
          matchedDrug={altDialog.matched}
          isArabic={isArabic}
          patientContext={[
            (patientInfo?.age || selectedPatient?.age) ? `Age ${patientInfo?.age || selectedPatient?.age}` : '',
            (patientInfo?.sex || selectedPatient?.gender) ? `Gender ${patientInfo?.sex || selectedPatient?.gender}` : '',
            (patientInfo?.conditions || selectedPatient?.conditions) ? `Conditions: ${patientInfo?.conditions || selectedPatient?.conditions}` : '',
            (patientInfo?.allergies || selectedPatient?.allergies) ? `Allergies: ${patientInfo?.allergies || selectedPatient?.allergies}` : '',
          ].filter(Boolean).join(', ')}
          currentMeds={[
            selectedPatient?.medications,
            ...medicationsList.filter((_, i) => i !== altDialog.index).map((m) => m.name).filter(Boolean),
          ].filter(Boolean).join(', ')}
          onReplace={({ name, dose, frequency }) => {
            if (altDialog.index < 0) return;
            setMedicationsList((prev) =>
              prev.map((item, j) =>
                j === altDialog.index
                  ? { ...item, name, dose: dose || item.dose, frequency: frequency || item.frequency }
                  : item
              )
            );
          }}
        />

        {/* Snackbar */}
        <Snackbar
          open={snack.open}
          autoHideDuration={4000}
          onClose={() => setSnack((s) => ({ ...s, open: false }))}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert severity={snack.severity}>{snack.msg}</Alert>
        </Snackbar>
      </AppLayout>
    </Protected>
  );
}

