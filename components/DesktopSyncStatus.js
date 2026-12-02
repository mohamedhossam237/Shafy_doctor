// Desktop-only badge: shows when the app is offline or has edits waiting to sync to Firebase.
import * as React from 'react';
import { useRouter } from 'next/router';
import { Chip } from '@mui/material';
import CloudOffRoundedIcon from '@mui/icons-material/CloudOffRounded';
import CloudSyncRoundedIcon from '@mui/icons-material/CloudSyncRounded';
import { useAuth } from '@/providers/AuthProvider';
import { BACKUP_STATUS_EVENT, readDesktopBackupStatus } from '@/lib/desktopFirestoreBackup';

export default function DesktopSyncStatus() {
  const router = useRouter();
  const { user } = useAuth();
  const [desktop, setDesktop] = React.useState(false);
  const [online, setOnline] = React.useState(true);
  const [pending, setPending] = React.useState(0);

  const lang = String(router?.query?.lang || 'ar').toLowerCase();
  const isArabic = lang.startsWith('ar');

  React.useEffect(() => {
    if (!window.electronAPI?.firestoreBackup) return undefined;
    setDesktop(true);
    setOnline(navigator.onLine);
    const update = () => setOnline(navigator.onLine);
    const onStatus = (event) => setPending(event.detail?.pending || 0);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener(BACKUP_STATUS_EVENT, onStatus);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener(BACKUP_STATUS_EVENT, onStatus);
    };
  }, []);

  React.useEffect(() => {
    if (!desktop || !user?.uid) return;
    readDesktopBackupStatus(user.uid).then((status) => setPending(status?.pending || 0));
  }, [desktop, user?.uid, online]);

  if (!desktop || !user || (online && pending === 0)) return null;

  const label = online
    ? (isArabic ? `جارٍ مزامنة ${pending} تعديل مع Firebase` : `Syncing ${pending} change(s) to Firebase`)
    : isArabic
      ? `غير متصل — البيانات محفوظة على الجهاز${pending ? ` (${pending} في انتظار المزامنة)` : ''}`
      : `Offline — data saved on this device${pending ? ` (${pending} waiting to sync)` : ''}`;

  return (
    <Chip
      icon={online ? <CloudSyncRoundedIcon /> : <CloudOffRoundedIcon />}
      label={label}
      color={online ? 'info' : 'warning'}
      sx={{
        position: 'fixed',
        bottom: 16,
        [isArabic ? 'left' : 'right']: 16,
        zIndex: 1400,
        boxShadow: 3,
        fontWeight: 600,
      }}
    />
  );
}
