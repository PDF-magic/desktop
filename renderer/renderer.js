// Load the PDF engine only when the user requests the fixed built-in sample.
const sample = document.getElementById("sample");
const choose = document.getElementById("choose");
const status = document.getElementById("status");
const workspace = document.getElementById("workspace");
const theme = document.getElementById("theme");
const zoom = document.getElementById("zoom");
const surface = document.getElementById("surface");
const empty = document.getElementById("empty");
const title = document.getElementById("preview-state");
const detail = document.getElementById("preview-detail");
const canvas = document.getElementById("page");

document.getElementById("skip-preview").addEventListener("click", () => workspace.focus());
theme.addEventListener("change", () => {
  if (theme.value === "light" || theme.value === "dark") document.documentElement.dataset.theme = theme.value;
  else delete document.documentElement.dataset.theme;
});
zoom.addEventListener("change", () => {
  surface.dataset.zoom = zoom.value;
  surface.scrollTo({ top: 0, left: 0 });
});
sample.addEventListener("click", async () => {
  if (!canvas.hidden) {
    workspace.focus();
    return;
  }
  sample.disabled = true;
  surface.setAttribute("aria-busy", "true");
  title.textContent = "Loading the sample";
  detail.textContent = "Rendering the built-in PDF page.";
  status.textContent = "Loading the built-in sample.";
  let loading;
  try {
    const [{ getDocument }, { WorkerMessageHandler }] = await Promise.all([
      import("./pdf.mjs"), import("./pdf.worker.mjs")
    ]);
    globalThis.pdfjsWorker = { WorkerMessageHandler };
    loading = getDocument({ data: new Uint8Array(await window.magicDesktop.sample()), isEvalSupported: false,
      useSystemFonts: true, useWasm: false });
    const pdf = await loading.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport, intent: "print" }).promise;
    canvas.hidden = false;
    empty.hidden = true;
    zoom.disabled = false;
    status.textContent = "Built-in sample · page 1 of " + pdf.numPages;
    sample.textContent = "Go to sample preview";
  } catch {
    title.textContent = "Sample could not load";
    detail.textContent = "Try viewing the built-in sample again.";
    status.textContent = "The built-in sample could not be rendered.";
  } finally {
    void loading?.destroy().catch(() => {});
    surface.removeAttribute("aria-busy");
    sample.disabled = false;
    if (document.activeElement === document.body) sample.focus();
  }
});
choose.addEventListener("click", async () => {
  choose.disabled = true;
  status.textContent = "Waiting for the local file chooser.";
  try {
    const { status: result } = await window.magicDesktop.choose();
    status.textContent = result === "cancelled" ? "No file selected." :
      "File not opened. A verified scanner is not connected.";
  } catch {
    status.textContent = "File not opened. The local chooser was unavailable.";
  } finally {
    choose.disabled = false;
    if (document.activeElement === document.body) choose.focus();
  }
});
