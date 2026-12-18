import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { BUILT_IN_DIGEST, createThumbnailer } from "../renderer/thumbnail.js";
import { samplePdf } from "../src/sample.js";

const bytes = new Uint8Array(samplePdf());
const digest = createHash("sha256").update(bytes).digest("hex");
const png = new Blob(["stub for policy test"], { type: "image/png" });

test("approved bundled thumbnail input is the exact generated PDF", () => {
  assert.equal(digest, BUILT_IN_DIGEST);
});

test("missing, revoked, oversized, or wrong-hash approvals never return a thumbnail", async () => {
  let renders = 0;
  let revoked = false;
  const thumbnail = createThumbnailer({
    getApproval: id => ({
      trusted: { digest, bytes },
      oversized: { digest, bytes: new Uint8Array(1048577) },
      changed: { digest, bytes: Uint8Array.from([1]) }
    })[id],
    isCurrent: () => !revoked,
    render: value => {
      renders++;
      assert.deepEqual(value, bytes);
      assert.notEqual(value, bytes);
      return png;
    }
  });
  assert.equal(await thumbnail("unverified"), null);
  assert.equal(await thumbnail("oversized"), null);
  assert.equal(await thumbnail("changed"), null);
  assert.equal(await thumbnail("trusted"), png);
  assert.equal(await thumbnail("trusted"), png);
  assert.equal(renders, 1);
  revoked = true;
  assert.equal(await thumbnail("trusted"), null);
  assert.equal(renders, 1);
});

test("revocation during rendering blocks output and prevents stale cached results", async () => {
  let active = true, renders = 0;
  const thumb = createThumbnailer({ getApproval: () => ({ digest, bytes }), isCurrent: () => active,
    render: async () => {
      renders++;
      if (renders === 1) active = false;
      return png;
    } });
  assert.equal(await thumb("doc"), null);
  active = true;
  assert.equal(await thumb("doc"), png);
  assert.equal(renders, 2);
});

test("limits the queued work and runs only one decode at a time", async () => {
  let queued = 0, peak = 0;
  const thumb = createThumbnailer({
    getApproval: () => ({ digest, bytes }), isCurrent: () => true,
    render: async () => {
      queued++;
      peak = Math.max(peak, queued);
      await new Promise(resolve => setTimeout(resolve, 15));
      queued--;
      return png;
    }
  });
  const results = await Promise.all(Array.from({ length: 7 }, (_, index) => thumb(index)));
  assert.deepEqual(results, [png, png, png, png, null, null, null]);
  assert.equal(peak, 1);
});
