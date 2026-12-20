export const APP_URL = "magic://desktop/index.html";
export const ASSETS = Object.freeze({
  "/index.html": ["renderer/index.html", "text/html; charset=utf-8"],
  "/renderer.js": ["renderer/renderer.js", "text/javascript; charset=utf-8"],
  "/thumbnail.js": ["renderer/thumbnail.js", "text/javascript; charset=utf-8"],
  "/style.css": ["renderer/style.css", "text/css; charset=utf-8"],
  "/pdf.mjs": ["node_modules/pdfjs-dist/build/pdf.mjs", "text/javascript; charset=utf-8"],
  "/pdf.worker.mjs": ["node_modules/pdfjs-dist/build/pdf.worker.mjs", "text/javascript; charset=utf-8"]
});
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'none'; connect-src 'none'; img-src 'self' blob:; base-uri 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'";
export function matchAsset(value) {
  try {
    const address = new URL(value);
    if (address.protocol !== "magic:" || address.host !== "desktop" || address.username || address.password ||
        address.search || address.hash || value !== "magic://desktop" + address.pathname) return undefined;
    return Object.hasOwn(ASSETS, address.pathname) ? ASSETS[address.pathname] : undefined;
  } catch { return undefined; }
}
export function isTrustedSender(event, window) {
  return event.sender === window?.webContents && event.senderFrame === window.webContents.mainFrame &&
    event.senderFrame.url === APP_URL;
}
export function selectionResult(selection) {
  if (selection.canceled) return { status: "cancelled" };
  return { status: "scanner_unavailable" };
}
