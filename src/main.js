import { makeCompileWorkflow } from "./compile-workflow.mjs";
import { makeLocalCompiler } from "./local-compiler.mjs";
import { app, BrowserWindow, dialog, ipcMain, protocol, session } from "electron";
import { isAbsolute, join } from "node:path";
import { createLibrary } from "./library.js";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { APP_URL, CSP, isTrustedSender, matchAsset, selectionResult } from "./boundary.js";
import { samplePdf } from "./sample.js";

protocol.registerSchemesAsPrivileged([{ scheme: "magic", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const primary = app.requestSingleInstanceLock();
if (!primary) app.quit();
let window, picking = false;
function openWindow() {
  window = new BrowserWindow({ width: 950, height: 730,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true,
      webviewTag: false, spellcheck: false, preload: fileURLToPath(new URL("./preload.cjs", import.meta.url)) }
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  for (const event of ["will-navigate", "will-redirect", "will-frame-navigate", "will-attach-webview"]) {
    contents.on(event, event => event.preventDefault());
  }
  window.on("closed", () => { window = undefined; });
  return window.loadURL(APP_URL);
}

if (primary) app.whenReady().then(async () => {
  protocol.handle("magic", async request => {
    const resource = request.method === "GET" ? matchAsset(request.url) : undefined;
    if (!resource) return new Response(null, { status: 404 });
    const [path, type] = resource;
    const content = await readFile(new URL("../" + path, import.meta.url));
    return new Response(content, { headers: { "Content-Type": type, "Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff" } });
  });
  session.defaultSession.webRequest.onBeforeRequest(({ url }, reply) => reply({ cancel: !matchAsset(url) }));
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on("will-download", event => event.preventDefault());

  ipcMain.handle("magic:sample", (event, ...args) => {
    if (!isTrustedSender(event, window) || args.length) throw Error("Invalid desktop request");
    return Uint8Array.from(samplePdf());
  });
  ipcMain.handle("magic:choose", async (event, ...args) => {
    if (!isTrustedSender(event, window) || args.length || picking) throw Error("Invalid desktop request");
    picking = true;
    try {
      return selectionResult(await dialog.showOpenDialog(window, {
        title: "Select a PDF for verified opening", filters: [{ name: "PDF documents", extensions: ["pdf"] }],
        properties: ["openFile"]
      }));
    } finally { picking = false; }
  });
  const library = createLibrary(join(app.getPath("userData"), "library-v1"));
  const libraryHandler = (topic, validate, execute) => ipcMain.handle(topic, async (event, ...args) => {
    if (!isTrustedSender(event, window) || !validate(args)) return { error: true };
    try { return await execute(event, ...args); } catch { return { error: true }; }
  });
  const none = args => !args.length;
  const compiler = makeLocalCompiler(process.env.PDF_MAGIC_ENABLE_COMPILER === "1" ? {
    root: process.env.PDF_MAGIC_COMPILER_ROOT,
    interpreter: process.env.PDF_MAGIC_COMPILER_PYTHON,
    interpreterSha256: process.env.PDF_MAGIC_COMPILER_PYTHON_SHA256
  } : {});
  const compile = makeCompileWorkflow({
    ...compiler,
    chooseMarkdown: async () => {
      const result = await dialog.showOpenDialog(window, {
        title: "Choose Markdown to compile",
        filters: [{name:"Markdown documents", extensions:["md","markdown"]}],
        properties: ["openFile"]
      });
      return result.canceled ? null : result.filePaths[0];
    },
    chooseOutput: async () => {
      const result = await dialog.showSaveDialog(window, {
        title: "Save a new PDF", defaultPath: "Compiled.pdf",
        filters: [{name:"PDF documents", extensions:["pdf"]}]
      });
      return result.canceled ? null : result.filePath;
    }
  });
  libraryHandler("magic:compile", none, async () => {
    if (picking) return {status:"busy"};
    picking = true;
    try { return await compile(); } finally { picking = false; }
  });

  libraryHandler("magic:library-list", none, async () => ({ catalog: await library.list() }));
  libraryHandler("magic:library-folder", args => args.length === 1 && typeof args[0] === "string" &&
    args[0].length <= 120, async (_event, name) => ({ catalog: await library.folder(name) }));
  libraryHandler("magic:library-move", args => args.length === 2 && typeof args[0] === "string" &&
    args[0].length === 36 && (args[1] === null || (typeof args[1] === "string" && args[1].length === 36)),
  async (_event, id, folderId) => ({ catalog: await library.move(id, folderId) }));
  libraryHandler("magic:library-choose", none, async () => {
    if (picking) return { error: true };
    picking = true;
    try {
      const selection = await dialog.showOpenDialog(window, {
        title: "Copy PDFs into the private library", filters: [{ name: "PDF documents", extensions: ["pdf"] }],
        properties: ["openFile", "multiSelections"]
      });
      if (selection.canceled) return { cancelled: true };
      return { catalog: await library.import(selection.filePaths) };
    } finally { picking = false; }
  });
  libraryHandler("magic:library-drop", args => args.length === 1, async (event, paths) => {
    let result;
    try {
      if (!Array.isArray(paths) || !paths.length || paths.length > 8 ||
          paths.some(path => typeof path !== "string" || path.length > 4096 || !isAbsolute(path))) {
        result = { error: true };
      } else result = { catalog: await library.import(paths) };
    } catch { result = { error: true }; }
    if (!event.sender.isDestroyed()) event.sender.send("magic:library-drop-result", result);
  });
  await openWindow();
});
app.on("activate", () => { if (primary && !window) void openWindow(); });
app.on("second-instance", () => window?.focus());
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
