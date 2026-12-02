// Desktop-only badge: shows when the app is offline or has edits waiting to sync to Firebase.
import * as React from 'react';
import { useRouter } from 'next/router';
import { Alert, Chip, Snackbar } from '@mui/material';
import CloudOffRoundedIcon from '@mui/icons-material/CloudOffRounded';
import CloudSyncRoundedIcon from '@mui/icons-material/CloudSyncRounded';
import { useAuth } from '@/providers/AuthProvider';
import { BACKUP_STATUS_EVENT, readDesktopBackupStatus } from '@/lib/desktopFirestoreBackup';
import { SAVED_ON_DEVICE_EVENT } from '@/lib/offlineFirestore';

export default function DesktopSyncStatus() {
  const router = useRouter();
  const { user } = useAuth();
  const [desktop, setDesktop] = React.useState(false);
  const [online, setOnline] = React.useState(true);
  const [pending, setPending] = React.useState(0);
  const [savedOnDevice, setSavedOnDevice] = React.useState(false);

  const lang = String(router?.query?.lang || 'ar').toLowerCase();
  const isArabic = lang.startsWith('ar');

  React.useEffect(() => {
    if (!window.electronAPI?.firestoreBackup) return undefined;
    setDesktop(true);
    setOnline(navigator.onLine);
    const update = () => setOnline(navigator.onLine);
    const onStatus = (event) => setPending(event.detail?.pending || 0);
    const onSavedOnDevice = () => setSavedOnDevice(true);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener(BACKUP_STATUS_EVENT, onStatus);
    window.addEventListener(SAVED_ON_DEVICE_EVENT, onSavedOnDevice);
    return () => {
      window.removeEventListener(SAVED_ON_DEVICE_EVENT, onSavedOnDevice);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener(BACKUP_STATUS_EVENT, onStatus);
    };
  }, []);

  React.useEffect(() => {
    if (!desktop || !user?.uid) return;
    readDesktopBackupStatus(user.uid).then((status) => setPending(status?.pending || 0));
  }, [desktop, user?.uid, online]);

  if (!desktop || !user) return null;

  const label = online
    ? (isArabic ? `جارٍ مزامنة ${pending} تعديل مع Firebase` : `Syncing ${pending} change(s) to Firebase`)
    : isArabic
      ? `غير متصل — البيانات محفوظة على الجهاز${pending ? ` (${pending} في انتظار المزامنة)` : ''}`
      : `Offline — data saved on this device${pending ? ` (${pending} waiting to sync)` : ''}`;
  const hint = online
    ? undefined
    : (isArabic
      ? 'رفع الصور والملفات ومساعد شافي يحتاجون اتصالاً بالإنترنت'
      : 'Uploading photos and files and Ask Shafy need an internet connection');

  return (
    <>
      {(!online || pending > 0) && (
        <Chip
          title={hint}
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
      )}
      <Snackbar
        open={savedOnDevice}
        autoHideDuration={5000}
        onClose={() => setSavedOnDevice(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert severity="info" variant="filled" onClose={() => setSavedOnDevice(false)} sx={{ width: '100%' }}>
          {isArabic
            ? 'تم الحفظ على الجهاز، وسيتم رفعه إلى Firebase تلقائياً عند عودة الإنترنت.'
            : 'Saved on this device. It will upload to Firebase automatically when the internet is back.'}
        </Alert>
      </Snackbar>
    </>
  );
}
