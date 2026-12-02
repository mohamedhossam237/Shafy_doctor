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

From the project root, run `npm run desktop:dist:win7` on a modern Windows build machine with the desktop dependencies installed. It builds the Next.js app, copies the static pages into `windows-7/app/` (`windows-7/prepare.js`) and writes the installer and portable executable to `electron-desktop/windows-7/dist/`. Both contain the 32-bit and 64-bit Windows builds.

The Windows 7 edition runs on Electron 22, whose Node.js is too old for the Next.js server. Every page of the app is static, so `windows-7/local-server.js` serves them from the computer at `http://localhost:3002` and the app opens without internet. Requests to `/api/*` (Ask Shafy, articles, marketing tools) are forwarded to `https://doctor.shafy.dev` and need internet. Firestore data is backed up to the same encrypted SQLite tables as the regular edition, through sql.js (SQLite compiled to WebAssembly, `windows-7/sqlite-file.js`), so no native module has to be compiled for each architecture. The database is `%APPDATA%\shafy-doctor-windows-7\database\shafy-doctor.db`. Electron 22 is the last version for Windows 7 and no longer receives security updates.

## Notes

- Database is stored in app user data directory
- SQLite backups are stored under `app.getPath('userData')/database/`. Export a JSON copy from **Data & Privacy** for use on another device.
