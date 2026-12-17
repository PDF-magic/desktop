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
compile.addEventListener("click", () => {
  compilerNote.hidden = !compilerNote.hidden;
  compile.setAttribute("aria-expanded", String(!compilerNote.hidden));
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
sample.addEventListener("click", async () => {
  const version = ++selectionVersion;
  selected = { kind: "sample" };
  selectCover(sample);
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
const libraryFolder = document.getElementById("library-folder");
const folderName = document.getElementById("folder-name");
const libraryStatus = document.getElementById("library-status");
const libraryContents = document.getElementById("library-contents");

function paintLibrary(catalog) {
  const groups = [{ id: null, name: "Unfiled" }, ...catalog.folders];
  libraryContents.replaceChildren();
  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "library-group";
    const heading = document.createElement("h3");
    heading.textContent = group.name;
    section.append(heading);
    const documents = catalog.documents.filter(doc => doc.folderId === group.id);
    if (!documents.length) {
      const note = document.createElement("p");
      note.textContent = "No PDFs in this folder.";
      section.append(note);
    } else {
      const list = document.createElement("ul");
      list.className = "document-cards";
      for (const doc of documents) {
        const item = document.createElement("li");
        item.className = "document-card";
        const artwork = document.createElement("button");
        artwork.type = "button";
        artwork.className = "document-artwork document-cover";
        artwork.setAttribute("aria-label", "Preview " + doc.name);
        artwork.setAttribute("aria-controls", "workspace");
        artwork.setAttribute("aria-pressed", String(selected?.id === doc.id));
        artwork.addEventListener("click", () => {
          previewImported(doc, group.name, artwork);
          if (matchMedia("(max-width: 40rem)").matches) workspace.focus();
        });
        const glyph = document.createElement("span");
        glyph.className = "document-glyph";
        glyph.setAttribute("aria-hidden", "true");
        glyph.textContent = "PDF";
        artwork.append(glyph);
        const details = document.createElement("div");
        details.className = "document-details";
        const name = document.createElement("h4");
        name.textContent = doc.name;
        const metadata = document.createElement("p");
        metadata.textContent = group.name + " · " + formatSize(doc.bytes);
        const badge = document.createElement("p");
        badge.className = "document-badge";
        badge.textContent = "Unverified · No preview";
        details.append(name, metadata, badge);
        const moveTo = document.createElement("select");
        moveTo.setAttribute("aria-label", "Move " + doc.name + " to folder");
        moveTo.dataset.documentId = doc.id;
        for (const folder of groups) {
          const option = document.createElement("option");
          option.value = folder.id ?? "";
          option.textContent = folder.name;
          moveTo.append(option);
        }
        moveTo.value = doc.folderId ?? "";
        moveTo.disabled = groups.length < 2;
        moveTo.addEventListener("change", async () => {
          moveTo.disabled = true;
          const result = await window.magicDesktop.libraryMove(doc.id, moveTo.value || null).catch(() => null);
          if (showLibraryResult(result, "PDF moved.", "Could not move this PDF.")) {
            Array.from(libraryContents.querySelectorAll("select")).find(select => select.dataset.documentId === doc.id)?.focus();
          } else {
            moveTo.disabled = false;
            moveTo.value = doc.folderId ?? "";
          }
        });
        const label = document.createElement("label");
        label.className = "document-move";
        label.append("Move to", moveTo);
        item.append(artwork, details, label);
        if (selected?.id === doc.id) previewImported(doc, group.name, artwork);
        list.append(item);
      }
      section.append(list);
    }
    libraryContents.append(section);
  }
}

function showLibraryResult(result, success, failure) {
  if (result?.catalog) {
    paintLibrary(result.catalog);
    libraryStatus.textContent = success;
    return true;
  }
  libraryStatus.textContent = result?.cancelled ? "No files selected." : failure;
  return false;
}
const importError = "Could not import these files. Select up to 8 PDFs under 32 MiB each. Nothing was imported.";
libraryChoose.addEventListener("click", async () => {
  libraryChoose.disabled = true;
  libraryStatus.textContent = "Waiting for the file chooser.";
  try {
    showLibraryResult(await window.magicDesktop.libraryChoose(), "PDFs copied to Unfiled.", importError);
  } catch { libraryStatus.textContent = importError; }
  finally {
    libraryChoose.disabled = false;
    if (document.activeElement === document.body) libraryChoose.focus();
  }
});
libraryFolder.addEventListener("submit", async event => {
  event.preventDefault();
  const button = libraryFolder.querySelector("button");
  if (button.disabled) return;
  button.disabled = true;
  try {
    const result = await window.magicDesktop.libraryFolder(folderName.value);
    if (showLibraryResult(result, "Folder created.", "Could not create the folder. Choose a unique name.")) folderName.value = "";
  } catch { libraryStatus.textContent = "Could not create the folder."; }
  finally { button.disabled = false; folderName.focus(); }
});
if (window.magicDesktop?.libraryList) {
  window.magicDesktop.onLibraryDrop(result => showLibraryResult(result, "PDFs copied to Unfiled.", importError));
  void window.magicDesktop.libraryList().then(result =>
    showLibraryResult(result, "", "This library could not be read. No files were changed."),
  () => { libraryStatus.textContent = "This library could not be read."; });
}
