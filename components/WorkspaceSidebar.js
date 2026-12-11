import Image from 'next/image';
import Link from 'next/link';
import { Avatar } from '@mui/material';
import FocusTrap from '@mui/material/Unstable_TrapFocus';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';

export default function WorkspaceSidebar({
  isArabic, brandName, logoSrc, doctorName, clinicName, avatarUrl, doctorInitial,
  care, clinic, withLang, isActive, compact, mobileOpen, onToggleCompact, onClose, onLogout,
}) {
  const t = (ar, en) => isArabic ? ar : en;
  const collapseLabel = compact ? t('توسيع القائمة', 'Expand sidebar') : t('طي القائمة', 'Collapse sidebar');
  const signOutLabel = t('تسجيل الخروج', 'Sign out');

  function renderLink({ href, label, icon: Icon, featured }) {
    const active = isActive(href);
    return (
      <Link href={withLang(href)} className={`workspace-nav-link${featured ? ' workspace-nav-ai' : ''}`}
        aria-current={active ? 'page' : undefined} aria-label={label} title={compact ? label : undefined} onClick={onClose}>
        <Icon className="workspace-nav-icon" aria-hidden="true" />
        <span className="workspace-nav-label">{label}</span>
      </Link>
    );
  }

  return (
    <FocusTrap open={mobileOpen}>
      <aside
        id="workspace-sidebar"
        className={`workspace-sidebar${mobileOpen ? ' workspace-sidebar-open' : ''}`}
        aria-label={t('القائمة الرئيسية', 'Main menu')}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen || undefined}
        onKeyDown={(event) => {
          if (mobileOpen && event.key === 'Escape' && !event.defaultPrevented) {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <div className="workspace-sidebar-header">
          <Link href={withLang('/')} className="workspace-sidebar-brand" aria-label={brandName} onClick={onClose}>
            <Image src={logoSrc || '/logo.png'} alt="" width={40} height={40} className="workspace-sidebar-logo" unoptimized />
            <span>{brandName}</span>
          </Link>
          <button type="button" className="workspace-sidebar-toggle" onClick={onToggleCompact}
            aria-controls="workspace-navigation" aria-expanded={!compact} aria-label={collapseLabel} title={collapseLabel}>
            <ChevronLeftRoundedIcon aria-hidden="true" />
          </button>
          <button type="button" className="workspace-sidebar-close" onClick={onClose} aria-label={t('إغلاق القائمة', 'Close menu')}>
            <CloseRoundedIcon aria-hidden="true" />
          </button>
        </div>

        <nav id="workspace-navigation" className="workspace-navigation" aria-label={t('أقسام التطبيق', 'App sections')}>
          <div className="workspace-sidebar-assistant">
            {renderLink({ href: '/ask-shafy', label: t('اسأل شافي', 'Ask Shafy'), icon: AutoAwesomeRoundedIcon, featured: true })}
          </div>
          {[
            { key: 'care', title: t('العمل السريري', 'Patient care'), items: care },
            { key: 'clinic', title: t('إدارة العيادة', 'Clinic management'), items: clinic },
          ].map(({ key, title, items }) => (
            <section className="workspace-nav-section" key={key} aria-label={title}>
              <p className="workspace-nav-heading" aria-hidden="true">{title}</p>
              <ul>{items.map((item) => <li key={item.href}>{renderLink(item)}</li>)}</ul>
            </section>
          ))}
        </nav>

        <div className="workspace-sidebar-account">
          <Link href={withLang('/profile')} className="workspace-sidebar-profile" onClick={onClose}
            aria-current={isActive('/profile') ? 'page' : undefined}
            aria-label={t(`الملف الشخصي، ${doctorName}`, `Profile, ${doctorName}`)} title={compact ? doctorName : undefined}>
            <Avatar src={avatarUrl || undefined} className="workspace-sidebar-avatar">{doctorInitial}</Avatar>
            <span className="workspace-sidebar-profile-details">
              <strong title={doctorName}>{doctorName}</strong>
              <small title={clinicName}>{clinicName}</small>
            </span>
          </Link>
          <button type="button" className="workspace-sidebar-logout" onClick={onLogout} aria-label={signOutLabel} title={signOutLabel}>
            <LogoutRoundedIcon aria-hidden="true" />
          </button>
        </div>
      </aside>
    </FocusTrap>
  );
}
