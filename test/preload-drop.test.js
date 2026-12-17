import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

test("only preload extracts OS-backed paths from trusted drops in the library region", async () => {
  const source = await readFile(new URL("../src/preload.cjs", import.meta.url), "utf8");
  const listeners = {};
  const calls = [];
  let bridge;
  runInNewContext(source, {
    document: { addEventListener: (type, listener) => { listeners[type] = listener; } },
    require: () => ({
      contextBridge: { exposeInMainWorld: (_, api) => { bridge = api; } },
      ipcRenderer: { invoke: (channel, ...args) => { calls.push([channel, ...args]); return Promise.resolve(); } },
      webUtils: { getPathForFile: file => file.nativePath ?? "" }
    })
  });
  const simulate = ({ isTrusted = true, inRegion = true, files, type = "drop" }) => {
    let prevented = false;
    listeners[type]({ isTrusted, target: { closest: () => inRegion }, dataTransfer: { types: ["Files"], files },
      preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
  };
  const files = [{ nativePath: "/synthetic/document.pdf" }];
  simulate({ isTrusted: false, files });
  simulate({ inRegion: false, files });
  simulate({ files, type: "dragover" });
  assert.equal(calls.length, 0);
  assert.equal("libraryDrop" in bridge, false);
  simulate({ files });
  assert.equal(calls[0][0], "magic:library-drop");
  assert.deepEqual(Array.from(calls[0][1]), ["/synthetic/document.pdf"]);
  simulate({ files: Array(9).fill(files[0]) });
  assert.equal(calls[1][1].length, 0);
});
