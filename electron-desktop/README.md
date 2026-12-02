# Shafy Doctor Desktop Application

Desktop version of Shafy Doctor built with Electron, React, and SQLite.

## Features

- **Local application**: The regular desktop app serves the interface from a Next.js server on the device.
- **Encrypted SQLite backup**: Once signed in, the desktop app saves Firestore-confirmed patients, appointments, reports, clinic reports, articles, doctor profile and message threads in the local database. Firebase permissions determine which records sync.
- **Offline edits**: Firestore's on-device cache keeps the app usable offline and uploads queued edits automatically when the connection returns, even after a restart. In the desktop app, saves go through `lib/offlineFirestore.js`: they finish as soon as the edit is queued on the device (immediately offline, or after 4 seconds on a slow connection) and a "saved on this device" message is shown, so save buttons never hang and nothing is saved twice. Unconfirmed edits are also written to SQLite (`firestore_backup_pending`) and removed only after Firestore confirms them; if Firestore's own queue was lost, the next launch re-sends them from SQLite unless the server copy is newer (`updatedAt`). A badge shows when the app is offline or has changes waiting to sync. Photo/file uploads and Ask Shafy still need internet.
- **Offline backup access**: Open **Data & Privacy** and choose **Export local backup (JSON)** after the first online sync. The export includes the last confirmed sync time for each data group.

## Architecture

- **Main Process**: Electron main process (`main.js`) handles database operations and IPC
- **Renderer Process**: React app (Next.js) runs in renderer process
- **Database**: SQLite database stored in user data directory
- **Sync**: The interface uses Firebase Auth, Firestore and Firebase Storage. The desktop backup follows confirmed Firestore snapshots. Unconfirmed edits are kept in a separate pending table. Firebase Storage attachments are outside the SQLite backup.

## Setup

1. Install dependencies:
```bash
cd electron-desktop
npm install
```

2. Install React dependencies (in root directory):
```bash
cd ..
npm install
```

3. Configure Firebase (optional, for appointment sync):
   - Copy `.env.example` to `.env`
   - Add your Firebase configuration

4. Run in development:
```bash
cd electron-desktop
npm run dev
```

5. Build for production:
```bash
npm run build
```

## Database Schema

- **patients**: Patient information
- **reports**: Medical reports
- **appointments_local**: Local appointments (can sync to Firebase)
- **articles**: Marketing articles/infographics
- **doctor_profile**: Doctor profile information
- **settings**: Application settings

## IPC API

The renderer process can communicate with the main process using `window.electronAPI`:

```javascript
// Get patients
const result = await window.electronAPI.db.getPatients();

// Create patient
await window.electronAPI.db.createPatient(patientData);

// Sync appointments from online
await window.electronAPI.appointments.syncFromOnline(doctorUID);

// Sync appointments to online
await window.electronAPI.appointments.syncToOnline(doctorUID);
```

## Migration from Web Version

To migrate existing Firebase data:

1. Export data from Firebase
2. Use migration scripts (to be created) to import into SQLite
3. Configure appointment sync to keep appointments synced

## Building

- Windows: `npm run dist` (creates installer and portable)
- macOS: `npm run dist` (creates DMG and ZIP)
- Linux: `npm run dist` (creates AppImage and DEB)

### Windows 7 edition

From the project root, run `npm run desktop:dist:win7` on a modern Windows build machine with the desktop dependencies installed. The installer and portable executable are written to `electron-desktop/windows-7/dist/`. Both contain the 32-bit and 64-bit Windows builds.

The Windows 7 edition opens `https://doctor.shafy.dev` and requires an internet connection. Sign in with the same Shafy Doctor account. This edition uses the hosted app's data. The regular desktop edition's SQLite database is separate. Electron 22 is the last version for Windows 7 and no longer receives security updates.

## Notes

- Database is stored in app user data directory
- SQLite backups are stored under `app.getPath('userData')/database/`. Export a JSON copy from **Data & Privacy** for use on another device.
