const { ipcMain, safeStorage } = require('electron');

const scopeNames = new Set([
  'patients-registered', 'patients-associated', 'appointments-uid', 'appointments-id',
  'reports', 'reports-created', 'clinic-reports', 'articles', 'doctor-profile', 'message-threads',
  'pharmacies', 'labs',
]);

function createFirestoreBackup(db, encrypt, decrypt) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS firestore_backup_scopes (
      uid TEXT NOT NULL,
      scope TEXT NOT NULL,
      synced_at TEXT NOT NULL,
      PRIMARY KEY (uid, scope)
    );
    CREATE TABLE IF NOT EXISTS firestore_backup_documents (
      uid TEXT NOT NULL,
      scope TEXT NOT NULL,
      id TEXT NOT NULL,
      payload BLOB NOT NULL,
      PRIMARY KEY (uid, scope, id),
      FOREIGN KEY (uid, scope) REFERENCES firestore_backup_scopes (uid, scope)
    );
    -- Edits made in the app that Firestore has not confirmed yet (e.g. while offline).
    CREATE TABLE IF NOT EXISTS firestore_backup_pending (
      uid TEXT NOT NULL,
      scope TEXT NOT NULL,
      id TEXT NOT NULL,
      payload BLOB NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (uid, scope, id)
    );
  `);

  const removeDocuments = db.prepare('DELETE FROM firestore_backup_documents WHERE uid = ? AND scope = ?');
  const saveScope = db.prepare(`
    INSERT INTO firestore_backup_scopes (uid, scope, synced_at) VALUES (?, ?, ?)
    ON CONFLICT (uid, scope) DO UPDATE SET synced_at = excluded.synced_at
  `);
  const saveDocument = db.prepare('INSERT INTO firestore_backup_documents (uid, scope, id, payload) VALUES (?, ?, ?, ?)');
  const loadScopes = db.prepare('SELECT scope, synced_at FROM firestore_backup_scopes WHERE uid = ?');
  const loadDocuments = db.prepare('SELECT id, payload FROM firestore_backup_documents WHERE uid = ? AND scope = ? ORDER BY id');

  const ackPendingBefore = db.prepare('DELETE FROM firestore_backup_pending WHERE uid = ? AND updated_at <= ?');
  const removePendingDocument = db.prepare('DELETE FROM firestore_backup_pending WHERE uid = ? AND scope = ? AND id = ?');
  const listPendingRows = db.prepare('SELECT scope, id, payload, updated_at FROM firestore_backup_pending WHERE uid = ? ORDER BY updated_at');
  const savePendingDocument = db.prepare(`
    INSERT INTO firestore_backup_pending (uid, scope, id, payload, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (uid, scope, id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
  `);
  const loadPending = db.prepare('SELECT scope, id, payload FROM firestore_backup_pending WHERE uid = ?');
  const countPending = db.prepare('SELECT COUNT(DISTINCT id) AS count FROM firestore_backup_pending WHERE uid = ?');

  // A confirmed snapshot replaces the scope. Pending edits stay until Firestore
  // acknowledges them (ackPending), so an edit lost from Firestore's own queue can be re-sent.
  const save = db.transaction((uid, scope, documents) => {
    saveScope.run(uid, scope, new Date().toISOString());
    removeDocuments.run(uid, scope);
    for (const { id, json } of documents) saveDocument.run(uid, scope, id, encrypt(json));
  });

  const savePending = db.transaction((uid, scope, documents) => {
    const now = new Date().toISOString();
    for (const { id, json } of documents) savePendingDocument.run(uid, scope, id, encrypt(json), now);
  });

  return {
    save,
    savePending,
    read(uid, scopes) {
      const wanted = scope => !scopes || scopes.includes(scope);
      const byScope = new Map();
      for (const { scope, synced_at: syncedAt } of loadScopes.all(uid)) {
        if (!wanted(scope)) continue;
        const documents = new Map(loadDocuments.all(uid, scope).map(({ id, payload }) => (
          [id, { id, data: JSON.parse(decrypt(payload)) }]
        )));
        byScope.set(scope, { scope, syncedAt, documents });
      }
      for (const { scope, id, payload } of loadPending.all(uid)) {
        if (!wanted(scope)) continue;
        if (!byScope.has(scope)) byScope.set(scope, { scope, syncedAt: null, documents: new Map() });
        byScope.get(scope).documents.set(id, { id, data: JSON.parse(decrypt(payload)), pending: true });
      }
      return [...byScope.values()].map(entry => ({ ...entry, documents: [...entry.documents.values()] }));
    },
    // Forget pending edits saved at or before `before` (ISO time): Firestore has confirmed them.
    ackPending(uid, before) {
      return ackPendingBefore.run(uid, before).changes;
    },
    removePending(uid, scope, id) {
      removePendingDocument.run(uid, scope, id);
    },
    listPending(uid) {
      return listPendingRows.all(uid).map(({ scope, id, payload, updated_at: updatedAt }) => ({
        scope, id, updatedAt, json: decrypt(payload),
      }));
    },
    status(uid) {
      const scopes = loadScopes.all(uid);
      const lastSyncedAt = scopes.reduce((latest, { synced_at: at }) => (at > latest ? at : latest), '') || null;
      return { scopes: scopes.length, lastSyncedAt, pending: countPending.get(uid).count };
    },
  };
}

function setupFirestoreBackup(db, getAppWindow, getAppOrigin) {
  const backup = createFirestoreBackup(
    db,
    json => safeStorage.encryptString(json),
    payload => safeStorage.decryptString(payload),
  );

  function validateRequest(event, uid) {
    const frame = event.senderFrame;
    const contents = getAppWindow()?.webContents;
    if (!frame || !contents || event.sender !== contents || frame !== contents.mainFrame
        || new URL(frame.url).origin !== getAppOrigin()) {
      throw new Error('Local data is available only from the desktop app window.');
    }
    if (typeof uid !== 'string' || uid.length === 0 || uid.length > 128) {
      throw new Error('Invalid Firebase account ID.');
    }
    const insecureLinuxStore = process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text';
    if (!safeStorage.isEncryptionAvailable() || insecureLinuxStore) {
      throw new Error('Encrypted local storage is unavailable on this device.');
    }
  }

  function validateDocuments(scope, documents) {
    if (!scopeNames.has(scope) || !Array.isArray(documents) || documents.some(document => (
      !document || typeof document.id !== 'string' || typeof document.json !== 'string'
    ))) {
      throw new Error('Invalid Firestore snapshot.');
    }
  }

  ipcMain.handle('firestore-backup:save', (event, uid, scope, documents) => {
    validateRequest(event, uid);
    validateDocuments(scope, documents);
    backup.save(uid, scope, documents);
  });
  ipcMain.handle('firestore-backup:save-pending', (event, uid, scope, documents) => {
    validateRequest(event, uid);
    validateDocuments(scope, documents);
    backup.savePending(uid, scope, documents);
  });
  ipcMain.handle('firestore-backup:ack-pending', (event, uid, before) => {
    validateRequest(event, uid);
    if (typeof before !== 'string' || Number.isNaN(Date.parse(before))) throw new Error('Invalid time.');
    return backup.ackPending(uid, before);
  });
  ipcMain.handle('firestore-backup:list-pending', (event, uid) => {
    validateRequest(event, uid);
    return backup.listPending(uid);
  });
  ipcMain.handle('firestore-backup:remove-pending', (event, uid, scope, id) => {
    validateRequest(event, uid);
    if (!scopeNames.has(scope) || typeof id !== 'string') throw new Error('Invalid pending edit.');
    backup.removePending(uid, scope, id);
  });
  ipcMain.handle('firestore-backup:status', (event, uid) => {
    validateRequest(event, uid);
    return backup.status(uid);
  });
  ipcMain.handle('firestore-backup:read', (event, uid, scopes) => {
    validateRequest(event, uid);
    if (scopes !== undefined && (!Array.isArray(scopes) || scopes.some(scope => !scopeNames.has(scope)))) {
      throw new Error('Invalid Firestore backup scopes.');
    }
    return backup.read(uid, scopes);
  });
}

module.exports = { createFirestoreBackup, setupFirestoreBackup };
