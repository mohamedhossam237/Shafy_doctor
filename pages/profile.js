// /pages/doctor/profile.jsx
'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import {
  Box, Container, Stack, Typography, IconButton, Grid, Paper, Button, Avatar,
  Chip, Tooltip, Link as MLink, Skeleton, CircularProgress, Snackbar, Alert, TextField,
  Dialog, DialogTitle, DialogContent, Divider, Switch, LinearProgress
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import AddAPhotoIcon from '@mui/icons-material/AddAPhoto';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import SchoolIcon from '@mui/icons-material/School';
import ApartmentIcon from '@mui/icons-material/Apartment';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import WorkIcon from '@mui/icons-material/Work';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import PhoneIcon from '@mui/icons-material/Phone';
import PublicIcon from '@mui/icons-material/Public';
import MedicalServicesIcon from '@mui/icons-material/MedicalServices';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import GroupsIcon from '@mui/icons-material/Groups';
import PlaceIcon from '@mui/icons-material/Place';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import ToggleOffIcon from '@mui/icons-material/ToggleOff';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ShareIcon from '@mui/icons-material/Share';
import ArticleIcon from '@mui/icons-material/Article';
import ReviewsIcon from '@mui/icons-material/Reviews';
import StarIcon from '@mui/icons-material/Star';
import LockIcon from '@mui/icons-material/Lock';
import CloseIcon from '@mui/icons-material/Close';

import AppLayout from '@/components/AppLayout';
import { useAuth } from '@/providers/AuthProvider';
import { db, ensureStorage } from '@/lib/firebase';
import {
  doc,
  getDoc,
  arrayUnion,
  collection,
  query,
  where,
  getCountFromServer,
} from 'firebase/firestore';
import { updateDoc } from '@/lib/offlineFirestore';
import { getAuth, signOut } from 'firebase/auth';

/* dialogs — each is opened on demand, so load them on demand too */
const EditOverviewDialog = dynamic(() => import('@/components/Profile/EditOverviewDialog'), { ssr: false });
const EditServicesDialog = dynamic(() => import('@/components/Profile/EditServicesDialog'), { ssr: false });
const EditSubspecialtiesDialog = dynamic(() => import('@/components/Profile/EditSubspecialtiesDialog'), { ssr: false });
const EditClinicDialog = dynamic(() => import('@/components/Profile/EditClinicDialog'), { ssr: false });
const EditHoursDialog = dynamic(() => import('@/components/Profile/EditHoursDialog'), { ssr: false });
const EditEducationDialog = dynamic(() => import('@/components/Profile/EditEducationDialog'), { ssr: false });
const EditCertsDialog = dynamic(() => import('@/components/Profile/EditCertsDialog'), { ssr: false });
const EditMembershipsDialog = dynamic(() => import('@/components/Profile/EditMembershipsDialog'), { ssr: false });
const EditAwardsDialog = dynamic(() => import('@/components/Profile/EditAwardsDialog'), { ssr: false });
const EditSocialLinksDialog = dynamic(() => import('@/components/Profile/EditSocialLinksDialog'), { ssr: false });

/* building blocks (kept) */
import SectionCard from '@/components/Profile/SectionCard';
import InfoTile from '@/components/Profile/InfoTile';
import ChipGroup from '@/components/Profile/ChipGroup';
import EmptyPrompt from '@/components/Profile/EmptyPrompt';
import SocialLinks from '@/components/Profile/SocialLinks';
import Gallery from '@/components/Profile/Gallery';
import EditPaymentDialog from '@/components/Profile/EditPaymentDialog';
import useNormalizedClinics from '@/components/Profile/useNormalizedClinics';
import ProfileHero from '@/components/Profile/ProfileHero';
import ProfileTabs from '@/components/Profile/ProfileTabs';
import CompletionCard from '@/components/Profile/CompletionCard';
import ShareDialog from '@/components/Profile/ShareDialog';
import PublicProfileView from '@/components/Profile/PublicProfileView';
import PostsSection from '@/components/Profile/PostsSection';

export default function DoctorProfilePage() {
  const router = useRouter();
  const { user } = useAuth();

  const [mounted, setMounted] = React.useState(false);
  const [isArabic, setIsArabic] = React.useState(true);
  const [doctor, setDoctor] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [err, setErr] = React.useState('');
  const [snack, setSnack] = React.useState({ open: false, msg: '', severity: 'success' });
  const [tab, setTab] = React.useState('about');
  const [shareOpen, setShareOpen] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [shareUrl, setShareUrl] = React.useState('');
  const [privacySaving, setPrivacySaving] = React.useState(false);
  const [visitsCount, setVisitsCount] = React.useState(0);

  const clinicsList = useNormalizedClinics(doctor);

  const [dlg, setDlg] = React.useState({
    overview: false, services: false, subspecialties: false, clinic: false, clinics: false,
    hours: false, education: false, certs: false, memberships: false, awards: false, links: false,
    payment: false,
  });

  const fileInputRef = React.useRef(null);
  const dropRef = React.useRef(null);

  const t = React.useCallback((en, ar) => (isArabic ? ar : en), [isArabic]);
  const withLang = React.useCallback(
    (path) => (isArabic ? `${path}${path.includes('?') ? '&' : '?'}lang=ar` : path),
    [isArabic]
  );

  React.useEffect(() => {
    setMounted(true);
    const q = router?.query || {};
    if (q.lang) setIsArabic(String(q.lang).toLowerCase().startsWith('ar'));
    else if (q.ar) setIsArabic(q.ar === '1' || String(q.ar).toLowerCase() === 'true');
    else setIsArabic(true);
    if (['about', 'services', 'booking', 'gallery', 'reviews', 'posts'].includes(String(q.tab))) setTab(String(q.tab));
  }, [router.query]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !user?.uid) return;
    setShareUrl(`${window.location.origin}/doctor/public/${user.uid}`);
  }, [user?.uid]);

  // Real visit count for the social stat strip. Aggregation avoids downloading
  // the appointment history; if the backend does not support it we simply omit
  // the stat instead of guessing.
  React.useEffect(() => {
    if (typeof window === 'undefined' || !user?.uid) return undefined;
    let active = true;
    (async () => {
      try {
        const col = collection(db, 'appointments');
        const snaps = await Promise.all(['doctorUID', 'doctorId', 'doctorID'].map((field) => (
          getCountFromServer(query(col, where(field, '==', user.uid))).catch(() => null)
        )));
        const total = snaps.reduce((sum, snap) => sum + (snap?.data()?.count || 0), 0);
        if (active && total > 0) setVisitsCount(total);
      } catch {
        /* aggregation is optional */
      }
    })();
    return () => { active = false; };
  }, [user?.uid]);

  React.useEffect(() => {
    if (!mounted) return;
    try {
      const cached = localStorage.getItem('cachedDoctorData');
      if (cached) {
        setDoctor(JSON.parse(cached));
        setLoading(false);
      }
    } catch { }
  }, [mounted]);

  const fetchDoctor = React.useCallback(async () => {
    try {
      if (!user?.uid) return;
      setLoading(true);
      setErr('');
      const snap = await getDoc(doc(db, 'doctors', user.uid));
      if (snap.exists()) {
        const fresh = snap.data();
        setDoctor(fresh);
        try { localStorage.setItem('cachedDoctorData', JSON.stringify(fresh)); } catch { }
      } else {
        setDoctor(null);
      }
    } catch (e) {
      console.error(e);
      setErr(e?.message || 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  React.useEffect(() => { if (user?.uid) fetchDoctor(); }, [user?.uid, fetchDoctor]);

  // Clinic Management State
  const [newClinic, setNewClinic] = React.useState({ name_ar: '', address_ar: '', phone: '' });
  const [editingClinicId, setEditingClinicId] = React.useState(null);
  const [editClinic, setEditClinic] = React.useState({ name_ar: '', address_ar: '', phone: '' });
  const [hoursClinicId, setHoursClinicId] = React.useState(null);
  const [openHours, setOpenHours] = React.useState(false);

  const makeClinicId = () => `clinic_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const addClinic = async () => {
    if (!newClinic.name_ar) return setSnack({ open: true, severity: 'error', msg: t('Clinic name required', 'اسم العيادة مطلوب') });
    try {
      setLoading(true);
      const clinicObj = {
        id: makeClinicId(),
        name_ar: newClinic.name_ar,
        address_ar: newClinic.address_ar,
        phone: newClinic.phone,
        active: true,
        working_hours: null,
      };
      const updatedClinics = [...(doctor?.clinics || []), clinicObj];
      await updateDoc(doc(db, 'doctors', user.uid), { clinics: updatedClinics });
      await fetchDoctor();
      setNewClinic({ name_ar: '', address_ar: '', phone: '' });
      setSnack({ open: true, severity: 'success', msg: t('Clinic added', 'تم إضافة العيادة') });
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Failed to add clinic', 'فشل إضافة العيادة') });
    } finally {
      setLoading(false);
    }
  };

  const deleteClinic = async (clinic) => {
    if (!confirm(t('Delete this clinic?', 'هل أنت متأكد من حذف العيادة؟'))) return;
    try {
      setLoading(true);
      const updatedClinics = (doctor?.clinics || []).filter((c) => c.id !== clinic.id);
      await updateDoc(doc(db, 'doctors', user.uid), { clinics: updatedClinics });
      await fetchDoctor();
      setSnack({ open: true, severity: 'success', msg: t('Clinic deleted', 'تم حذف العيادة') });
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Failed to delete', 'فشل الحذف') });
    } finally {
      setLoading(false);
    }
  };

  const toggleClinicActive = async (clinic) => {
    try {
      const updatedClinics = (doctor?.clinics || []).map((c) =>
        c.id === clinic.id ? { ...c, active: !c.active } : c
      );
      await updateDoc(doc(db, 'doctors', user.uid), { clinics: updatedClinics });
      await fetchDoctor(); // Refresh to show update
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Update failed', 'فشل التحديث') });
    }
  };

  const startEditClinic = (clinic) => {
    setEditClinic({
      name_ar: clinic.name_ar || '',
      address_ar: clinic.address_ar || '',
      phone: clinic.phone || '',
    });
    setEditingClinicId(clinic.id);
  };

  const cancelEditClinic = () => {
    setEditingClinicId(null);
    setEditClinic({ name_ar: '', address_ar: '', phone: '' });
  };

  const saveEditClinic = async (clinic) => {
    try {
      setLoading(true);
      const updatedClinics = (doctor?.clinics || []).map((c) =>
        c.id === clinic.id ? { ...c, ...editClinic } : c
      );
      await updateDoc(doc(db, 'doctors', user.uid), { clinics: updatedClinics });
      await fetchDoctor();
      setEditingClinicId(null);
      setSnack({ open: true, severity: 'success', msg: t('Clinic updated', 'تم تحديث العيادة') });
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Update failed', 'فشل التحديث') });
    } finally {
      setLoading(false);
    }
  };

  const openHoursForClinic = (clinic) => {
    setHoursClinicId(clinic.id);
    setOpenHours(true);
  };

  const handleHoursSaved = async (obj) => {
    try {
      setLoading(true);
      const updatedClinics = (doctor?.clinics || []).map((c) =>
        c.id === hoursClinicId ? { ...c, working_hours: obj || {} } : c
      );
      await updateDoc(doc(db, 'doctors', user.uid), { clinics: updatedClinics });
      await fetchDoctor();
      setOpenHours(false);
      setHoursClinicId(null);
      setSnack({ open: true, severity: 'success', msg: t('Hours updated', 'تم تحديث الساعات') });
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Update failed', 'فشل التحديث') });
    } finally {
      setLoading(false);
    }
  };

  const extras = React.useMemo(
    () => (Array.isArray(doctor?.profileImages) ? doctor.profileImages.filter(Boolean) : []),
    [doctor]
  );
  const avatarUrl = React.useMemo(() => (doctor?.profileImage || extras[0] || ''), [doctor, extras]);
  const allImages = React.useMemo(() => {
    const set = new Set(extras);
    if (doctor?.profileImage) set.add(doctor.profileImage);
    return Array.from(set);
  }, [doctor, extras]);

  const resolvedHours = React.useMemo(() => (
    doctor?.clinic?.workingHours ||
    doctor?.clinic?.working_hours ||
    doctor?.workingHours ||
    doctor?.working_hours ||
    doctor?.hours || null
  ), [doctor]);

  const uploadFiles = async (files) => {
    try {
      if (!files || !files.length || !user?.uid) return;
      const uploaded = [];
      const storage = await ensureStorage();
      // Storage helpers are imported on demand: the SDK never ships with the
      // profile page's initial JS.
      const { ref: storageRef, uploadBytes, getDownloadURL } = await import('firebase/storage');
      for (const file of files) {
        const path = `doctors/${user.uid}/profile/${Date.now()}_${file.name}`;
        const ref = storageRef(storage, path);
        await uploadBytes(ref, file);
        const url = await getDownloadURL(ref);
        uploaded.push(url);
      }
      if (uploaded.length) {
        await updateDoc(doc(db, 'doctors', user.uid), { profileImages: arrayUnion(...uploaded) });
        await fetchDoctor();
        setSnack({ open: true, severity: 'success', msg: t('Image uploaded', 'تم رفع الصورة') });
      }
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Upload failed', 'فشل الرفع') });
    }
  };

  const onSelectedFile = async (e) => {
    await uploadFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Drag & drop
  React.useEffect(() => {
    const el = dropRef.current;
    if (!el) return;
    const prevent = (e) => { e.preventDefault(); e.stopPropagation(); };
    const enter = (e) => { prevent(e); el.dataset.hover = '1'; };
    const leave = (e) => { prevent(e); el.dataset.hover = ''; };
    const drop = (e) => {
      prevent(e);
      el.dataset.hover = '';
      const files = e.dataTransfer?.files;
      uploadFiles(files);
    };
    el.addEventListener('dragenter', enter);
    el.addEventListener('dragover', enter);
    el.addEventListener('dragleave', leave);
    el.addEventListener('drop', drop);
    return () => {
      el.removeEventListener('dragenter', enter);
      el.removeEventListener('dragover', enter);
      el.removeEventListener('dragleave', leave);
      el.removeEventListener('drop', drop);
    };
  }, [dropRef.current, user?.uid]); // eslint-disable-line

  const setAvatar = async (url) => {
    try {
      if (!user?.uid || !url) return;
      await updateDoc(doc(db, 'doctors', user.uid), { profileImage: url });
      await fetchDoctor();
      setSnack({ open: true, severity: 'success', msg: t('Avatar updated', 'تم تعيين الصورة الشخصية') });
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Failed to set avatar', 'فشل تعيين الصورة') });
    }
  };

  const doLogout = async () => {
    try {
      await signOut(getAuth());
      router.replace(withLang('/login'));
    } catch (e) {
      console.error(e);
      setSnack({ open: true, severity: 'error', msg: t('Logout failed', 'فشل تسجيل الخروج') });
    }
  };

  const openDlg = (k) => setDlg((d) => ({ ...d, [k]: true }));
  const closeDlg = (k) => setDlg((d) => ({ ...d, [k]: false }));

  const dir = isArabic ? 'rtl' : 'ltr';

  const selectTab = (value) => {
    setTab(value);
    if (router.isReady) {
      const next = { ...router.query, tab: value };
      Object.keys(next).forEach((key) => { if (next[key] === '' || next[key] == null) delete next[key]; });
      router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true, scroll: false });
    }
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---- public persona data ---- */
  const reviews = React.useMemo(() => (Array.isArray(doctor?.reviews) ? doctor.reviews.filter(Boolean) : []), [doctor]);
  const posts = React.useMemo(() => (Array.isArray(doctor?.posts) ? doctor.posts.filter(Boolean) : []), [doctor]);
  const services = React.useMemo(() => {
    const extras = Array.isArray(doctor?.extraServices)
      ? doctor.extraServices.filter((item) => item && item.active !== false)
      : [];
    if (extras.length) return extras;
    return (Array.isArray(doctor?.services) ? doctor.services.filter(Boolean) : [])
      .map((name, index) => ({ id: `service_${index}`, name_ar: name, name_en: name, price: 0 }));
  }, [doctor]);

  const ratingValue = React.useMemo(() => {
    const stored = Number(doctor?.rating || 0);
    if (stored > 0) return stored;
    if (!reviews.length) return 0;
    const sum = reviews.reduce((total, review) => total + (Number(review.rating) || 0), 0);
    return Math.round((sum / reviews.length) * 10) / 10;
  }, [doctor, reviews]);

  const available = doctor?.isAvailable !== false && doctor?.acceptingBookings !== false;
  const identity = React.useMemo(() => [
    isArabic ? doctor?.specialty_ar : doctor?.specialty_en,
    doctor?.experienceYears ? t(`${doctor.experienceYears} yrs experience`, `خبرة ${doctor.experienceYears} سنة`) : '',
    doctor?.city || doctor?.clinic?.address_ar || clinicsList[0]?.address_ar || '',
  ].filter(Boolean).join(' · '), [doctor, clinicsList, isArabic, t]);

  const stats = React.useMemo(() => {
    const out = [];
    const patients = Number(doctor?.patientsCount || doctor?.totalPatients || 0);
    if (patients > 0) out.push({ key: 'patients', label: t('Patients', 'مرضى'), value: patients.toLocaleString(isArabic ? 'ar-EG' : 'en-US') });
    const visits = Number(doctor?.visitsCount || doctor?.totalVisits || visitsCount || 0);
    if (visits > 0) out.push({ key: 'visits', label: t('Visits', 'زيارة'), value: visits.toLocaleString(isArabic ? 'ar-EG' : 'en-US') });
    if (doctor?.experienceYears) out.push({ key: 'years', label: t('Years', 'سنة خبرة'), value: String(doctor.experienceYears) });
    if (ratingValue > 0) out.push({ key: 'rating', label: t(`Rating${reviews.length ? ` (${reviews.length})` : ''}`, `تقييم${reviews.length ? ` (${reviews.length})` : ''}`), value: `★ ${ratingValue}` });
    return out;
  }, [doctor, ratingValue, reviews.length, visitsCount, isArabic, t]);

  const highlights = React.useMemo(() => [
    { id: 'services', label: t('Services', 'الخدمات'), icon: <MedicalServicesIcon />, count: services.length },
    { id: 'booking', label: t('Clinics', 'العيادات'), icon: <PlaceIcon />, count: clinicsList.length },
    {
      id: 'about',
      label: t('Credentials', 'الشهادات'),
      icon: <WorkspacePremiumIcon />,
      count: (doctor?.certifications?.length || 0) + (doctor?.education?.length || 0),
    },
    { id: 'gallery', label: t('Gallery', 'المعرض'), icon: <PhotoLibraryIcon />, count: allImages.length },
    { id: 'reviews', label: t('Reviews', 'الآراء'), icon: <ReviewsIcon />, count: reviews.length },
    { id: 'posts', label: t('Posts', 'المنشورات'), icon: <ArticleIcon />, count: posts.length },
  ], [allImages.length, clinicsList.length, doctor, reviews.length, posts.length, services.length, t]);

  const tabItems = React.useMemo(() => [
    { id: 'about', label: t('About', 'نبذة'), icon: <PersonIcon fontSize="small" /> },
    { id: 'services', label: t('Services & prices', 'الخدمات والأسعار'), icon: <MedicalServicesIcon fontSize="small" />, count: services.length },
    { id: 'booking', label: t('Appointments', 'المواعيد'), icon: <CalendarMonthIcon fontSize="small" />, count: clinicsList.length },
    { id: 'gallery', label: t('Gallery', 'المعرض'), icon: <PhotoLibraryIcon fontSize="small" />, count: allImages.length },
    { id: 'reviews', label: t('Reviews', 'التقييمات'), icon: <ReviewsIcon fontSize="small" />, count: reviews.length },
    { id: 'posts', label: t('Posts', 'المنشورات'), icon: <ArticleIcon fontSize="small" />, count: posts.length },
  ], [allImages.length, clinicsList.length, posts.length, reviews.length, services.length, t]);

  const completionItems = React.useMemo(() => ([
    { id: 'bio', weight: 10, ok: !!(doctor?.bio_ar || doctor?.bio_en), label: t('Add a short bio', 'أضف نبذة قصيرة'), onAction: () => openDlg('overview') },
    { id: 'subspecialties', weight: 5, ok: !!doctor?.subspecialties?.length, label: t('Add subspecialties', 'أضف تخصصات فرعية'), onAction: () => openDlg('subspecialties') },
    { id: 'services', weight: 10, ok: services.length > 0, label: t('List your services', 'اذكر خدماتك'), onAction: () => selectTab('services') },
    { id: 'prices', weight: 5, ok: Number(doctor?.checkupPrice) > 0, label: t('Set your checkup price', 'حدّد سعر الكشف'), onAction: () => selectTab('services') },
    { id: 'clinic', weight: 10, ok: clinicsList.length > 0, label: t('Add a clinic', 'أضف عيادة'), onAction: () => selectTab('booking') },
    { id: 'hours', weight: 10, ok: clinicsList.some((clinic) => clinic.working_hours), label: t('Set working hours', 'حدّد ساعات العمل'), onAction: () => selectTab('booking') },
    { id: 'education', weight: 5, ok: !!doctor?.education?.length, label: t('Add education', 'أضف التعليم'), onAction: () => openDlg('education') },
    { id: 'certs', weight: 5, ok: !!doctor?.certifications?.length, label: t('Add certifications', 'أضف الشهادات'), onAction: () => openDlg('certs') },
    { id: 'gallery', weight: 10, ok: allImages.length >= 3, label: t('Add 3 clinic photos', 'أضف ٣ صور للعيادة'), onAction: () => selectTab('gallery') },
    { id: 'socials', weight: 5, ok: !!(doctor?.socials && Object.values(doctor.socials).some(Boolean)), label: t('Link a social profile', 'اربط حسابًا اجتماعيًا'), onAction: () => openDlg('links') },
    { id: 'payment', weight: 5, ok: !!doctor?.payment, label: t('Add payment details', 'أضف بيانات الدفع'), onAction: () => openDlg('payment') },
    { id: 'awards', weight: 5, ok: !!doctor?.awards?.length, label: t('Add an award', 'أضف جائزة'), onAction: () => openDlg('awards') },
    { id: 'posts', weight: 5, ok: posts.length > 0, label: t('Publish your first post', 'انشر أول منشور'), onAction: () => selectTab('posts') },
    { id: 'reviews', weight: 5, ok: reviews.length > 0, label: t('Collect patient reviews', 'اجمع آراء المرضى'), onAction: () => selectTab('reviews') },
    { id: 'experience', weight: 5, ok: Number(doctor?.experienceYears) > 0, label: t('Add years of experience', 'أضف سنوات الخبرة'), onAction: () => openDlg('overview') },
  ]), [doctor, clinicsList, services.length, allImages.length, posts.length, reviews.length, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const completion = completionItems.reduce((total, item) => total + (item.ok ? item.weight : 0), 0);
  const missingItems = completionItems.filter((item) => !item.ok);

  const badges = React.useMemo(() => ([
    { id: 'years', ok: Number(doctor?.experienceYears) >= 5, label: t('5+ years of practice', '٥+ سنوات خبرة') },
    { id: 'reviews', ok: reviews.length >= 50 && ratingValue >= 4.5, label: t('50 five-star reviews', '٥٠ تقييم ٥ نجوم') },
    { id: 'visits', ok: Number(doctor?.visitsCount || doctor?.totalVisits || visitsCount || 0) >= 100, label: t('100 visits', '١٠٠ زيارة') },
    { id: 'profile', ok: completion >= 100, label: t('Complete profile', 'ملف مكتمل') },
  ].filter((badge) => badge.ok)), [doctor, reviews.length, ratingValue, completion, visitsCount, t]);

  const privacy = React.useMemo(() => ({
    services: true, clinics: true, hours: true, reviews: true, gallery: true, payment: false,
    ...(doctor?.profilePrivacy || {}),
  }), [doctor]);

  const togglePrivacy = async (key, value) => {
    if (!user?.uid || privacySaving) return;
    const next = { ...privacy, [key]: value };
    setPrivacySaving(true);
    try {
      await updateDoc(doc(db, 'doctors', user.uid), { profilePrivacy: next });
      setDoctor((prev) => ({ ...(prev || {}), profilePrivacy: next }));
    } catch (error) {
      console.error(error);
      setSnack({ open: true, severity: 'error', msg: t('Could not update privacy', 'تعذر تحديث الخصوصية') });
    } finally {
      setPrivacySaving(false);
    }
  };

  const savePosts = async (nextPosts) => {
    if (!user?.uid) return;
    try {
      await updateDoc(doc(db, 'doctors', user.uid), { posts: nextPosts });
      setDoctor((prev) => ({ ...(prev || {}), posts: nextPosts }));
    } catch (error) {
      console.error(error);
      setSnack({ open: true, severity: 'error', msg: t('Could not save the post', 'تعذر حفظ المنشور') });
    }
  };

  const reviewBuckets = React.useMemo(() => ([5, 4, 3, 2, 1].map((star) => ({
    star,
    count: reviews.filter((review) => Math.round(Number(review.rating) || 0) === star).length,
  }))), [reviews]);


  const copy = async (txt) => {
    try {
      await navigator.clipboard.writeText(String(txt || ''));
      setSnack({ open: true, severity: 'success', msg: t('Copied to clipboard', 'تم النسخ') });
    } catch {
      setSnack({ open: true, severity: 'error', msg: t('Copy failed', 'فشل النسخ') });
    }
  };

  /* Small field tile used in Payment section (clean card with icon) */
  const FieldTile = ({ icon, title, value, actions, muted }) => (
    <Paper
      elevation={0}
      sx={{
        p: 2,
        borderRadius: 3,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        bgcolor: 'rgba(255,255,255,0.6)',
        border: '1px solid rgba(255,255,255,0.5)',
        transition: 'all 0.2s ease',
        '&:hover': {
          bgcolor: 'rgba(255,255,255,0.9)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
        }
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: 2.5,
          display: 'grid', placeItems: 'center',
          bgcolor: 'primary.50',
          color: 'primary.main',
          flexShrink: 0,
        }}
      >
        <Box>{icon}</Box>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600} sx={{ display: 'block', mb: 0.5 }}>
          {title}
        </Typography>
        <Typography
          variant="body1"
          sx={{ fontWeight: 800, ...(muted ? { color: 'text.disabled' } : { color: 'text.primary' }) }}
          noWrap
        >
          {value || '—'}
        </Typography>
      </Box>
      {actions}
    </Paper>
  );

  return (
    <AppLayout>
      <Box dir={dir} sx={{ textAlign: isArabic ? 'right' : 'left' }}>
        <Container maxWidth="md" sx={{ pt: 2 }}>
          {/* Social header */}
          {loading ? (
            <Skeleton variant="rounded" height={240} sx={{ borderRadius: 5 }} />
          ) : doctor ? (
            <ProfileHero
              doctor={doctor}
              isArabic={isArabic}
              t={t}
              avatarUrl={avatarUrl}
              stats={stats}
              highlights={highlights}
              identity={identity}
              available={available}
              completion={completion}
              onEdit={() => openDlg('overview')}
              onPreview={() => setPreviewOpen(true)}
              onShare={() => setShareOpen(true)}
              onRefresh={fetchDoctor}
              onHighlight={selectTab}
            />
          ) : null}

          {!loading && doctor && (
            <>
              <Box sx={{ mt: 1.5 }}>
                <CompletionCard percent={completion} missing={missingItems} t={t} />
              </Box>
              <Box sx={{ mt: 1.5 }}>
                <ProfileTabs tabs={tabItems} value={tab} onChange={selectTab} isArabic={isArabic} />
              </Box>
            </>
          )}

          {/* Upload bar — management tools live on the About tab */}
          {tab === 'about' && (
          <Paper
            elevation={0}
            sx={{
              p: 2,
              borderRadius: 4,
              mt: 3,
              border: "1px solid rgba(255, 255, 255, 0.6)",
              background: "linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.7) 100%)",
              backdropFilter: "blur(20px)",
              boxShadow: "0 8px 32px rgba(0,0,0,0.05)",
            }}
          >
            <Stack direction={isArabic ? 'row-reverse' : 'row'} alignItems="center" justifyContent="space-between" spacing={2}>
              <Typography variant="subtitle1" color="text.primary" fontWeight={800}>
                {t('Manage Profile', 'إدارة الملف الشخصي')}
              </Typography>
              <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1.5}>
                <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={onSelectedFile} multiple />
                <Button
                  startIcon={<AddAPhotoIcon />}
                  variant="outlined"
                  onClick={() => fileInputRef.current?.click()}
                  sx={{
                    borderRadius: 3,
                    borderColor: 'primary.main',
                    color: 'primary.main',
                    '&:hover': { bgcolor: 'primary.50' }
                  }}
                >
                  {t('Upload Photos', 'رفع صور')}
                </Button>
                <Button
                  startIcon={<LogoutIcon />}
                  variant="contained"
                  color="error"
                  onClick={doLogout}
                  sx={{
                    borderRadius: 3,
                    boxShadow: '0 4px 12px rgba(211, 47, 47, 0.2)',
                    '&:hover': { boxShadow: '0 6px 16px rgba(211, 47, 47, 0.3)' }
                  }}
                >
                  {t('Logout', 'تسجيل الخروج')}
                </Button>
              </Stack>
            </Stack>

            <Box
              ref={dropRef}
              sx={{
                mt: 2,
                p: 3,
                borderRadius: 3,
                border: (t) => `2px dashed ${t.palette.divider}`,
                textAlign: 'center',
                transition: 'all 0.2s ease',
                bgcolor: 'rgba(255,255,255,0.5)',
                '&[data-hover="1"]': {
                  borderColor: 'primary.main',
                  bgcolor: 'rgba(25, 118, 210, 0.08)',
                  transform: 'scale(1.01)'
                },
              }}
            >
              <Stack alignItems="center" spacing={1}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    bgcolor: 'primary.50',
                    color: 'primary.main',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 1
                  }}
                >
                  <UploadFileIcon fontSize="large" />
                </Box>
                <Typography variant="body2" color="text.secondary" fontWeight={500}>
                  {t('Drag & drop images here, or click “Upload Photos”.', 'اسحب وأفلت الصور هنا أو اضغط "رفع صور".')}
                </Typography>
              </Stack>
            </Box>
          </Paper>
          )}

          {/* Content */}
          {loading ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress /></Box>
          ) : !doctor ? (
            <Paper
              elevation={0}
              sx={{
                p: 4,
                mt: 3,
                borderRadius: 4,
                bgcolor: 'rgba(255,255,255,0.6)',
                border: '1px solid rgba(255,255,255,0.5)',
                textAlign: 'center'
              }}
            >
              <Typography color="text.secondary" fontWeight={500}>{t('No data found', 'لا توجد بيانات')}</Typography>
            </Paper>
          ) : (
            <>
              {/* Overview */}
              {tab === 'about' && (
              <Box sx={{ mt: 2 }}>
                <SectionCard
                  id="overview"
                  icon={<PersonIcon />}
                  title={t('Overview', 'نظرة عامة')}
                  rtl={isArabic}
                  action={
                    <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('overview')} sx={{ borderRadius: 2 }}>
                      {t('Edit', 'تعديل')}
                    </Button>
                  }
                >
                  <Grid container spacing={1.25}>
                    <Grid item xs={12} md={6}>
                      <InfoTile icon={<PersonIcon />} title={t('Bio', 'نبذة')} value={doctor[isArabic ? 'bio_ar' : 'bio_en']} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <InfoTile icon={<SchoolIcon />} title={t('Qualifications', 'المؤهل العلمي')} value={doctor[isArabic ? 'qualifications_ar' : 'qualifications_en']} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <InfoTile icon={<ApartmentIcon />} title={t('University', 'الجامعة')} value={doctor[isArabic ? 'university_ar' : 'university_en']} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <InfoTile icon={<CalendarMonthIcon />} title={t('Graduation Year', 'سنة التخرج')} value={doctor?.graduationYear} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <InfoTile icon={<WorkIcon />} title={t('Experience', 'سنوات الخبرة')} value={doctor?.experienceYears != null ? `${doctor.experienceYears} ${t('years', 'سنوات')}` : ''} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <InfoTile icon={<MonetizationOnIcon />} title={t('Checkup Price', 'سعر الكشف')} value={doctor?.checkupPrice != null ? `${doctor.checkupPrice} ${t('EGP', 'جنيه')}` : ''} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <InfoTile icon={<MonetizationOnIcon />} title={t('Follow-up Price', 'سعر المتابعة')} value={doctor?.followUpPrice != null ? `${doctor.followUpPrice} ${t('EGP', 'جنيه')}` : ''} rtl={isArabic} />
                    </Grid>
                    <Grid item xs={6} md={3}>
                      <InfoTile icon={<PhoneIcon />} title={t('Phone', 'رقم الهاتف')} value={doctor?.phone} rtl={isArabic} />
                    </Grid>
                  </Grid>
                </SectionCard>
              </Box>
              )}

              {/* Payment */}
              {tab === 'about' && (
              <Box sx={{ mt: 1.25 }}>
                <SectionCard
                  id="payment"
                  icon={<MonetizationOnIcon />}
                  title={t('Payment for Bookings', 'بيانات الدفع للحجوزات')}
                  rtl={isArabic}
                  action={
                    <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('payment')} sx={{ borderRadius: 2 }}>
                      {t('Edit', 'تعديل')}
                    </Button>
                  }
                >
                  {doctor?.payment ? (
                    <Stack spacing={1.25}>
                      {/* small meta chips */}
                      <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1} useFlexGap flexWrap="wrap">
                        <Chip label={`${t('Type', 'النوع')}: ${doctor.payment.type === 'wallet' ? t('Wallet', 'محفظة') : 'InstaPay'}`} />
                        {doctor.payment.walletProvider && (
                          <Chip label={`${t('Provider', 'المزوّد')}: ${{
                            vodafone: t('Vodafone Cash', 'فودافون كاش'),
                            etisalat: t('Etisalat Cash', 'اتصالات كاش'),
                            orange: t('Orange Money', 'أورنج موني'),
                            we: t('WE Pay', 'وي باي')
                          }[doctor.payment.walletProvider] || doctor.payment.walletProvider
                            }`} />
                        )}
                        {doctor.payment.bankName && <Chip label={`${t('Bank', 'البنك')}: ${doctor.payment.bankName}`} />}
                      </Stack>

                      {/* tiles row */}
                      <Grid container spacing={1.25} sx={{ mt: 0.25 }}>
                        <Grid item xs={12} md={6}>
                          <FieldTile
                            icon={<PublicIcon />}
                            title={t('InstaPay ID', 'معرّف إنستا باي')}
                            value={doctor.payment.instapayId}
                            muted={!doctor.payment.instapayId}
                            actions={
                              doctor.payment.instapayId ? (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<ContentCopyIcon />}
                                  onClick={() => copy(doctor.payment.instapayId)}
                                  sx={{ borderRadius: 2 }}
                                >
                                  {t('Copy', 'نسخ')}
                                </Button>
                              ) : null
                            }
                          />
                        </Grid>
                        <Grid item xs={12} md={6}>
                          <FieldTile
                            icon={<PhoneIcon />}
                            title={t('InstaPay Mobile', 'موبايل إنستا باي')}
                            value={doctor.payment.instapayMobile}
                            muted={!doctor.payment.instapayMobile}
                            actions={
                              doctor.payment.instapayMobile ? (
                                <Stack direction="row" spacing={1}>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    component={MLink}
                                    href={`tel:${doctor.payment.instapayMobile}`}
                                    startIcon={<PhoneIcon />}
                                    sx={{ borderRadius: 2 }}
                                  >
                                    {t('Call', 'اتصال')}
                                  </Button>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<ContentCopyIcon />}
                                    onClick={() => copy(doctor.payment.instapayMobile)}
                                    sx={{ borderRadius: 2 }}
                                  >
                                    {t('Copy', 'نسخ')}
                                  </Button>
                                </Stack>
                              ) : null
                            }
                          />
                        </Grid>

                        {doctor.payment.type === 'wallet' && (
                          <Grid item xs={12} md={6}>
                            <FieldTile
                              icon={<PhoneIcon />}
                              title={t('Wallet Number', 'رقم المحفظة')}
                              value={doctor.payment.walletNumber}
                              muted={!doctor.payment.walletNumber}
                              actions={
                                doctor.payment.walletNumber ? (
                                  <Stack direction="row" spacing={1}>
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      component={MLink}
                                      href={`tel:${doctor.payment.walletNumber}`}
                                      startIcon={<PhoneIcon />}
                                      sx={{ borderRadius: 2 }}
                                    >
                                      {t('Call', 'اتصال')}
                                    </Button>
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      startIcon={<ContentCopyIcon />}
                                      onClick={() => copy(doctor.payment.walletNumber)}
                                      sx={{ borderRadius: 2 }}
                                    >
                                      {t('Copy', 'نسخ')}
                                    </Button>
                                  </Stack>
                                ) : null
                              }
                            />
                          </Grid>
                        )}

                        {doctor.payment.notes && (
                          <Grid item xs={12}>
                            <FieldTile
                              icon={<MonetizationOnIcon />}
                              title={t('Notes', 'ملاحظات')}
                              value={doctor.payment.notes}
                            />
                          </Grid>
                        )}
                      </Grid>
                    </Stack>
                  ) : (
                    <EmptyPrompt
                      rtl={isArabic}
                      text={t('Add payment details (InstaPay or Wallet) so patients can transfer the fee and upload receipt.',
                        'أضف بيانات الدفع (إنستا باي أو محفظة) ليتمكن المرضى من التحويل ورفع إيصال.')}
                      actionLabel={t('Add payment', 'إضافة الدفع')}
                      onAction={() => openDlg('payment')}
                    />
                  )}
                </SectionCard>
              </Box>
              )}
              {/* Services & Subspecialties */}
              {tab === 'services' && (
              <Grid container spacing={1.25} sx={{ mt: 0.5 }}>
                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="services"
                    icon={<MedicalServicesIcon />}
                    title={t('Services Offered', 'الخدمات المقدمة')}
                    rtl={isArabic}
                    action={
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditIcon />}
                        onClick={() => openDlg('services')}
                        sx={{ borderRadius: 2 }}
                      >
                        {t('Edit', 'تعديل')}
                      </Button>
                    }
                  >
                    {(() => {
                      // Prefer structured extraServices; fallback to legacy "services" (strings)
                      const structured = Array.isArray(doctor?.extraServices) ? doctor.extraServices.filter(Boolean) : [];
                      const legacy = Array.isArray(doctor?.services) ? doctor.services.filter(Boolean) : [];

                      if (structured.length > 0) {
                        return (
                          <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1} useFlexGap flexWrap="wrap">
                            {structured.map((e) => (
                              <Stack key={e.id || e.name_ar} direction="row" spacing={0.75} alignItems="center">
                                <Chip label={e.name_ar || '—'} sx={{ fontWeight: 800 }} />
                                <Chip label={`${Number(e.price || 0)} ${t('EGP', 'ج.م')}`} />
                              </Stack>
                            ))}
                          </Stack>
                        );
                      }

                      if (legacy.length > 0) {
                        // display legacy list without prices
                        return <ChipGroup items={legacy} />;
                      }

                      return (
                        <EmptyPrompt
                          rtl={isArabic}
                          text={t('List procedures or services you offer.', 'أضف الإجراءات أو الخدمات التي تقدمها.')}
                          actionLabel={t('Add services', 'إضافة خدمات')}
                          onAction={() => openDlg('services')}
                        />
                      );
                    })()}
                  </SectionCard>
                </Grid>

                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="subspecialties"
                    icon={<LocalHospitalIcon />}
                    title={t('Subspecialties', 'التخصصات الفرعية')}
                    rtl={isArabic}
                    action={
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditIcon />}
                        onClick={() => openDlg('subspecialties')}
                        sx={{ borderRadius: 2 }}
                      >
                        {t('Edit', 'تعديل')}
                      </Button>
                    }
                  >
                    {Array.isArray(doctor?.subspecialties) && doctor.subspecialties.length > 0 ? (
                      <ChipGroup items={doctor.subspecialties} />
                    ) : (
                      <EmptyPrompt
                        rtl={isArabic}
                        text={t('Show your subspecialties to help patients find you.', 'اعرض تخصصاتك الفرعية لمساعدة المرضى.')}
                        actionLabel={t('Add subspecialties', 'إضافة تخصصات')}
                        onAction={() => openDlg('subspecialties')}
                      />
                    )}
                  </SectionCard>
                </Grid>
              </Grid>
              )}


              {/* Clinics & Hours */}
              {/* Clinics Management */}
              {tab === 'booking' && (
              <Box sx={{ mt: 2 }}>
                <SectionCard
                  id="clinic"
                  icon={<PlaceIcon />}
                  title={t('Clinics', 'العيادات')}
                  rtl={isArabic}
                >
                  {/* Add Clinic Form */}
                  <Paper elevation={0} sx={{ p: 2, mb: 2, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.6)', border: '1px solid rgba(255,255,255,0.5)' }}>
                    <Grid container spacing={1}>
                      <Grid item xs={12} md={4}>
                        <TextField
                          label={t('Clinic Name', 'اسم العيادة')}
                          value={newClinic.name_ar}
                          onChange={(e) => setNewClinic((c) => ({ ...c, name_ar: e.target.value }))}
                          fullWidth size="small"
                        />
                      </Grid>
                      <Grid item xs={12} md={5}>
                        <TextField
                          label={t('Address', 'العنوان')}
                          value={newClinic.address_ar}
                          onChange={(e) => setNewClinic((c) => ({ ...c, address_ar: e.target.value }))}
                          fullWidth size="small"
                        />
                      </Grid>
                      <Grid item xs={7} md={2}>
                        <TextField
                          label={t('Phone', 'هاتف العيادة')}
                          value={newClinic.phone}
                          onChange={(e) => setNewClinic((c) => ({ ...c, phone: e.target.value }))}
                          fullWidth size="small"
                        />
                      </Grid>
                      <Grid item xs={5} md={1} sx={{ display: 'flex', alignItems: 'stretch' }}>
                        <Button
                          onClick={addClinic}
                          variant="contained"
                          sx={{ borderRadius: 2, width: '100%' }}
                          disabled={!user?.uid}
                        >
                          {t('Add', 'إضافة')}
                        </Button>
                      </Grid>
                    </Grid>
                  </Paper>

                  {/* Clinics List */}
                  <Stack spacing={1.25}>
                    {clinicsList.length === 0 ? (
                      <Typography variant="body2" color="text.secondary" align="center">
                        {t('No clinics yet.', 'لا توجد عيادات بعد.')}
                      </Typography>
                    ) : (
                      clinicsList.map((c) => {
                        const editing = editingClinicId === c.id;
                        return (
                          <Paper
                            key={c.id}
                            elevation={0}
                            sx={{
                              p: 2,
                              borderRadius: 3,
                              bgcolor: 'rgba(255,255,255,0.6)',
                              border: '1px solid rgba(255,255,255,0.5)',
                              transition: 'all 0.2s ease',
                              '&:hover': {
                                bgcolor: 'rgba(255,255,255,0.9)',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                              }
                            }}
                          >
                            {editing ? (
                              <Grid container spacing={1} alignItems="center">
                                <Grid item xs={12} md={3}>
                                  <TextField
                                    label={t('Clinic Name', 'اسم العيادة')}
                                    value={editClinic.name_ar}
                                    onChange={(e) => setEditClinic((v) => ({ ...v, name_ar: e.target.value }))}
                                    fullWidth size="small"
                                  />
                                </Grid>
                                <Grid item xs={12} md={6}>
                                  <TextField
                                    label={t('Address', 'العنوان')}
                                    value={editClinic.address_ar}
                                    onChange={(e) => setEditClinic((v) => ({ ...v, address_ar: e.target.value }))}
                                    fullWidth size="small"
                                  />
                                </Grid>
                                <Grid item xs={7} md={2}>
                                  <TextField
                                    label={t('Phone', 'هاتف العيادة')}
                                    value={editClinic.phone}
                                    onChange={(e) => setEditClinic((v) => ({ ...v, phone: e.target.value }))}
                                    fullWidth size="small"
                                  />
                                </Grid>
                                <Grid item xs={5} md={1}>
                                  <Stack direction="row" spacing={1}>
                                    <Button size="small" variant="contained" onClick={() => saveEditClinic(c)}>{t('Save', 'حفظ')}</Button>
                                    <Button size="small" onClick={cancelEditClinic}>{t('Cancel', 'إلغاء')}</Button>
                                  </Stack>
                                </Grid>
                              </Grid>
                            ) : (
                              <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1} alignItems="center" justifyContent="space-between">
                                <Stack spacing={0.5} sx={{ minWidth: 0 }}>
                                  <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                                    <Typography variant="subtitle1" fontWeight={800} color="primary.main" sx={{ maxWidth: { xs: '100%', md: 400 }, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {c.name_ar || '—'}
                                    </Typography>
                                    <Chip
                                      label={c.active ? t('Active', 'مفعل') : t('Inactive', 'موقوف')}
                                      size="small"
                                      color={c.active ? 'success' : 'default'}
                                      sx={{ fontWeight: 700 }}
                                    />
                                  </Stack>
                                  <Typography variant="body2" color="text.secondary">
                                    {c.address_ar || '—'}
                                  </Typography>
                                  <Typography variant="body2" color="text.secondary">
                                    {t('Phone', 'هاتف')}: {c.phone || '—'}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {c.working_hours ? t('Working hours set', 'تم ضبط ساعات العمل') : t('No hours yet', 'لا توجد ساعات بعد')}
                                  </Typography>
                                </Stack>
                                <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={0.5}>
                                  <Tooltip title={t('Edit Hours', 'تعديل ساعات العمل')}>
                                    <IconButton onClick={() => openHoursForClinic(c)}>
                                      <AccessTimeIcon />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title={t('Toggle Status', 'تبديل الحالة')}>
                                    <IconButton onClick={() => toggleClinicActive(c)}>
                                      {c.active ? <ToggleOnIcon color="success" /> : <ToggleOffIcon />}
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title={t('Edit', 'تعديل')}>
                                    <IconButton onClick={() => startEditClinic(c)}>
                                      <EditIcon />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title={t('Delete', 'حذف')}>
                                    <IconButton onClick={() => deleteClinic(c)}>
                                      <DeleteOutlineIcon color="error" />
                                    </IconButton>
                                  </Tooltip>
                                </Stack>
                              </Stack>
                            )}
                          </Paper>
                        );
                      })
                    )}
                  </Stack>
                </SectionCard>
              </Box>
              )}

              {/* Education, Certs, Memberships, Awards */}
              {tab === 'about' && (
              <Grid container spacing={1.25} sx={{ mt: 0.5 }}>
                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="education"
                    icon={<SchoolIcon />}
                    title={t('Education & Training', 'التعليم والتدريب')}
                    rtl={isArabic}
                    action={<Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('education')} sx={{ borderRadius: 2 }}>{t('Edit', 'تعديل')}</Button>}
                  >
                    {Array.isArray(doctor?.education) && doctor.education.length > 0 ? (
                      <Stack spacing={0.75}>
                        {doctor.education.map((e, i) => (
                          <Typography key={i} variant="body2">
                            <strong>{e?.degree}</strong>{e?.school ? ` — ${e.school}` : ''}{e?.year ? ` (${e.year})` : ''}
                          </Typography>
                        ))}
                      </Stack>
                    ) : (
                      <EmptyPrompt rtl={isArabic} text={t('Add your degrees and training.', 'أضف درجاتك وبرامج التدريب.')} actionLabel={t('Add education', 'إضافة التعليم')} onAction={() => openDlg('education')} />
                    )}
                  </SectionCard>
                </Grid>
                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="certs"
                    icon={<WorkspacePremiumIcon />}
                    title={t('Certifications & Licenses', 'الشهادات والتراخيص')}
                    rtl={isArabic}
                    action={<Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('certs')} sx={{ borderRadius: 2 }}>{t('Edit', 'تعديل')}</Button>}
                  >
                    {Array.isArray(doctor?.certifications) && doctor.certifications.length > 0 ? (
                      <Stack spacing={0.75}>
                        {doctor.certifications.map((c, i) => (
                          <Typography key={i} variant="body2">
                            <strong>{c?.title}</strong>{c?.issuer ? ` — ${c.issuer}` : ''}{c?.year ? ` (${c.year})` : ''}
                          </Typography>
                        ))}
                      </Stack>
                    ) : (
                      <EmptyPrompt rtl={isArabic} text={t('Show your certifications and licenses.', 'اعرض شهاداتك وتراخيصك.')} actionLabel={t('Add certifications', 'إضافة الشهادات')} onAction={() => openDlg('certs')} />
                    )}
                  </SectionCard>
                </Grid>
                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="memberships"
                    icon={<GroupsIcon />}
                    title={t('Memberships', 'العضويات')}
                    rtl={isArabic}
                    dense
                    action={<Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('memberships')} sx={{ borderRadius: 2 }}>{t('Edit', 'تعديل')}</Button>}
                  >
                    {Array.isArray(doctor?.memberships) && doctor.memberships.length > 0 ? (
                      <ChipGroup items={doctor.memberships} />
                    ) : (
                      <EmptyPrompt rtl={isArabic} text={t('List your professional memberships.', 'أدرج عضوياتك المهنية.')} actionLabel={t('Add memberships', 'إضافة العضويات')} onAction={() => openDlg('memberships')} />
                    )}
                  </SectionCard>
                </Grid>
                <Grid item xs={12} md={6}>
                  <SectionCard
                    id="awards"
                    icon={<WorkspacePremiumIcon />}
                    title={t('Awards', 'الجوائز')}
                    rtl={isArabic}
                    dense
                    action={<Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('awards')} sx={{ borderRadius: 2 }}>{t('Edit', 'تعديل')}</Button>}
                  >
                    {Array.isArray(doctor?.awards) && doctor.awards.length > 0 ? (
                      <Stack spacing={0.75}>
                        {doctor.awards.map((a, i) => (
                          <Typography key={i} variant="body2">
                            <strong>{a?.title}</strong>{a?.year ? ` (${a.year})` : ''}
                          </Typography>
                        ))}
                      </Stack>
                    ) : (
                      <EmptyPrompt rtl={isArabic} text={t('Share notable awards to build trust.', 'اعرض الجوائز المميزة لتعزيز الثقة.')} actionLabel={t('Add awards', 'إضافة الجوائز')} onAction={() => openDlg('awards')} />
                    )}
                  </SectionCard>
                </Grid>
              </Grid>
              )}

              {/* Online Presence */}
              {tab === 'about' && (
              <Box sx={{ mt: 1.25 }}>
                <SectionCard
                  id="links"
                  icon={<PublicIcon />}
                  title={t('Online Presence', 'التواجد الإلكتروني')}
                  rtl={isArabic}
                  dense
                  action={<Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => openDlg('links')} sx={{ borderRadius: 2 }}>{t('Edit', 'تعديل')}</Button>}
                >
                  {doctor?.socials ? (
                    <SocialLinks links={doctor.socials} rtl={isArabic} />
                  ) : (
                    <EmptyPrompt rtl={isArabic} text={t('Add your website or social profiles.', 'أضف موقعك وروابط وسائل التواصل.')} actionLabel={t('Add links', 'إضافة الروابط')} onAction={() => openDlg('links')} />
                  )}
                </SectionCard>
              </Box>
              )}

              {/* Photos */}
              {tab === 'gallery' && (
              <Box sx={{ mt: 2 }}>
                <SectionCard
                  id="photos"
                  icon={<PhotoLibraryIcon />}
                  title={t('Photos', 'الصور')}
                  rtl={isArabic}
                  bleedTop
                  action={<Button size="small" variant="outlined" startIcon={<AddAPhotoIcon />} onClick={() => fileInputRef.current?.click()} sx={{ borderRadius: 2 }}>{t('Upload', 'رفع')}</Button>}
                >
                  {allImages.length ? (
                    <Gallery images={allImages} rtl={isArabic} avatarUrl={avatarUrl} onSetAvatar={setAvatar} />
                  ) : (
                    <EmptyPrompt
                      rtl={isArabic}
                      text={t('Add photos to showcase your clinic or work.', 'أضف صوراً لعرض عيادتك أو أعمالك.')}
                      actionLabel={t('Upload photo', 'رفع صورة')}
                      onAction={() => fileInputRef.current?.click()}
                    />
                  )}
                </SectionCard>
              </Box>
              )}

              {/* Posts */}
              {tab === 'posts' && (
                <Box sx={{ mt: 2 }}>
                  <PostsSection posts={posts} isArabic={isArabic} t={t} onSave={savePosts} />
                </Box>
              )}

              {/* Reviews */}
              {tab === 'reviews' && (
                <Box sx={{ mt: 2 }}>
                  <SectionCard
                    id="reviews"
                    icon={<ReviewsIcon />}
                    title={t('Patient reviews', 'تقييمات المرضى')}
                    rtl={isArabic}
                    action={<Chip size="small" label={`${reviews.length}`} />}
                  >
                    {reviews.length === 0 ? (
                      <EmptyPrompt
                        rtl={isArabic}
                        text={t('No reviews yet. Share your profile link so patients can rate their visit.',
                          'لا توجد تقييمات بعد. شارك لينك ملفك ليقيّم المرضى زيارتهم.')}
                        actionLabel={t('Share profile link', 'شارك لينك الملف')}
                        onAction={() => setShareOpen(true)}
                      />
                    ) : (
                      <Stack spacing={2}>
                        <Stack direction={isArabic ? 'row-reverse' : 'row'} spacing={2.5} alignItems="center">
                          <Box sx={{ textAlign: 'center', flexShrink: 0 }}>
                            <Typography variant="h3" fontWeight={900} lineHeight={1}>{ratingValue || '—'}</Typography>
                            <Stack direction="row" spacing={0.25} justifyContent="center" sx={{ color: '#ffb300', mt: 0.5 }}>
                              {Array.from({ length: Math.round(ratingValue) }, (_, star) => <StarIcon key={star} sx={{ fontSize: 16 }} />)}
                            </Stack>
                            <Typography variant="caption" color="text.secondary">
                              {t(`${reviews.length} reviews`, `${reviews.length} تقييم`)}
                            </Typography>
                          </Box>
                          <Stack spacing={0.5} sx={{ flex: 1 }}>
                            {reviewBuckets.map((bucket) => (
                              <Stack key={bucket.star} direction="row" spacing={1} alignItems="center">
                                <Typography variant="caption" sx={{ width: 20 }}>{bucket.star}★</Typography>
                                <LinearProgress
                                  variant="determinate"
                                  value={reviews.length ? (bucket.count / reviews.length) * 100 : 0}
                                  sx={{ height: 7, borderRadius: 999, flex: 1 }}
                                  color="warning"
                                />
                                <Typography variant="caption" color="text.secondary" sx={{ width: 22, textAlign: 'end' }}>{bucket.count}</Typography>
                              </Stack>
                            ))}
                          </Stack>
                        </Stack>
                        <Divider />
                        <Stack spacing={1.5}>
                          {reviews.map((review, index) => (
                            <Paper key={review.id || index} variant="outlined" sx={{ p: 1.5, borderRadius: 2.5 }}>
                              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                                <Typography variant="body2" fontWeight={800}>{review.patientName || t('Patient', 'مريض')}</Typography>
                                <Stack direction="row" spacing={0.25} sx={{ color: '#ffb300' }}>
                                  {Array.from({ length: Math.round(Number(review.rating) || 0) }, (_, star) => <StarIcon key={star} sx={{ fontSize: 14 }} />)}
                                </Stack>
                              </Stack>
                              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{review.text}</Typography>
                              {review.reply && (
                                <Paper elevation={0} sx={{ p: 1, mt: 1, borderRadius: 2, bgcolor: 'action.hover' }}>
                                  <Typography variant="caption" fontWeight={800}>{t('Clinic reply', 'رد العيادة')}</Typography>
                                  <Typography variant="body2">{review.reply}</Typography>
                                </Paper>
                              )}
                            </Paper>
                          ))}
                        </Stack>
                        <Button variant="outlined" startIcon={<ShareIcon />} onClick={() => setShareOpen(true)} sx={{ alignSelf: 'flex-start', borderRadius: 2 }}>
                          {t('Ask patients for a review', 'اطلب تقييم من المرضى')}
                        </Button>
                      </Stack>
                    )}
                  </SectionCard>
                </Box>
              )}

              {/* Badges */}
              {tab === 'about' && badges.length > 0 && (
                <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1.25 }}>
                  {badges.map((badge) => (
                    <Chip key={badge.id} icon={<WorkspacePremiumIcon />} label={badge.label} color="warning" variant="outlined" sx={{ fontWeight: 800 }} />
                  ))}
                </Stack>
              )}

              {/* Privacy */}
              {tab === 'about' && (
                <Box sx={{ mt: 1.25 }}>
                  <SectionCard id="privacy" icon={<LockIcon />} title={t('Public profile privacy', 'خصوصية الملف العام')} rtl={isArabic} dense>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                      {t('Choose what patients can see on your public profile.', 'اختر ما يراه المرضى في ملفك العام.')}
                    </Typography>
                    <Stack spacing={0.25}>
                      {[
                        ['services', t('Services & prices', 'الخدمات والأسعار')],
                        ['clinics', t('Clinics', 'العيادات')],
                        ['hours', t('Working hours', 'ساعات العمل')],
                        ['reviews', t('Reviews', 'التقييمات')],
                        ['gallery', t('Gallery', 'المعرض')],
                        ['payment', t('Payment details', 'بيانات الدفع')],
                      ].map(([key, label]) => (
                        <Stack key={key} direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                          <Typography variant="body2">{label}</Typography>
                          <Switch size="small" checked={!!privacy[key]} onChange={(event) => togglePrivacy(key, event.target.checked)} disabled={privacySaving} />
                        </Stack>
                      ))}
                    </Stack>
                  </SectionCard>
                </Box>
              )}
            </>
          )}

          {err && (
            <Paper sx={{ p: 2, mt: 2, borderRadius: 2 }}>
              <Typography color="error">{err}</Typography>
            </Paper>
          )}
        </Container>
      </Box>

      {/* Dialogs */}
      <EditOverviewDialog open={dlg.overview} onClose={() => closeDlg('overview')} isArabic={isArabic} doctor={doctor || {}} onSaved={fetchDoctor} />
      <EditServicesDialog
        open={dlg.services}
        onClose={() => closeDlg('services')}
        isArabic={isArabic}
        services={doctor?.extraServices || doctor?.services || []}
        onSaved={fetchDoctor}
      />
      <EditSubspecialtiesDialog open={dlg.subspecialties} onClose={() => closeDlg('subspecialties')} isArabic={isArabic} subspecialties={doctor?.subspecialties || []} onSaved={fetchDoctor} />
      <EditClinicDialog open={dlg.clinic} onClose={() => closeDlg('clinic')} isArabic={isArabic} onSaved={fetchDoctor} />
      <EditHoursDialog
        open={openHours}
        onClose={() => { setOpenHours(false); setHoursClinicId(null); }}
        isArabic={isArabic}
        doctorUID={user?.uid}
        initialHours={clinicsList.find(c => c.id === hoursClinicId)?.working_hours || null}
        onSaved={handleHoursSaved}
        skipDirectSave={true}
      />
      <EditEducationDialog open={dlg.education} onClose={() => closeDlg('education')} isArabic={isArabic} education={doctor?.education || []} onSaved={fetchDoctor} />
      <EditCertsDialog open={dlg.certs} onClose={() => closeDlg('certs')} isArabic={isArabic} certifications={doctor?.certifications || []} onSaved={fetchDoctor} />
      <EditMembershipsDialog open={dlg.memberships} onClose={() => closeDlg('memberships')} isArabic={isArabic} memberships={doctor?.memberships || []} onSaved={fetchDoctor} />
      <EditAwardsDialog open={dlg.awards} onClose={() => closeDlg('awards')} isArabic={isArabic} awards={doctor?.awards || []} onSaved={fetchDoctor} />
      <EditSocialLinksDialog open={dlg.links} onClose={() => closeDlg('links')} isArabic={isArabic} socials={doctor?.socials || {}} onSaved={fetchDoctor} />
      <EditPaymentDialog open={dlg.payment} onClose={() => closeDlg('payment')} isArabic={isArabic} doctorUID={user?.uid} initial={doctor?.payment || {}} onSaved={fetchDoctor} />

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        url={shareUrl}
        doctorName={doctor?.name_ar || doctor?.name_en || ''}
        isArabic={isArabic}
        t={t}
        onCopied={() => setSnack({ open: true, severity: 'success', msg: t('Link copied', 'تم نسخ اللينك') })}
      />

      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} fullWidth maxWidth="sm" dir={dir}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 900 }}>
          {t('Preview as a patient', 'معاينة كالمريض')}
          <Box sx={{ flex: 1 }} />
          <Button size="small" startIcon={<ShareIcon />} onClick={() => { setPreviewOpen(false); setShareOpen(true); }}>
            {t('Share', 'مشاركة')}
          </Button>
          <IconButton size="small" onClick={() => setPreviewOpen(false)} aria-label={t('Close', 'إغلاق')}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <PublicProfileView doctor={doctor || {}} isArabic={isArabic} t={t} compact />
        </DialogContent>
      </Dialog>

      <Snackbar
        open={snack.open}
        autoHideDuration={3000}
        onClose={() => setSnack((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setSnack((s) => ({ ...s, open: false }))} severity={snack.severity} variant="filled">
          {snack.msg}
        </Alert>
      </Snackbar>
    </AppLayout>
  );
}
