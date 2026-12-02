const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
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

  // Database operations
  db: {
    // Patients
    getPatients: () => ipcRenderer.invoke('db:getPatients'),
    getPatient: (id) => ipcRenderer.invoke('db:getPatient', id),
    createPatient: (data) => ipcRenderer.invoke('db:createPatient', data),
    updatePatient: (id, data) => ipcRenderer.invoke('db:updatePatient', id, data),
    deletePatient: (id) => ipcRenderer.invoke('db:deletePatient', id),
    
    // Reports
    getReports: () => ipcRenderer.invoke('db:getReports'),
    getReport: (id) => ipcRenderer.invoke('db:getReport', id),
    createReport: (data) => ipcRenderer.invoke('db:createReport', data),
    updateReport: (id, data) => ipcRenderer.invoke('db:updateReport', id, data),
    deleteReport: (id) => ipcRenderer.invoke('db:deleteReport', id),
    
    // Articles
    getArticles: () => ipcRenderer.invoke('db:getArticles'),
    getArticle: (id) => ipcRenderer.invoke('db:getArticle', id),
    createArticle: (data) => ipcRenderer.invoke('db:createArticle', data),
    updateArticle: (id, data) => ipcRenderer.invoke('db:updateArticle', id, data),
    deleteArticle: (id) => ipcRenderer.invoke('db:deleteArticle', id),
    
    // Doctor Profile
    getDoctorProfile: () => ipcRenderer.invoke('db:getDoctorProfile'),
    updateDoctorProfile: (data) => ipcRenderer.invoke('db:updateDoctorProfile', data),
    
    // Settings
    getSettings: () => ipcRenderer.invoke('db:getSettings'),
    updateSettings: (data) => ipcRenderer.invoke('db:updateSettings', data),
  },
  
  // Appointment Sync
  appointments: {
    syncFromOnline: (doctorUID) => ipcRenderer.invoke('appointments:syncFromOnline', doctorUID),
    syncToOnline: (doctorUID) => ipcRenderer.invoke('appointments:syncToOnline', doctorUID),
    getLocalAppointments: () => ipcRenderer.invoke('appointments:getLocal'),
    getOnlineAppointments: (doctorUID) => ipcRenderer.invoke('appointments:getOnline', doctorUID),
    enableAutoSync: (enabled) => ipcRenderer.invoke('appointments:enableAutoSync', enabled),
  },
  
  // Article Sync
  articles: {
    syncFromOnline: (doctorUID) => ipcRenderer.invoke('articles:syncFromOnline', doctorUID),
    syncToOnline: (doctorUID) => ipcRenderer.invoke('articles:syncToOnline', doctorUID),
    getOnlineArticles: (doctorUID) => ipcRenderer.invoke('articles:getOnline', doctorUID),
    enableAutoSync: (enabled) => ipcRenderer.invoke('articles:enableAutoSync', enabled),
  },
  
  // Authentication
  auth: {
    getCurrentUser: () => ipcRenderer.invoke('auth:getCurrentUser'),
    emailLogin: (email, password) => ipcRenderer.invoke('auth:emailLogin', email, password),
    googleLogin: () => ipcRenderer.invoke('auth:googleLogin'),
    signOut: () => ipcRenderer.invoke('auth:signOut'),
    isOnline: () => ipcRenderer.invoke('auth:isOnline'),
  },
  
  // Network
  network: {
    getStatus: () => ipcRenderer.invoke('network:getStatus'),
    onStatusChanged: (callback) => {
      ipcRenderer.on('network-status-changed', (event, data) => callback(data));
    },
  },
  
  // System
  isElectron: true,
  platform: process.platform,
  version: process.versions.electron || '1.0.0',
});
