// /components/AppLayout.js
'use client';
import * as React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Box, Badge, useMediaQuery } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';

import SpaceDashboardRoundedIcon from '@mui/icons-material/SpaceDashboardRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import BiotechRoundedIcon from '@mui/icons-material/BiotechRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import AddCircleRoundedIcon from '@mui/icons-material/AddCircleRounded';
import TranslateRoundedIcon from '@mui/icons-material/TranslateRounded';
import ArrowBackIosNewRoundedIcon from '@mui/icons-material/ArrowBackIosNewRounded';
import DentalToothIcon from '@/components/DentalToothIcon';
import WorkspaceSidebar from '@/components/WorkspaceSidebar';
import DoctorRouteGuard from '@/components/DoctorRouteGuard';
import { useUnreadCounts } from '@/hooks/useUnreadCounts';
import { useAuth } from '@/providers/AuthProvider';
import globalCache from '@/lib/cache';
import { peekDoctorProfile, loadDoctorProfile } from '@/lib/doctorProfile';
import theme, { dentalTheme, specialtyThemes } from '@/theme';
import { getSpecialty } from '@/lib/specialties';

function isActivePath(pathname, href) {
  if (!pathname) return false;
  if (href === '/') return pathname === '/';
  if (pathname === href) return true;
  return pathname.startsWith(href + '/');
}

// Labs & Tests is temporarily hidden from the doctor sidebar. Flip this to
// true to bring the entry back without touching the route itself.
const SHOW_LABS_IN_SIDEBAR = false;

const ROUTE_META = [
  {
    match: (p) => p === '/',
    ar: { title: 'لوحة القيادة الإكلينيكية والإدارية', subtitle: 'متابعة حية للمواعيد، المرضى، التقارير، وإيرادات العيادة' },
    en: { title: 'Clinical & Executive Dashboard', subtitle: 'Live overview of appointments, patients, reports & daily revenue' },
  },
  {
    match: (p) => p.startsWith('/appointments/new'),
    ar: { title: 'حجز موعد جديد', subtitle: 'إضافة موعد جديد وتحديد نوع الزيارة والمريض' },
    en: { title: 'New Appointment', subtitle: 'Schedule a new patient visit and consultation type' },
  },
  {
    match: (p) => p.startsWith('/appointments/history'),
    ar: { title: 'سجل المواعيد السابقة', subtitle: 'أرشيف كامل لجميع الحجوزات والزيارات المكتملة' },
    en: { title: 'Appointments History', subtitle: 'Complete archive of previous visits and bookings' },
  },
  {
    match: (p) => p.startsWith('/appointments'),
    ar: { title: 'جدول المواعيد والحجوزات', subtitle: 'إدارة مواعيد اليوم، التأكيدات، وحالات الحضور' },
    en: { title: 'Appointments Schedule', subtitle: 'Manage today’s bookings, confirmations, and visit status' },
  },
  {
    match: (p) => p.startsWith('/dental/procedures'),
    ar: { title: 'الإجراءات والأسعار', subtitle: 'إدارة أسعار الإجراءات ومدتها وعدد جلساتها' },
    en: { title: 'Procedures & Pricing', subtitle: 'Manage procedure prices, durations, and sessions' },
  },
  {
    match: (p) => p.startsWith('/dental/presentation'),
    ar: { title: 'خطة العلاج للمريض', subtitle: 'عرض توضيحي للمريض مع المراحل والأسعار' },
    en: { title: 'Patient Treatment Plan', subtitle: 'Chair-side presentation with phases and pricing' },
  },
  {
    match: (p) => p.startsWith('/dental/cases') || p.startsWith('/dental/chart'),
    ar: { title: 'حالات الأسنان', subtitle: 'متابعة حالات الأسنان وخطط العلاج' },
    en: { title: 'Dental Cases', subtitle: 'Manage dental cases and treatment plans' },
  },
  {
    match: (p) => p.startsWith('/patients'),
    ar: { title: 'سجلات المرضى والملفات الطبية', subtitle: 'استعراض وإدارة بيانات المرضى والتاريخ المرضي' },
    en: { title: 'Patients & Medical Records', subtitle: 'Browse and manage patient profiles and medical history' },
  },
  {
    match: (p) => p.startsWith('/patient-reports'),
    ar: { title: 'التقارير الطبية والوصفات', subtitle: 'إنشاء ومراجعة التقارير السريرية والروشتات' },
    en: { title: 'Medical Reports & Prescriptions', subtitle: 'Create and review clinical reports and prescriptions' },
    dentalAr: { title: 'تقارير الأسنان والوصفات', subtitle: 'إنشاء ومراجعة تقارير الأسنان والروشتات' },
    dentalEn: { title: 'Dental Reports & Prescriptions', subtitle: 'Create and review dental reports and prescriptions' },
  },
  {
    match: (p) => p.startsWith('/ask-shafy'),
    ar: { title: 'المساعد الطبي الذكي شافي AI', subtitle: 'استشارات ذكية وتحليل فوري لبيانات العيادة والمرضى' },
    en: { title: 'Shafy AI Clinical Copilot', subtitle: 'Intelligent medical insights across patients & schedules' },
  },
  {
    match: (p) => p.startsWith('/clinic-reports'),
    ar: { title: 'تقارير وإحصائيات العيادة', subtitle: 'تحليل الأداء والإيرادات ومؤشرات النمو' },
    en: { title: 'Clinic Analytics & Reports', subtitle: 'Performance metrics, revenue trends, and clinic KPIs' },
  },
  {
    match: (p) => p.startsWith('/finance'),
    ar: { title: 'حسابات العيادة', subtitle: 'التحصيل والمصروفات والمستحقات حسب الفترة والعيادة' },
    en: { title: 'Clinic Finance', subtitle: 'Collections, expenses, and balances by period and clinic' },
  },
  {
    match: (p) => p.startsWith('/labs'),
    ar: { title: 'المختبرات والفحوصات', subtitle: 'إدارة المعامل الشريكة وطلبات التحاليل' },
    en: { title: 'Partner Labs & Diagnostics', subtitle: 'Manage linked laboratories and diagnostic orders' },
  },
  {
    match: (p) => p.startsWith('/pharmacies'),
    ar: { title: 'الصيدليات المرتبطة', subtitle: 'إدارة الصيدليات الشريكة والوصفات الدوائية' },
    en: { title: 'Linked Pharmacies', subtitle: 'Manage partner pharmacies and prescriptions' },
  },
  {
    match: (p) => p.startsWith('/marketing'),
    ar: { title: 'التسويق والمحتوى الطبي', subtitle: 'إدارة المقالات والإنفوجرافيك وحضورك الرقمي' },
    en: { title: 'Medical Marketing & Content', subtitle: 'Publish articles, infographics, and grow your clinic' },
  },
  {
    match: (p) => p.startsWith('/messages'),
    ar: { title: 'الرسائل والمحادثات', subtitle: 'التواصل المباشر مع المرضى واستفساراتهم' },
    en: { title: 'Messages & Inbox', subtitle: 'Direct communication with your patients' },
  },
  {
    match: (p) => p.startsWith('/notifications'),
    ar: { title: 'الإشعارات والتنبيهات', subtitle: 'آخر التحديثات والحجوزات والتنبيهات الفورية' },
    en: { title: 'Notifications & Alerts', subtitle: 'Latest bookings, updates, and live alerts' },
  },
  {
    match: (p) => p.startsWith('/profile') || p.startsWith('/doctor'),
    ar: { title: 'الملف المهني والعيادة', subtitle: 'تحديث بيانات الطبيب، التخصص، ومواعيد العمل' },
    en: { title: 'Doctor Profile & Clinic', subtitle: 'Manage credentials, clinic details, and working hours' },
  },
  {
    match: (p) => p.startsWith('/more') || p.startsWith('/settings') || p.startsWith('/support') || p.startsWith('/about') || p.startsWith('/feedback') || p.startsWith('/data'),
    ar: { title: 'المزيد والإعدادات', subtitle: 'الحساب، الشبكة الطبية، الدعم، والخصوصية' },
    en: { title: 'More & Settings', subtitle: 'Account, clinical network, support, and privacy' },
  },
];

export default function AppLayout({
  children,
  title,
  subtitle,
  disableTopBar = false,
  logoSrc = '/logo.png',
  unread,
  showBackOnMobile = false,
}) {
  const router = useRouter();
  const { user, signOut, isDentist, specialtyKey, profile } = useAuth();
  const specialty = getSpecialty(specialtyKey);
  const pathname = (router?.asPath || '/').split('?')[0] || '/';
  const liveUnread = useUnreadCounts();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [sidebarCompact, setSidebarCompact] = React.useState(false);
  const mobileLayout = useMediaQuery('(max-width: 1024px)', { noSsr: true });
  const drawerOpen = mobileLayout && mobileOpen;
  const compact = !mobileLayout && sidebarCompact;

  React.useEffect(() => {
    try { setSidebarCompact(window.localStorage.getItem('shafy-doctor-sidebar') === 'compact'); } catch {}
  }, []);

  React.useEffect(() => {
    if (!mobileLayout) setMobileOpen(false);
  }, [mobileLayout]);

  const toggleSidebar = () => {
    const next = !sidebarCompact;
    setSidebarCompact(next);
    try { window.localStorage.setItem('shafy-doctor-sidebar', next ? 'compact' : 'expanded'); } catch {}
  };
  const [cachedProfile, setDoctorProfile] = React.useState(() => peekDoctorProfile(user?.uid) || globalCache.doctorProfile || null);
  const doctorProfile = cachedProfile?._uid === user?.uid ? cachedProfile : profile;

  const isArabic = React.useMemo(() => {
    const q = router?.query || {};
    if (q.lang) return String(q.lang).toLowerCase().startsWith('ar');
    if (q.ar) return q.ar === '1' || String(q.ar).toLowerCase() === 'true';
    return true;
  }, [router.query]);

  // Auto-close mobile drawer on route change
  React.useEffect(() => {
    const handleRouteChange = () => setMobileOpen(false);
    router.events?.on?.('routeChangeComplete', handleRouteChange);
    return () => {
      router.events?.off?.('routeChangeComplete', handleRouteChange);
    };
  }, [router.events]);

  // Load & cache doctor profile for sidebar pill (shared with AuthProvider,
  // the route guard and the dashboard: one read per session).
  React.useEffect(() => {
    if (!user?.uid) return;
    const cached = peekDoctorProfile(user.uid);
    if (cached) {
      setDoctorProfile(cached);
      return;
    }
    let cancelled = false;
    loadDoctorProfile(user.uid).then((data) => {
      if (!cancelled && data) setDoctorProfile(data);
    });
    return () => { cancelled = true; };
  }, [user?.uid]);

  const withLang = React.useCallback(
    (href) => {
      const langVal = isArabic ? 'ar' : 'en';
      return `${href}${href.includes('?') ? '&' : '?'}lang=${langVal}`;
    },
    [isArabic]
  );

  // Warm the most-used routes while the browser is idle so tab switches are
  // instant even on slow connections.
  React.useEffect(() => {
    if (!user?.uid) return undefined;
    const routes = ['/', '/appointments', isDentist ? '/dental/cases' : '/patients', '/patient-reports'];
    const warm = () => routes.forEach((href) => {
      const prefetch = router.prefetch?.(withLang(href));
      if (prefetch?.catch) prefetch.catch(() => {});
    });
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const id = idle(warm, { timeout: 2500 });
    return () => { try { cancel(id); } catch {} };
  }, [user?.uid, isDentist, router, withLang]);

  const safeNavigate = async (pname, queryObj, opts) => {
    const qs = new URLSearchParams(
      Object.entries(queryObj || {}).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    const target = qs ? `${pname}?${qs}` : pname;
    if (decodeURIComponent(router.asPath) === target) return;
    try {
      await router.push({ pathname: pname, query: queryObj }, undefined, opts);
    } catch (err) {
      const msg = String(err?.message || err || '');
      if (msg.includes('Invariant: attempted to hard navigate to the same URL')) return;
      throw err;
    }
  };

  const toggleLang = () => {
    const nextLang = isArabic ? 'en' : 'ar';
    const q = { ...router.query, lang: nextLang };
    safeNavigate(pathname || '/', q, { shallow: true });
  };

  const doLogout = async () => {
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
    try { await signOut(); } catch {}
    globalCache.clear();
    const q = { lang: isArabic ? 'ar' : 'en' };
    await router.replace({ pathname: '/login', query: q });
  };

  const effectiveUnread = {
    notifications: unread?.notifications ?? liveUnread.notifications ?? 0,
    messages: unread?.messages ?? liveUnread.messages ?? 0,
  };

  // Resolve header title & subtitle
  const matchedMeta = React.useMemo(() => {
    const found = ROUTE_META.find((m) => m.match(pathname));
    if (!found) {
      return isArabic
        ? { title: 'بوابة الطبيب شافي', subtitle: 'إدارة العيادة والمرضى بكفاءة عالية' }
        : { title: 'Shafy Doctor Portal', subtitle: 'Intelligent clinic & patient management' };
    }
    return isArabic ? (isDentist && found.dentalAr || found.ar) : (isDentist && found.dentalEn || found.en);
  }, [pathname, isArabic, isDentist]);

  const resolvedTitle = title || matchedMeta.title;
  const resolvedSubtitle = subtitle ?? matchedMeta.subtitle;
  const brandName = isDentist
    ? (isArabic ? 'شافي لأطباء الأسنان' : 'Shafy Dental')
    : specialty
      ? (isArabic ? specialty.brandAr : specialty.brandEn)
      : (isArabic ? 'شافي للطبيب' : 'Shafy Doctor');
  const patientNav = isDentist
    ? { label: isArabic ? 'الحالات' : 'Cases', href: '/dental/cases', icon: DentalToothIcon }
    : { label: isArabic ? 'سجلات المرضى' : 'Patients Roster', href: '/patients', icon: PeopleAltRoundedIcon };
  const PatientIcon = patientNav.icon;
  const isNavActive = (href) => isActivePath(pathname, href)
    || (isDentist && href === '/dental/cases' && (
      isActivePath(pathname, '/patients') || isActivePath(pathname, '/dental/chart') || isActivePath(pathname, '/dental/presentation')
    ));

  const doctorDisplayName = React.useMemo(() => {
    if (doctorProfile) {
      const raw = isArabic
        ? doctorProfile.name_ar || doctorProfile.name_en || doctorProfile.name
        : doctorProfile.name_en || doctorProfile.name_ar || doctorProfile.name;
      if (raw) {
        const clean = String(raw).trim();
        const hasPrefix = /^(د\.|د |dr\.|dr )/i.test(clean);
        return hasPrefix ? clean : `${isArabic ? 'د.' : 'Dr.'} ${clean}`;
      }
    }
    return isArabic ? 'د. طبيب شافي' : 'Dr. Shafy';
  }, [doctorProfile, isArabic]);

  const clinicSubtitle = React.useMemo(() => {
    if (doctorProfile) {
      return (
        (isArabic
          ? doctorProfile.specialty_ar || doctorProfile.clinicName_ar || doctorProfile.specialty
          : doctorProfile.specialty_en || doctorProfile.clinicName_en || doctorProfile.specialty) ||
        (isDentist
          ? (isArabic ? 'عيادة الأسنان' : 'Dental Clinic')
          : specialty
            ? (isArabic ? specialty.clinicAr : specialty.clinicEn)
            : (isArabic ? 'عيادة شافي الطبية' : 'Shafy Medical Clinic'))
      );
    }
    return isArabic ? 'عيادة شافي الطبية' : 'Shafy Medical Clinic';
  }, [doctorProfile, isArabic, isDentist, specialty]);

  const doctorAvatarUrl =
    doctorProfile?.profileImage ||
    doctorProfile?.photoUrl ||
    doctorProfile?.photoURL ||
    doctorProfile?.imageUrl ||
    doctorProfile?.avatar ||
    null;

  const doctorInitial = React.useMemo(() => {
    const raw = (doctorProfile?.name_ar || doctorProfile?.name_en || doctorProfile?.name || user?.email || 'S')
      .replace(/^(د\.|د |dr\.|dr )/i, '')
      .trim();
    return (raw[0] || (isArabic ? 'د' : 'D')).toUpperCase();
  }, [doctorProfile, user, isArabic]);

  const careMenu = [
    { label: isArabic ? 'الرئيسية' : 'Dashboard', href: '/', icon: SpaceDashboardRoundedIcon },
    { label: isArabic ? 'المواعيد' : 'Appointments', href: '/appointments', icon: CalendarMonthRoundedIcon },
    patientNav,
    { label: isArabic ? (isDentist ? 'تقارير الأسنان' : 'التقارير الطبية') : (isDentist ? 'Dental Reports' : 'Medical Reports'), href: '/patient-reports', icon: DescriptionRoundedIcon },
    ...(isDentist ? [{ label: isArabic ? 'الإجراءات والأسعار' : 'Procedures & Pricing', href: '/dental/procedures', icon: DentalToothIcon }] : []),
    // Labs & Tests is temporarily hidden from the doctor sidebar. Keep the
    // route and its metadata intact so it can be re-enabled with one flag.
    ...(SHOW_LABS_IN_SIDEBAR ? [{ label: isArabic ? 'المختبرات والفحوصات' : 'Labs & Tests', href: '/labs', icon: BiotechRoundedIcon }] : []),
  ];
  const clinicMenu = [
    { label: isArabic ? 'إحصائيات العيادة' : 'Clinic Analytics', href: '/clinic-reports', icon: BarChartRoundedIcon },
    { label: isArabic ? 'التقارير المالية' : 'Financial Reports', href: '/finance/daily', icon: AccountBalanceWalletRoundedIcon },
    { label: isArabic ? 'التسويق والمقالات' : 'Marketing & Blog', href: '/marketing', icon: CampaignRoundedIcon },
    { label: isArabic ? 'المزيد والإعدادات' : 'More & Settings', href: '/more', icon: GridViewRoundedIcon },
  ];

  const LayoutContent = (
    <Box
      dir={isArabic ? 'rtl' : 'ltr'}
      className={`shafy-shell shafy-canvas${compact ? ' shafy-sidebar-compact' : ''}${isDentist ? ' shafy-dental' : ''}${specialty ? ` shafy-spec-${specialty.key}` : ''}`}
      sx={{ textAlign: isArabic ? 'right' : 'left' }}
    >
      <Head>
        <title>{`${resolvedTitle} | ${brandName}`}</title>
      </Head>

      {drawerOpen && <div className="mobile-backdrop show" aria-hidden="true" onClick={() => setMobileOpen(false)} />}
      <WorkspaceSidebar
        isArabic={isArabic}
        brandName={brandName}
        logoSrc={logoSrc}
        doctorName={doctorDisplayName}
        clinicName={clinicSubtitle}
        avatarUrl={doctorAvatarUrl}
        doctorInitial={doctorInitial}
        care={careMenu}
        clinic={clinicMenu}
        withLang={withLang}
        isActive={isNavActive}
        compact={compact}
        mobileOpen={drawerOpen}
        onToggleCompact={toggleSidebar}
        onClose={() => setMobileOpen(false)}
        onLogout={doLogout}
      />

      {/* Main Content Wrapper */}
      <div className="main-content-wrapper">
        {/* Sticky Frosted Header Bar */}
        {!disableTopBar && (
          <header className="app-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileOpen(true)}
                aria-controls="workspace-sidebar"
                aria-expanded={drawerOpen}
                aria-haspopup="dialog"
                aria-label={isArabic ? 'القائمة الرئيسية' : 'Open menu'}
              >
                <MenuRoundedIcon sx={{ fontSize: 22 }} />
              </button>

              {showBackOnMobile && (
                <button
                  type="button"
                  className="mobile-menu-btn"
                  onClick={() => router.back()}
                  aria-label={isArabic ? 'رجوع' : 'Back'}
                >
                  <ArrowBackIosNewRoundedIcon sx={{ fontSize: 17 }} />
                </button>
              )}

              <div style={{ minWidth: 0 }}>
                <h1
                  style={{
                    fontSize: '1.2rem',
                    fontWeight: 900,
                    color: '#0f172a',
                    lineHeight: 1.2,
                    margin: 0,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {resolvedTitle}
                </h1>
                {resolvedSubtitle && (
                  <p
                    className="app-header-subtitle"
                    style={{
                      fontSize: '0.78rem',
                      color: '#64748b',
                      fontWeight: 600,
                      marginTop: '2px',
                      marginBottom: 0,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {resolvedSubtitle}
                  </p>
                )}
              </div>
            </div>

            {/* Header Right Actions Cluster */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', flexShrink: 0 }}>
              {/* Language Switch Pill */}
              <button
                type="button"
                onClick={toggleLang}
                title={isArabic ? 'Switch to English' : 'التبديل للعربية'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '40px',
                  padding: '0 12px',
                  borderRadius: '12px',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#334155',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  transition: 'all 0.2s ease',
                }}
              >
                <TranslateRoundedIcon sx={{ fontSize: 16, color: 'var(--brand-600)' }} />
                <span>{isArabic ? 'EN' : 'AR'}</span>
              </button>

              {/* Messages Icon */}
              <Link
                href={withLang('/messages')}
                className="header-icon-btn"
                aria-label={isArabic ? 'الرسائل' : 'Messages'}
              >
                <Badge color="error" badgeContent={effectiveUnread.messages} max={99}>
                  <MailOutlineRoundedIcon sx={{ fontSize: 20 }} />
                </Badge>
              </Link>

              {/* Notifications Icon */}
              <Link
                href={withLang('/notifications')}
                className="header-icon-btn"
                aria-label={isArabic ? 'الإشعارات' : 'Notifications'}
              >
                <Badge color="error" badgeContent={effectiveUnread.notifications} max={99}>
                  <NotificationsNoneRoundedIcon sx={{ fontSize: 20 }} />
                </Badge>
              </Link>

              {/* Clinic Pill Badge */}
              <Link
                href={withLang('/profile')}
                className="header-clinic-pill"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  height: '40px',
                  padding: '0 12px',
                  borderRadius: '12px',
                  background: 'var(--brand-50)',
                  border: '1px solid var(--brand-200)',
                  fontSize: '0.8rem',
                  color: 'var(--brand-700)',
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                <img
                  src={logoSrc || '/logo.png'}
                  alt="Shafy"
                  style={{ width: '22px', height: '22px', objectFit: 'contain', borderRadius: '6px', background: '#ffffff' }}
                />
                <span style={{ maxWidth: '135px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {doctorDisplayName}
                </span>
              </Link>

              {/* Quick CTA Button */}
              <Link
                href={withLang('/appointments/new')}
                className="btn btn-primary"
                style={{ height: '40px', padding: '0 15px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
              >
                <AddCircleRoundedIcon sx={{ fontSize: 17 }} />
                <span>{isArabic ? 'موعد جديد' : 'New Visit'}</span>
              </Link>
            </div>
          </header>
        )}

        {/* Page Body */}
        <main className="app-main">
          <div style={{ maxWidth: '1440px', margin: '0 auto', width: '100%' }}>
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="mobile-bottom-nav">
          <div className="mobile-bottom-nav-inner">
            <Link
              href={withLang('/')}
              className={`mobile-nav-item ${isActivePath(pathname, '/') ? 'active' : ''}`}
            >
              <SpaceDashboardRoundedIcon sx={{ fontSize: 21 }} />
              <span>{isArabic ? 'الرئيسية' : 'Home'}</span>
            </Link>

            <Link
              href={withLang('/appointments')}
              className={`mobile-nav-item ${isActivePath(pathname, '/appointments') ? 'active' : ''}`}
            >
              <CalendarMonthRoundedIcon sx={{ fontSize: 21 }} />
              <span>{isArabic ? 'المواعيد' : 'Visits'}</span>
            </Link>

            <Link
              href={withLang('/ask-shafy')}
              className={`mobile-nav-item ${isActivePath(pathname, '/ask-shafy') ? 'active' : ''}`}
              style={{
                background: isActivePath(pathname, '/ask-shafy')
                  ? 'linear-gradient(135deg, var(--brand-600), var(--indigo-600))'
                  : 'var(--brand-50)',
                color: isActivePath(pathname, '/ask-shafy') ? '#ffffff' : 'var(--brand-700)',
                border: '1px solid var(--brand-200)',
              }}
            >
              <AutoAwesomeRoundedIcon sx={{ fontSize: 21 }} />
              <span>{isArabic ? 'شافي AI' : 'Shafy AI'}</span>
            </Link>

            <Link
              href={withLang(patientNav.href)}
              aria-current={isNavActive(patientNav.href) ? 'page' : undefined}
              className={`mobile-nav-item ${isNavActive(patientNav.href) ? 'active' : ''}`}
            >
              <PatientIcon sx={{ fontSize: 21 }} />
              <span>{isDentist ? patientNav.label : (isArabic ? 'المرضى' : 'Patients')}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-controls="workspace-sidebar"
              aria-expanded={drawerOpen}
              aria-haspopup="dialog"
              className="mobile-nav-item"
            >
              <MenuRoundedIcon sx={{ fontSize: 21 }} />
              <span>{isArabic ? 'المزيد' : 'More'}</span>
            </button>
          </div>
        </nav>
      </div>
    </Box>
  );

  return (
    <DoctorRouteGuard>
      <ThemeProvider theme={isDentist ? dentalTheme : (specialty ? specialtyThemes[specialty.key] : theme)}>{LayoutContent}</ThemeProvider>
    </DoctorRouteGuard>
  );
}
