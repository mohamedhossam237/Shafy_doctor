// /lib/localDocs/embed.worker.js
// Runs the embedding model in a Web Worker so indexing never freezes the page.
// Model: multilingual-e5-small (Arabic + English), quantized. The model files are downloaded
// once from the Hugging Face CDN and cached by the browser; the doctor's text never leaves the device.
import { pipeline, env } from '@huggingface/transformers';

export const MODEL_ID = 'Xenova/multilingual-e5-small';

env.allowLocalModels = false;
env.useBrowserCache = true;

let extractorPromise = null;
const device = 'wasm';

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const progress_callback = (p) => {
        if (p?.status === 'progress' && p.file?.endsWith('.onnx')) {
          self.postMessage({ type: 'model-progress', loaded: p.loaded, total: p.total });
        }
      };
      // Always the quantized model on WASM (~118 MB once). WebGPU would need the full-size
      // model (~470 MB) and is missing in the Windows 7 app, so it is not worth it here.
      return pipeline('feature-extraction', MODEL_ID, { device: 'wasm', dtype: 'q8', progress_callback });
    })();
    extractorPromise.catch(() => { extractorPromise = null; });
  }
  return extractorPromise;
}

self.onmessage = async (e) => {
  const { id, texts, kind } = e.data || {};
  try {
    const extractor = await getExtractor();
    // e5 models expect these prefixes.
    const prefix = kind === 'query' ? 'query: ' : 'passage: ';
    const vectors = [];
    const BATCH = 8;
    for (let i = 0; i < texts.length; i += BATCH) {
      const batch = texts.slice(i, i + BATCH).map((t) => prefix + t);
      const out = await extractor(batch, { pooling: 'mean', normalize: true });
      const [n, dim] = out.dims;
      for (let j = 0; j < n; j++) vectors.push(out.data.slice(j * dim, (j + 1) * dim));
    }
    self.postMessage({ id, type: 'result', vectors, device }, vectors.map((v) => v.buffer));
  } catch (err) {
    self.postMessage({ id, type: 'error', error: String(err?.message || err) });
  }
};
