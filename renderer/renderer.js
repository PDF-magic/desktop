import { getDocument } from "./pdf.mjs";
import { WorkerMessageHandler } from "./pdf.worker.mjs";

// PDF.js's in-renderer handler is deliberately limited to the fixed built-in
// fixture. No selected document can reach it. A general document viewer needs
// a separately reviewed scanner handoff and dedicated worker.
globalThis.pdfjsWorker = { WorkerMessageHandler };
const sample = document.getElementById("sample");
const choose = document.getElementById("choose");
const status = document.getElementById("status");
sample.addEventListener("click", async () => {
  sample.disabled = true;
  let loading;
  try {
    loading = getDocument({ data: new Uint8Array(await window.magicDesktop.sample()), isEvalSupported: false,
      useSystemFonts: true, useWasm: false });
    const pdf = await loading.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.getElementById("page");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport, intent: "print" }).promise;
    canvas.hidden = false;
    status.textContent = "Built-in sample · page 1 of " + pdf.numPages;
  } catch {
    status.textContent = "The built-in sample could not be rendered.";
  } finally {
    void loading?.destroy().catch(() => {});
    sample.disabled = false;
  }
});
choose.addEventListener("click", async () => {
  choose.disabled = true;
  try {
    const { status: result } = await window.magicDesktop.choose();
    status.textContent = result === "cancelled" ? "No document selected." :
      "Document not opened. A verified scanner is not connected.";
  } catch {
    status.textContent = "Document not opened. The local chooser was unavailable.";
  } finally { choose.disabled = false; }
});
