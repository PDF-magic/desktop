import { constants as fs, lstat, mkdir, open, rename, unlink, readdir } from "node:fs/promises";
import { basename, isAbsolute, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const limit = 32 * 1024 * 1024;
const quota = 512 * 1024 * 1024;
const control = /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u;
function title(value) {
  if (typeof value !== "string" || !value.trim() || value !== value.trim() || value.length > 120 || control.test(value)) {
    throw Error("Use a name between 1 and 120 characters without control characters.");
  }
  return value;
}
function check(data) {
  if (data.version !== 1 || !Array.isArray(data.folders) || !Array.isArray(data.documents) ||
      data.folders.length > 64 || data.documents.length > 256) throw Error("Invalid library index");
  const folders = new Set(), docs = new Set();
  for (const folder of data.folders) {
    if (!idPattern.test(folder.id) || folders.has(folder.id) || Object.keys(folder).length !== 2) throw Error("Invalid folder");
    folders.add(folder.id);
    title(folder.name);
  }
  let bytes = 0;
  for (const doc of data.documents) {
    if (!idPattern.test(doc.id) || docs.has(doc.id) || Object.keys(doc).length !== 4 ||
        !Number.isInteger(doc.bytes) || doc.bytes < 5 || doc.bytes > limit ||
        (doc.folderId !== null && !folders.has(doc.folderId))) throw Error("Invalid document");
    docs.add(doc.id);
    title(doc.name);
    bytes += doc.bytes;
  }
  if (bytes > quota || Object.keys(data).length !== 3) throw Error("Invalid library index");
}
async function privateWrite(destination, data) {
  const file = await open(destination, "wx", 0o600);
  try {
    try { await file.writeFile(data); await file.sync(); } finally { await file.close(); }
  } catch (error) { await remove(destination); throw error; }
}
async function remove(path) { await unlink(path).catch(error => { if (error.code !== "ENOENT") throw error; }); }
async function readBounded(path, max) {
  const before = await lstat(path);
  if (!before.isFile() || before.size > max || before.isSymbolicLink()) throw Error("Not a supported regular file");
  const handle = await open(path, fs.O_RDONLY | (fs.O_NOFOLLOW ?? 0) | (fs.O_NONBLOCK ?? 0));
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.ino !== before.ino || stats.dev !== before.dev || stats.size !== before.size) throw Error("File changed");
    const bytes = Buffer.alloc(stats.size + 1);
    let used = 0;
    while (used < bytes.length) {
      const { bytesRead } = await handle.read(bytes, used, bytes.length - used, used);
      if (!bytesRead) break;
      used += bytesRead;
    }
    const after = await handle.stat();
    if (used !== stats.size || after.size !== stats.size || after.mtimeMs !== stats.mtimeMs) throw Error("File changed");
    return bytes.subarray(0, used);
  } finally { await handle.close(); }
}
export function createLibrary(directory) {
  const root = resolve(directory);
  const index = join(root, "index.json");
  const fileFor = id => join(root, id + ".pdf");
  let current;
  let tail = Promise.resolve();
  async function load() {
    await mkdir(root, { recursive: true, mode: 0o700 });
    if (!(await lstat(root)).isDirectory()) throw Error("Invalid library directory");
    if (current) return;
    let data;
    try { data = JSON.parse((await readBounded(index, 256 * 1024)).toString("utf8")); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      data = { version: 1, folders: [], documents: [] };
    }
    check(data);
    const owned = new Set();
    for (const doc of data.documents) {
      const file = await lstat(fileFor(doc.id));
      if (!file.isFile() || file.size !== doc.bytes) throw Error("Invalid library copy");
      owned.add(doc.id);
    }
    for (const name of await readdir(root)) {
      const id = name.endsWith(".pdf") ? name.slice(0, -4) : null;
      if ((id && idPattern.test(id) && !owned.has(id)) ||
          (name.endsWith(".index-tmp") && idPattern.test(name.slice(0, -10)))) await remove(join(root, name));
    }
    current = data;
  }
  async function save(next) {
    check(next);
    const temporary = join(root, randomUUID() + ".index-tmp");
    try {
      await privateWrite(temporary, JSON.stringify(next));
      await rename(temporary, index);
      current = next;
    } finally { await remove(temporary); }
  }
  function serial(work) {
    const operation = tail.then(async () => { await load(); return work(); });
    tail = operation.catch(() => {});
    return operation;
  }
  return {
    list: () => serial(() => structuredClone(current)),
    folder: name => serial(async () => {
      name = title(name.trim());
      if (current.folders.some(folder => folder.name.toLowerCase() === name.toLowerCase())) throw Error("Folder already exists");
      await save({ ...current, folders: [...current.folders, { name, id: randomUUID() }] });
      return structuredClone(current);
    }),
    move: (id, folderId) => serial(async () => {
      if (!current.documents.some(doc => doc.id === id) ||
          (folderId !== null && !current.folders.some(folder => folder.id === folderId))) throw Error("Unknown file or folder");
      await save({ ...current, documents: current.documents.map(doc => doc.id === id ? { ...doc, folderId } : doc) });
      return structuredClone(current);
    }),
    import: paths => serial(async () => {
      if (!Array.isArray(paths) || !paths.length || paths.length > 8) throw Error("Import between 1 and 8 PDFs at a time");
      const documents = [...current.documents];
      const created = [];
      let bytes = documents.reduce((sum, doc) => sum + doc.bytes, 0);
      try {
        for (const path of paths) {
          if (typeof path !== "string" || !isAbsolute(path) || (process.platform === "win32" && !/^[a-z]:[\\/]/i.test(path))) {
            throw Error("Only native local paths are supported");
          }
          const name = title(basename(path));
          if (!name.toLowerCase().endsWith(".pdf") || documents.length >= 256) throw Error("The library accepts up to 256 PDFs");
          const data = await readBounded(path, limit);
          if (data.subarray(0, 5).toString("ascii") !== "%PDF-" || bytes + data.length > quota) throw Error("Invalid PDF header or library quota exceeded");
          const id = randomUUID();
          await privateWrite(fileFor(id), data);
          created.push(fileFor(id));
          documents.push({ id, name, bytes: data.length, folderId: null });
          bytes += data.length;
        }
        await save({ ...current, documents });
      } catch (error) {
        await Promise.all(created.map(remove));
        throw error;
      }
      return structuredClone(current);
    })
  };
}
