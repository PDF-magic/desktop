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
        const artwork = document.createElement("div");
        artwork.className = "document-artwork";
        artwork.setAttribute("aria-hidden", "true");
        const glyph = document.createElement("span");
        glyph.className = "document-glyph";
        glyph.textContent = "PDF";
        artwork.append(glyph);
        const details = document.createElement("div");
        details.className = "document-details";
        const name = document.createElement("h4");
        name.textContent = doc.name;
        const metadata = document.createElement("p");
        const size = doc.bytes < 1024 ? doc.bytes + " B" : doc.bytes < 1048576 ?
          new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(doc.bytes / 1024) + " KiB" :
          new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(doc.bytes / 1048576) + " MiB";
        metadata.textContent = group.name + " · " + size;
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
