import assert from "node:assert/strict";
import test from "node:test";
import { APP_URL, CSP, matchAsset, isTrustedSender, selectionResult } from "../src/boundary.js";
import { samplePdf } from "../src/sample.js";

test("only exact local resource URLs are routed", () => {
  assert.equal(matchAsset(APP_URL)[0], "renderer/index.html");
  for (const invalid of ["https://desktop/index.html", "magic://remote/index.html", "magic://desktop/index.html?x",
    "magic://desktop/index.html#x", "magic://desktop/x/../index.html", "magic://desktop/src/main.js",
    "magic://desktop/__proto__", "file:///etc/passwd", "magic://desktop/node_modules/pdfjs-dist/build/pdf.mjs"]) {
    assert.equal(matchAsset(invalid), undefined);
  }
  assert.match(CSP, /default-src 'none'/);
});
test("untrusted frame or window cannot invoke bridge", () => {
  const frame = { url: APP_URL };
  const sender = { mainFrame: frame };
  assert.equal(isTrustedSender({ sender, senderFrame: frame }, { webContents: sender }), true);
  assert.equal(isTrustedSender({ sender, senderFrame: { url: APP_URL } }, { webContents: sender }), false);
  assert.equal(isTrustedSender({ sender: {}, senderFrame: frame }, { webContents: sender }), false);
});
test("cancel and unverified selection never disclose or open selected bytes", () => {
  assert.deepEqual(selectionResult({ canceled: true, filePaths: [] }), { status: "cancelled" });
  assert.deepEqual(selectionResult({ canceled: false, filePaths: ["/synthetic/private.pdf"] }), { status: "scanner_unavailable" });
});
test("built-in PDF fixture is deterministic and has consistent offsets", () => {
  const bytes = samplePdf();
  assert.deepEqual(bytes, samplePdf());
  const text = bytes.toString("ascii");
  const start = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.equal(text.slice(start, start + 4), "xref");
  assert.match(text, /PDF Magic Desktop/);
});
