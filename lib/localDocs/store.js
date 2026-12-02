// /lib/localDocs/store.js
// IndexedDB storage for the doctor's local Word-file index. Nothing here leaves the device.
// One database per signed-in doctor, so two doctors on one computer never share an index.
//   meta:   key/value (the folder handle, the folder name, the embedding model id)
//   files:  path -> { path, name, size, lastModified, chunkCount, error? }
//   chunks: auto id -> { path, name, idx, text, vector: Float32Array }  (index "path")

const VERSION = 1;

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export async function openStore(uid) {
  const name = `shafy-local-docs-${uid || 'anon'}`;
  const req = indexedDB.open(name, VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'path' });
    if (!db.objectStoreNames.contains('chunks')) {
      const s = db.createObjectStore('chunks', { keyPath: 'id', autoIncrement: true });
      s.createIndex('path', 'path', { unique: false });
    }
  };
  const db = await reqToPromise(req);

  return {
    db,
    async getMeta(key) {
      return reqToPromise(db.transaction('meta').objectStore('meta').get(key));
    },
    async setMeta(key, value) {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(value, key);
      return txDone(tx);
    },
    async listFiles() {
      return reqToPromise(db.transaction('files').objectStore('files').getAll());
    },
    async allChunks() {
      return reqToPromise(db.transaction('chunks').objectStore('chunks').getAll());
    },
    /** Replace one file's record and chunks in a single transaction. */
    async putFile(fileRec, chunks) {
      const tx = db.transaction(['files', 'chunks'], 'readwrite');
      const cs = tx.objectStore('chunks');
      const keys = await reqToPromise(cs.index('path').getAllKeys(fileRec.path));
      keys.forEach((k) => cs.delete(k));
      chunks.forEach((c) => cs.add(c));
      tx.objectStore('files').put(fileRec);
      return txDone(tx);
    },
    async removeFile(path) {
      const tx = db.transaction(['files', 'chunks'], 'readwrite');
      const cs = tx.objectStore('chunks');
      const keys = await reqToPromise(cs.index('path').getAllKeys(path));
      keys.forEach((k) => cs.delete(k));
      tx.objectStore('files').delete(path);
      return txDone(tx);
    },
    async clearAll() {
      const tx = db.transaction(['meta', 'files', 'chunks'], 'readwrite');
      tx.objectStore('meta').clear();
      tx.objectStore('files').clear();
      tx.objectStore('chunks').clear();
      return txDone(tx);
    },
    close() { db.close(); },
  };
}
