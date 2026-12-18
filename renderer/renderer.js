import { BUILT_IN_DIGEST, createThumbnailer } from "./thumbnail.js";

// Load the PDF engine only for the fixed built-in sample.
const sample = document.getElementById("sample");
const status = document.getElementById("status");
const layout = document.querySelector(".layout");
const library = document.getElementById("library");
const workspace = document.getElementById("workspace");
const previewTitle = document.getElementById("preview-title");
const theme = document.getElementById("theme");
const zoom = document.getElementById("zoom");
const surface = document.getElementById("surface");
const empty = document.getElementById("empty");
const title = document.getElementById("preview-state");
const detail = document.getElementById("preview-detail");
const metadata = document.getElementById("preview-meta");
const canvas = document.getElementById("page");
const openViewer = document.getElementById("open-viewer");
const closeViewer = document.getElementById("close-viewer");
const compile = document.getElementById("compile");
const compilerNote = document.getElementById("compiler-note");
let selected;
let sampleRender;
let selectionVersion = 0;

document.getElementById("skip-preview").addEventListener("click", () => workspace.focus());
compile.addEventListener("click", async () => {
  compile.disabled = true;
  compilerNote.hidden = false;
  compile.setAttribute("aria-expanded", "true");
  compilerNote.textContent = "Preparing local export…";
  try {
    const result = await window.magicDesktop.compile();
    const messages = {
      saved: "PDF saved. The app did not open it.",
      canceled: "Export canceled.",
      busy: "Another file operation is already in progress.",
      "compiler-unavailable": "Local Compiler is not configured. See the setup instructions in the project README.",
      "already-exists": "That file already exists. Choose a new filename to leave it unchanged.",
      "compile-failed": "Local export failed. Check the verified Compiler installation and use a small Markdown document without links or images."
    };
    compilerNote.textContent = messages[result?.status] || messages["compile-failed"];
  } catch {
    compilerNote.textContent = "Local export failed. No PDF was opened.";
  } finally { compile.disabled = false; }
});
theme.addEventListener("change", () => {
  if (theme.value === "light" || theme.value === "dark") document.documentElement.dataset.theme = theme.value;
  else delete document.documentElement.dataset.theme;
});
zoom.addEventListener("change", () => {
  surface.dataset.zoom = zoom.value;
  surface.scrollTo({ top: 0, left: 0 });
});
function setExpanded(expanded) {
  layout.classList.toggle("viewer-expanded", expanded);
  library.hidden = expanded;
  closeViewer.hidden = !expanded;
  openViewer.hidden = expanded;
  previewTitle.textContent = expanded ? "Built-in sample viewer" : "Document preview";
  if (expanded) closeViewer.focus();
  else openViewer.focus();
}
openViewer.addEventListener("click", () => {
  if (selected?.kind === "sample" && !canvas.hidden) setExpanded(true);
});
closeViewer.addEventListener("click", () => setExpanded(false));
workspace.addEventListener("keydown", event => {
  if (event.key === "Escape" && !closeViewer.hidden) setExpanded(false);
});
function selectCover(cover) {
  sample.setAttribute("aria-pressed", String(cover === sample));
  for (const button of document.querySelectorAll(".document-cover")) {
    button.setAttribute("aria-pressed", String(button === cover));
  }
}
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  const mib = bytes >= 1048576;
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / (mib ? 1048576 : 1024)) +
    (mib ? " MiB" : " KiB");
}
function previewImported(doc, folder, cover) {
  selectionVersion++;
  selected = { kind: "imported", id: doc.id };
  selectCover(cover);
  canvas.hidden = true;
  empty.hidden = false;
  zoom.disabled = true;
  openViewer.disabled = true;
  surface.removeAttribute("aria-busy");
  title.textContent = doc.name;
  detail.textContent = "Verification required before this PDF can be previewed or opened.";
  metadata.textContent = folder + " · " + formatSize(doc.bytes) + " · Unverified";
  status.textContent = "No imported file was opened.";
}
async function renderSample() {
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
    return pdf.numPages;
  } finally { void loading?.destroy().catch(() => {}); }
}
const sampleApproval = Symbol("app-generated sample");
const thumbnailer = createThumbnailer({
  getApproval: async id => id === sampleApproval ?
    { digest: BUILT_IN_DIGEST, bytes: new Uint8Array(await window.magicDesktop.sample()) } : null,
  isCurrent: (id, approval) => id === sampleApproval && approval.digest === BUILT_IN_DIGEST
});
async function showSampleThumbnail() {
  const image = document.getElementById("sample-thumbnail");
  const placeholder = document.getElementById("sample-placeholder");
  const thumbnail = await thumbnailer(sampleApproval);
  if (!thumbnail) {
    placeholder.textContent = "Preview unavailable";
    return;
  }
  const url = URL.createObjectURL(thumbnail);
  image.addEventListener("load", () => {
    image.hidden = false;
    placeholder.hidden = true;
    URL.revokeObjectURL(url);
  }, { once: true });
  image.addEventListener("error", () => {
    placeholder.textContent = "Preview unavailable";
    URL.revokeObjectURL(url);
  }, { once: true });
  image.src = url;
}
if ("IntersectionObserver" in globalThis) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    void showSampleThumbnail();
  });
  observer.observe(sample);
} else void showSampleThumbnail();

sample.addEventListener("click", async () => {
  const version = ++selectionVersion;
  selected = { kind: "sample" };
  selectCover(sample);
  moveControl.hidden = true;
  if (matchMedia("(max-width: 40rem)").matches) workspace.focus();
  metadata.textContent = "";
  surface.setAttribute("aria-busy", "true");
  title.textContent = "Loading the sample";
  detail.textContent = "Rendering the built-in PDF page.";
  status.textContent = "Loading the built-in sample.";
  try {
    sampleRender ??= renderSample().catch(error => { sampleRender = undefined; throw error; });
    const pages = await sampleRender;
    if (version !== selectionVersion) return;
    canvas.hidden = false;
    empty.hidden = true;
    zoom.disabled = false;
    openViewer.disabled = false;
    status.textContent = "Built-in sample · page 1 of " + pages;
  } catch {
    if (version !== selectionVersion) return;
    title.textContent = "Sample could not load";
    detail.textContent = "Select the built-in sample to try again.";
    status.textContent = "The built-in sample could not be rendered.";
  } finally {
    if (version === selectionVersion) surface.removeAttribute("aria-busy");
  }
});

const libraryChoose = document.getElementById("library-choose");
const categoryFilter = document.getElementById("category-filter");
const categorySetup = document.getElementById("category-setup");
const libraryFolder = document.getElementById("library-folder");
const folderName = document.getElementById("folder-name");
const libraryStatus = document.getElementById("library-status");
const libraryContents = document.getElementById("library-contents");
const categoryMove = document.getElementById("category-move");
const moveControl = document.getElementById("move-control");
let catalog;
let filter = "all";

function categoryOptions(control, options, value) {
  control.replaceChildren();
  for (const { id, name } of options) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = name;
    control.append(option);
  }
  control.value = value;
}
function categories() {
  return [{ id: "", name: "Uncategorized" }, ...catalog.folders];
}
function paintLibrary() {
  const groups = categories();
  categoryOptions(categoryFilter, [{ id: "all", name: "All PDFs" }, ...groups], filter);
  const visible = catalog.documents.filter(doc => filter === "all" || (doc.folderId ?? "") === filter);
  libraryContents.replaceChildren();
  if (!visible.length) {
    const note = document.createElement("p");
    note.className = "library-empty";
    note.textContent = filter === "all" ? "No PDFs yet. Import a PDF to start your library." : "No PDFs in this category.";
    libraryContents.append(note);
  } else {
    const list = document.createElement("ul");
    list.className = "document-cards";
    for (const doc of visible) {
      const item = document.createElement("li");
      item.className = "document-card";
      const artwork = document.createElement("button");
      artwork.type = "button";
      artwork.className = "document-artwork document-cover";
      artwork.setAttribute("aria-label", "Preview " + doc.name);
      artwork.setAttribute("aria-controls", "workspace");
      artwork.setAttribute("aria-pressed", String(selected?.id === doc.id));
      const category = groups.find(group => group.id === (doc.folderId ?? "")).name;
      artwork.addEventListener("click", () => {
        previewImported(doc, category, artwork);
        updateCategoryControl(doc);
        if (matchMedia("(max-width: 40rem)").matches) workspace.focus();
      });
      const placeholder = document.createElement("span");
      placeholder.className = "document-placeholder";
      placeholder.textContent = "Preview unavailable";
      placeholder.setAttribute("aria-hidden", "true");
      artwork.append(placeholder);
      const details = document.createElement("div");
      details.className = "document-details";
      const name = document.createElement("h4");
      name.textContent = doc.name;
      const metadata = document.createElement("p");
      metadata.textContent = category + " · " + formatSize(doc.bytes);
      const badge = document.createElement("p");
      badge.className = "document-badge";
      badge.textContent = "Unverified";
      details.append(name, metadata, badge);
      item.append(artwork, details);
      list.append(item);
    }
    libraryContents.append(list);
  }
}
function updateCategoryControl(doc) {
  moveControl.hidden = false;
  categoryOptions(categoryMove, categories(), doc.folderId ?? "");
  categoryMove.disabled = !catalog.folders.length;
}
function acceptCatalog(result, message, failure, nextFilter) {
  if (result?.catalog) {
    catalog = result.catalog;
    if (nextFilter !== undefined) filter = nextFilter;
    if (filter !== "all" && !categories().some(category => category.id === filter)) filter = "all";
    paintLibrary();
    libraryStatus.textContent = message;
    return true;
  }
  libraryStatus.textContent = result?.cancelled ? "No files selected." : failure;
  return false;
}
categoryFilter.addEventListener("change", () => {
  if (!catalog) return;
  filter = categoryFilter.value;
  paintLibrary();
});
categoryMove.addEventListener("change", async () => {
  if (selected?.kind !== "imported") return;
  const id = selected.id;
  const before = catalog.documents.find(doc => doc.id === id);
  const destination = categoryMove.value;
  categoryMove.disabled = true;
  try {
    const result = await window.magicDesktop.libraryMove(id, destination || null);
    if (!acceptCatalog(result, "PDF moved.", "Could not move this PDF.", filter === "all" ? "all" : destination)) {
      if (selected?.id === id) status.textContent = "Could not move this PDF.";
      return;
    }
    if (selected?.id === id) {
      const moved = catalog.documents.find(doc => doc.id === id);
      const category = categories().find(group => group.id === (moved.folderId ?? "")).name;
      const cover = Array.from(libraryContents.querySelectorAll(".document-cover"))
        .find(button => button.getAttribute("aria-pressed") === "true");
      previewImported(moved, category, cover);
      status.textContent = "Moved to " + category + ". This PDF is still unverified.";
    }
  } catch {
    libraryStatus.textContent = "Could not move this PDF.";
    if (selected?.id === id) status.textContent = "Could not move this PDF.";
  }
  finally {
    if (selected?.id === id) {
      updateCategoryControl(catalog.documents.find(doc => doc.id === id) ?? before);
      if (document.activeElement === document.body) categoryMove.focus();
    }
  }
});
const importError = "Could not import files. Choose up to 8 PDFs, at most 32 MiB each. No files were added.";
function onImport(result) {
  acceptCatalog(result, "PDFs added to Uncategorized.", importError, filter === "all" ? "all" : "");
}
libraryChoose.addEventListener("click", async () => {
  libraryChoose.disabled = true;
  libraryStatus.textContent = "Waiting for the file chooser.";
  try { onImport(await window.magicDesktop.libraryChoose()); }
  catch { libraryStatus.textContent = importError; }
  finally {
    libraryChoose.disabled = false;
    if (document.activeElement === document.body) libraryChoose.focus();
  }
});
libraryFolder.addEventListener("submit", async event => {
  event.preventDefault();
  const button = libraryFolder.querySelector("button");
  const name = folderName.value.trim();
  if (button.disabled) return;
  if (["uncategorized", "all pdfs"].includes(name.toLowerCase())) {
    libraryStatus.textContent = "Choose a different category name.";
    folderName.focus();
    return;
  }
  button.disabled = true;
  try {
    const result = await window.magicDesktop.libraryFolder(name);
    if (acceptCatalog(result, "Category created.", "Could not create the category. Use a unique name.",
      result?.catalog?.folders.at(-1)?.id)) {
      folderName.value = "";
      categorySetup.open = false;
      categoryFilter.focus();
      if (selected?.kind === "imported") updateCategoryControl(catalog.documents.find(doc => doc.id === selected.id));
    }
  } catch { libraryStatus.textContent = "Could not create the category."; }
  finally {
    button.disabled = false;
    if (categorySetup.open && document.activeElement === document.body) folderName.focus();
  }
});
window.magicDesktop.onLibraryDrop(onImport);
void window.magicDesktop.libraryList().then(result =>
  acceptCatalog(result, "", "This library could not be read. No files were changed."),
() => { libraryStatus.textContent = "This library could not be read."; });
