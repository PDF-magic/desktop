import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLibrary } from "../src/library.js";
import { samplePdf } from "../src/sample.js";

async function fixture(t) {
  const temp = await mkdtemp(join(tmpdir(), "magic-library-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = join(temp, "catalog");
  const source = join(temp, "Synthetic sample.pdf");
  await writeFile(source, samplePdf());
  return { temp, root, source, library: createLibrary(root) };
}

test("copies a PDF, files it into a named folder, and reloads the identical catalog independently", async t => {
  const { root, source, library } = await fixture(t);
  const initial = await library.import([source]);
  const [doc] = initial.documents;
  assert.deepEqual(Object.keys(doc).sort(), ["bytes", "folderId", "id", "name"]);
  assert.equal(doc.folderId, null);
  assert.equal(doc.name, "Synthetic sample.pdf");
  assert.deepEqual(await readFile(join(root, doc.id + ".pdf")), samplePdf());
  const { folders: [folder] } = await library.folder("Research");
  const moved = await library.move(doc.id, folder.id);
  assert.deepEqual(await readFile(source), samplePdf());
  assert.deepEqual(await createLibrary(root).list(), moved);
  assert.deepEqual((await library.move(doc.id, null)).documents[0].folderId, null);
});

test("invalid imports roll back all new copies; oversized and symlink inputs cannot be imported", async t => {
  const { temp, root, source, library } = await fixture(t);
  const noPdf = join(temp, "Not really.pdf");
  await writeFile(noPdf, "not a PDF");
  await assert.rejects(library.import([source, noPdf]));
  assert.deepEqual(await readdir(root), []);
  const tooBig = join(temp, "Oversized.pdf");
  await writeFile(tooBig, "%PDF-");
  await truncate(tooBig, 32 * 1024 * 1024 + 1);
  await assert.rejects(library.import([tooBig]));
  if (process.platform !== "win32") {
    const alias = join(temp, "symlink.pdf");
    await symlink(source, alias);
    await assert.rejects(library.import([alias]));
  }
  assert.deepEqual(await createLibrary(root).list(), { version: 1, folders: [], documents: [] });
});

test("rejects duplicate folders, unknown moves, and corrupt metadata; reconciles only app-named residue", async t => {
  const { root, source, library } = await fixture(t);
  const [a, b] = await Promise.all([library.folder("Slides"), library.import([source])]);
  await assert.rejects(library.folder("slides"));
  await assert.rejects(library.move(b.documents[0].id, "../../outside"));
  await assert.rejects(library.move("nope", a.folders[0].id));
  const orphan = join(root, "aadd00aa-0aaa-0aaa-0aaa-000000000aaa.pdf");
  const temporary = join(root, "abdd00aa-0aaa-0aaa-0aaa-000000000aaa.index-tmp");
  const unrelated = join(root, "keep.pdf");
  for (const path of [orphan, temporary, unrelated]) await writeFile(path, samplePdf());
  assert.deepEqual(await createLibrary(root).list(), b);
  assert.deepEqual((await readdir(root)).sort(), [b.documents[0].id + ".pdf", "index.json", "keep.pdf"].sort());
  await writeFile(join(root, "index.json"), "invalid");
  await assert.rejects(createLibrary(root).list());
  assert.deepEqual(await readFile(join(root, b.documents[0].id + ".pdf")), samplePdf());
});

test("failed index replacement removes new copies rather than exposing a partial import", async t => {
  const { root, source, library } = await fixture(t);
  await library.list();
  await mkdir(join(root, "index.json"));
  await assert.rejects(library.import([source]));
  assert.deepEqual(await readdir(root), ["index.json"]);
  assert.deepEqual((await library.list()).documents, []);
});
