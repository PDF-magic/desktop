import { createHash } from "node:crypto";
import { link, lstat, mkdtemp, open, realpath, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { basename, dirname, extname, isAbsolute, join } from "node:path";

const markdownSize = 64 * 1024;
const pdfSize = 16 * 1024 * 1024;

export async function readChosenProse(filename) {
  if (!isAbsolute(filename) || !/\.m(?:d|arkdown)$/i.test(extname(filename)))
    throw new Error("Choose a Markdown file");
  const first = await lstat(filename);
  if (!first.isFile() || first.size > markdownSize) throw new Error("Markdown must be a small regular file");
  const file = await open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const opened = await file.stat();
    if (!opened.isFile() || opened.ino !== first.ino || opened.dev !== first.dev ||
        opened.size < 1 || opened.size > markdownSize) throw new Error("Markdown file changed");
    const data = Buffer.alloc(opened.size + 1);
    const { bytesRead } = await file.read(data,0,data.length,0);
    if (bytesRead !== opened.size) throw new Error("Markdown file changed");
    const last = await file.stat();
    if (last.size !== opened.size || last.mtimeMs !== opened.mtimeMs || last.ctimeMs !== opened.ctimeMs)
      throw new Error("Markdown file changed");
    const text = new TextDecoder("utf-8",{fatal:true}).decode(data.subarray(0,bytesRead));
    // Narrow pilot, not general Markdown imports. Do not pass raw link or asset syntax.
    if (!text.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\[\]<>\\]|(?:[a-z][a-z0-9+.-]*:\/\/)|(?:^|\s)www\./iu.test(text))
      throw new Error("Only plain prose and simple Markdown formatting are accepted");
    return text;
  } finally { await file.close(); }
}

export function verifyPdf(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20 || bytes.length > pdfSize ||
      !/^%PDF-\d\.\d[\r\n]/.test(bytes.subarray(0,10).toString("ascii")) ||
      !/%%EOF\s*$/.test(bytes.subarray(-64).toString("ascii"))) throw new Error("Invalid output");
  return { size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
}

export async function saveChosenPdf(filename, bytes) {
  const metadata = verifyPdf(bytes);
  if (!isAbsolute(filename) || extname(filename).toLowerCase() !== ".pdf")
    throw new Error("Choose a PDF save location");
  const parent = await realpath(dirname(filename));
  const scratch = await mkdtemp(join(parent,".pdf-magic-export-"));
  try {
    const staging = join(scratch,"output.pdf");
    const file = await open(staging,"wx",0o600);
    try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
    // Hard linking is atomic and fails when a concurrent file or symlink occupies the name.
    // No overwrite, or fallback to weaker semantics on unsupported filesystems.
    await link(staging,join(parent,basename(filename)));
    return metadata;
  } finally { await rm(scratch,{recursive:true,force:true}); }
}

