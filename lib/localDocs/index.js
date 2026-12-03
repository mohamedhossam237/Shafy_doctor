// /lib/localDocs/index.js
// Local RAG over the doctor's Word files: read a folder on this device, turn each .docx into
// passages, embed them in the browser and keep the index in IndexedDB. Only search results
// (a few passages) are ever sent anywhere, and only when the doctor asks a question.
import { openStore } from './store';

const MODEL_ID = 'Xenova/multilingual-e5-small';
const CHUNK_CHARS = 900;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const supportsFolderPicker = () =>
  typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/* ---------------- embedding worker ---------------- */
let worker = null;
let seq = 0;
const pending = new Map();
const modelListeners = new Set();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./embed.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === 'model-progress') { modelListeners.forEach((fn) => fn(msg)); return; }
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.type === 'error') p.reject(new Error(msg.error));
      else p.resolve(msg.vectors);
    };
    worker.onerror = (e) => {
      pending.forEach((p) => p.reject(new Error(e.message || 'Embedding worker failed')));
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

function embed(texts, kind) {
  if (!texts.length) return Promise.resolve([]);
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, texts, kind });
  });
}

export function onModelProgress(fn) {
  modelListeners.add(fn);
  return () => modelListeners.delete(fn);
}

/* ---------------- reading Word files ---------------- */
async function docxToParagraphs(arrayBuffer) {
  const mammoth = (await import('mammoth/mammoth.browser')).default;
  const { value } = await mammoth.extractRawText({ arrayBuffer });
  return String(value || '')
    .split(/\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** Pack paragraphs into ~900-character passages; long paragraphs are split on sentence ends. */
export function chunkParagraphs(paragraphs) {
  const pieces = [];
  for (const p of paragraphs) {
    if (p.length <= CHUNK_CHARS) { pieces.push(p); continue; }
    const sentences = p.split(/(?<=[.!?؟।])\s+/);
    let cur = '';
    for (const s of sentences) {
      if (cur && (cur.length + s.length + 1) > CHUNK_CHARS) { pieces.push(cur); cur = ''; }
      if (s.length > CHUNK_CHARS) {
        for (let i = 0; i < s.length; i += CHUNK_CHARS) pieces.push(s.slice(i, i + CHUNK_CHARS));
      } else cur = cur ? `${cur} ${s}` : s;
    }
    if (cur) pieces.push(cur);
  }
  const chunks = [];
  let cur = '';
  for (const piece of pieces) {
    if (cur && cur.length + piece.length + 1 > CHUNK_CHARS) { chunks.push(cur); cur = ''; }
    cur = cur ? `${cur}\n${piece}` : piece;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/* ---------------- listing the folder ---------------- */
const isDocx = (name) => /\.docx$/i.test(name) && !name.startsWith('~$');
const isOldDoc = (name) => /\.doc$/i.test(name) && !name.startsWith('~$');

/** Walk a FileSystemDirectoryHandle. Returns [{ path, name, getFile }] for .docx and a count of old .doc files. */
async function listFromHandle(dirHandle) {
  const out = [];
  let oldDoc = 0;
  async function walk(handle, prefix, depth) {
    for await (const entry of handle.values()) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') {
        if (depth < 8 && !entry.name.startsWith('.')) await walk(entry, path, depth + 1);
      } else if (isDocx(entry.name)) {
        out.push({ path, name: entry.name, getFile: () => entry.getFile() });
      } else if (isOldDoc(entry.name)) oldDoc++;
    }
  }
  await walk(dirHandle, '', 0);
  return { entries: out, oldDoc };
}

/** Files from <input webkitdirectory> (Firefox/Safari). */
function listFromFileList(fileList) {
  const out = [];
  let oldDoc = 0;
  for (const f of Array.from(fileList || [])) {
    const rel = f.webkitRelativePath || f.name;
    const path = rel.includes('/') ? rel.slice(rel.indexOf('/') + 1) : rel; // drop the root folder name
    if (isDocx(f.name)) out.push({ path, name: f.name, getFile: async () => f });
    else if (isOldDoc(f.name)) oldDoc++;
  }
  const rootName = (fileList?.[0]?.webkitRelativePath || '').split('/')[0] || '';
  return { entries: out, oldDoc, rootName };
}

/* ---------------- the index ---------------- */
export async function createLocalDocsIndex(uid) {
  const store = await openStore(uid);
  let cache = null; // in-memory copy of the chunks for search

  async function loadCache() {
    if (!cache) cache = await store.allChunks();
    return cache;
  }

  async function status() {
    const files = await store.listFiles();
    const handle = await store.getMeta('dirHandle');
    let permission = handle ? 'prompt' : 'none';
    if (handle?.queryPermission) {
      try { permission = await handle.queryPermission({ mode: 'read' }); } catch { permission = 'prompt'; }
    }
    return {
      folderName: (await store.getMeta('folderName')) || '',
      source: (await store.getMeta('source')) || '',
      oldDoc: (await store.getMeta('oldDoc')) || 0,
      lastSync: (await store.getMeta('lastSync')) || 0,
      hasHandle: !!handle,
      permission,
      files: files.length,
      failed: files.filter((f) => f.error).map((f) => ({ path: f.path, error: f.error })),
      chunks: files.reduce((n, f) => n + (f.chunkCount || 0), 0),
    };
  }

  /** Index new/changed files, drop deleted ones. onProgress({ done, total, current }). */
  async function sync({ entries, oldDoc }, onProgress) {
    const known = new Map((await store.listFiles()).map((f) => [f.path, f]));
    const seen = new Set();
    const todo = [];
    for (const e of entries) {
      seen.add(e.path);
      const file = await e.getFile();
      const prev = known.get(e.path);
      if (prev && prev.size === file.size && prev.lastModified === file.lastModified && prev.model === MODEL_ID) continue;
      todo.push({ ...e, file });
    }
    for (const path of known.keys()) if (!seen.has(path)) await store.removeFile(path);

    let done = 0;
    onProgress?.({ done, total: todo.length, current: '' });
    for (const { path, name, file } of todo) {
      onProgress?.({ done, total: todo.length, current: name });
      const rec = { path, name, size: file.size, lastModified: file.lastModified, model: MODEL_ID, chunkCount: 0 };
      try {
        if (file.size > MAX_FILE_BYTES) throw new Error('too large');
        const paragraphs = await docxToParagraphs(await file.arrayBuffer());
        const texts = chunkParagraphs(paragraphs);
        const vectors = await embed(texts.map((t) => `${name.replace(/\.docx$/i, '')}\n${t}`), 'passage');
        rec.chunkCount = texts.length;
        await store.putFile(rec, texts.map((text, idx) => ({ path, name, idx, text, vector: vectors[idx] })));
      } catch (err) {
        if (/embedding|worker|fetch|network|onnx|wasm/i.test(String(err?.message))) throw err; // model problem: stop the whole run
        await store.putFile({ ...rec, error: String(err?.message || err) }, []);
      }
      done++;
    }
    await store.setMeta('oldDoc', oldDoc);
    await store.setMeta('lastSync', Date.now());
    cache = null;
    onProgress?.({ done, total: todo.length, current: '' });
    return status();
  }

  return {
    status,

    /** Chrome/Edge: open the folder picker, remember the handle, index it. Must run from a click. */
    async pickFolder(onProgress) {
      const handle = await window.showDirectoryPicker({ id: 'shafy-word-files', mode: 'read' });
      const prevName = await store.getMeta('folderName');
      if (prevName && prevName !== handle.name) { await store.clearAll(); cache = null; }
      await store.setMeta('dirHandle', handle);
      await store.setMeta('folderName', handle.name);
      await store.setMeta('source', 'handle');
      return sync(await listFromHandle(handle), onProgress);
    },

    /** Ask for read access again to the remembered folder (needs a click), then re-index changes. */
    async reconnect(onProgress) {
      const handle = await store.getMeta('dirHandle');
      if (!handle) throw new Error('No folder');
      let perm = await handle.queryPermission({ mode: 'read' });
      if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'read' });
      if (perm !== 'granted') throw new Error('permission-denied');
      return sync(await listFromHandle(handle), onProgress);
    },

    /** Re-index the remembered folder if read access is still granted; returns null otherwise. */
    async refreshIfGranted(onProgress) {
      const handle = await store.getMeta('dirHandle');
      if (!handle?.queryPermission) return null;
      if ((await handle.queryPermission({ mode: 'read' })) !== 'granted') return null;
      return sync(await listFromHandle(handle), onProgress);
    },

    /** Firefox/Safari: files from <input webkitdirectory>. No lasting access, so re-pick to refresh. */
    async indexFileList(fileList, onProgress) {
      const listed = listFromFileList(fileList);
      const prevName = await store.getMeta('folderName');
      if (prevName && prevName !== listed.rootName) { await store.clearAll(); cache = null; }
      await store.setMeta('folderName', listed.rootName);
      await store.setMeta('source', 'files');
      return sync(listed, onProgress);
    },

    async forget() {
      await store.clearAll();
      cache = null;
    },

    /** Top passages for a question: cosine similarity plus a small bonus for exact word matches. */
    async search(query, k = 5) {
      const chunks = await loadCache();
      if (!chunks.length || !String(query || '').trim()) return [];
      const [q] = await embed([String(query)], 'query');
      const terms = Array.from(new Set(
        String(query).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)
      ));
      const scored = chunks.map((c) => {
        let dot = 0;
        const v = c.vector;
        for (let i = 0; i < v.length; i++) dot += v[i] * q[i];
        let bonus = 0;
        if (terms.length) {
          const low = c.text.toLowerCase();
          bonus = 0.06 * (terms.filter((t) => low.includes(t)).length / terms.length);
        }
        return { c, score: dot + bonus };
      });
      scored.sort((a, b) => b.score - a.score);
      const picked = [];
      const perFile = new Map();
      // e5 scores bunch up: unrelated passages still score ~0.78. Keep only passages above 0.80
      // and within 0.05 of the best one, so an unrelated question sends nothing at all.
      const best = scored[0]?.score || 0;
      for (const s of scored) {
        if (picked.length >= k) break;
        if (s.score < 0.8 || s.score < best - 0.05) break;
        const n = perFile.get(s.c.path) || 0;
        if (n >= 3) continue;
        perFile.set(s.c.path, n + 1);
        picked.push({ path: s.c.path, name: s.c.name, idx: s.c.idx, text: s.c.text, score: Number(s.score.toFixed(3)) });
      }
      return picked;
    },

    close() { store.close(); },
  };
}
