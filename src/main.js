import { app, BrowserWindow, dialog, ipcMain, protocol, session } from "electron";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { APP_URL, CSP, isTrustedSender, matchAsset, selectionResult } from "./boundary.js";
import { samplePdf } from "./sample.js";

protocol.registerSchemesAsPrivileged([{ scheme: "magic", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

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

app.whenReady().then(async () => {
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
  await openWindow();
});
app.on("activate", () => { if (!window) void openWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
