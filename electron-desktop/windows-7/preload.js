// Gives the app page access to the encrypted local SQLite backup, and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  firestoreBackup: {
    save: (uid, scope, documents) => ipcRenderer.invoke('firestore-backup:save', uid, scope, documents),
    savePending: (uid, scope, documents) => ipcRenderer.invoke('firestore-backup:save-pending', uid, scope, documents),
    read: (uid, scopes) => ipcRenderer.invoke('firestore-backup:read', uid, scopes),
    status: (uid) => ipcRenderer.invoke('firestore-backup:status', uid),
    ackPending: (uid, before) => ipcRenderer.invoke('firestore-backup:ack-pending', uid, before),
    listPending: (uid) => ipcRenderer.invoke('firestore-backup:list-pending', uid),
    removePending: (uid, scope, id) => ipcRenderer.invoke('firestore-backup:remove-pending', uid, scope, id),
  },
});
