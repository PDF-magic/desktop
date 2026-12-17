export const BUILT_IN_DIGEST = "6530a6ac97be492708e6552294f972cd382c6f243f2d39d1e1308791dc446cd1";
const maxBytes = 1024 * 1024;
const maxPngBytes = 512 * 1024;
const thumbWidth = 224;
const thumbHeight = 160;
const maxPending = 4;
const maxCached = 8;

async function digestFor(bytes) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

// The provider must be an application-owned authority, not catalog metadata or
// renderer input. The shipped provider authorizes only the fixed built-in PDF.
export function createThumbnailer({ getApproval, isCurrent, render = renderFirstPage }) {
  let tail = Promise.resolve();
  let pending = 0;
  const cache = new Map();
  return async documentId => {
    if (pending >= maxPending) return null;
    pending++;
    const job = tail.then(async () => {
      try {
        const approved = await getApproval(documentId);
        if (!approved || !/^[a-f0-9]{64}$/.test(approved.digest) ||
            !(approved.bytes instanceof Uint8Array) || !approved.bytes.length ||
            approved.bytes.length > maxBytes || !await isCurrent(documentId, approved)) return null;
        // Hash and decode the same independent byte snapshot even if a provider
        // changes its source after returning.
        const bytes = new Uint8Array(approved.bytes);
        const digest = await digestFor(bytes);
        if (digest !== approved.digest || !await isCurrent(documentId, approved)) return null;
        const cached = cache.get(digest);
        if (cached) return cached;
        const png = await render(bytes);
        if (!(png instanceof Blob) || png.type !== "image/png" || !png.size ||
            png.size > maxPngBytes || !await isCurrent(documentId, approved)) return null;
        cache.set(digest, png);
        if (cache.size > maxCached) cache.delete(cache.keys().next().value);
        return png;
      } catch { return null; }
    });
    tail = job;
    try { return await job; } finally { pending--; }
  };
}

async function renderFirstPage(bytes) {
  const [{ getDocument }, { WorkerMessageHandler }] = await Promise.all([
    import("./pdf.mjs"), import("./pdf.worker.mjs")
  ]);
  // As in the bundled sample viewer, only app-generated PDF inputs can use
  // this in-renderer handler. A scanner handoff also needs a dedicated worker.
  globalThis.pdfjsWorker = { WorkerMessageHandler };
  const task = getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true,
    useWasm: false, stopAtErrors: true, maxImageSize: 256 * 1024, canvasMaxAreaInBytes: thumbWidth * thumbHeight * 4 });
  const canvas = document.createElement("canvas");
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const unit = page.getViewport({ scale: 1 });
    if (![unit.width, unit.height].every(n => Number.isFinite(n) && n > 0 && n <= 20000)) return null;
    const viewport = page.getViewport({ scale: Math.min(thumbWidth / unit.width, thumbHeight / unit.height, 1) });
    canvas.width = Math.max(1, Math.min(thumbWidth, Math.ceil(viewport.width)));
    canvas.height = Math.max(1, Math.min(thumbHeight, Math.ceil(viewport.height)));
    await page.render({ canvas, viewport, intent: "print", background: "#fff", annotationMode: 0 }).promise;
    return await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  } finally {
    canvas.width = canvas.height = 0;
    await task.destroy().catch(() => {});
  }
}
