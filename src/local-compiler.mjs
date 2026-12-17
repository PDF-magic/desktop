import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { mkdtemp, mkdir, open, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { tmpdir } from "node:os";
import { verifyPdf } from "./compile-choice.mjs";

const spec = JSON.parse(await readFile(new URL("./compiler-snapshot.json", import.meta.url), "utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const bootstrap = `
import runpy, sys
def deny_io(event, args):
    if event.startswith("socket.") or event in ("subprocess.Popen", "os.system", "os.posix_spawn", "os.exec"):
        raise RuntimeError("Network and subprocess operations are unavailable for this export")
sys.addaudithook(deny_io)
entry, source, output = sys.argv[1:]
sys.path.insert(0, entry.rsplit("/", 1)[0])
sys.argv=[entry, source, "--output", output]
runpy.run_path(entry, run_name="__main__")
`;

async function readRegular(path, limit, exact = false) {
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const before = await file.stat();
    if (!before.isFile() || before.size > limit || (exact && before.size !== limit))
      throw Error("File bytes do not match the expected bounds");
    const result = Buffer.alloc(before.size + 1);
    const { bytesRead } = await file.read(result,0,result.length,0);
    if (bytesRead !== before.size || (await file.stat()).mtimeMs !== before.mtimeMs) throw Error("File changed");
    return result.subarray(0,bytesRead);
  } finally { await file.close(); }
}

export function makeLocalCompiler({root, interpreter, interpreterSha256} = {}) {
  async function ready() {
    try {
      if (process.platform === "win32" || ![root,interpreter].every(x => typeof x === "string" && isAbsolute(x)) ||
          !/^[0-9a-f]{64}$/.test(interpreterSha256)) return false;
      const bin = await realpath(interpreter);
      if (!(await stat(root)).isDirectory()) return false;
      return hash(await readRegular(bin,64*1024*1024)) === interpreterSha256;
    } catch { return false; }
  }
  async function runLocal(text) {
    if (!await ready()) throw Error("Compiler is not configured");
    const directory = await mkdtemp(join(tmpdir(),"pdf-magic-compile-"));
    try {
      const staged = join(directory,"source");
      for (const [relative,[size,digest]] of Object.entries(spec.files)) {
        const input = join(root,relative), output = join(staged,relative);
        const bytes = await readRegular(input,size,true);
        if (hash(bytes) !== digest) throw Error("Compiler snapshot differs from pinned release");
        await mkdir(dirname(output),{recursive:true,mode:0o700});
        await writeFile(output,bytes,{flag:"wx",mode:0o600});
      }
      const input = join(directory,"document.md"), output = join(directory,"document.pdf");
      await writeFile(input,text,{flag:"wx",mode:0o600});
      await new Promise((resolve,reject)=>{
        const child = spawn(interpreter,["-E","-s","-B","-c",bootstrap,join(staged,"pdfCompiler.py"),input,output],{
          cwd:directory, shell:false, stdio:"ignore",
          env:{HOME:directory,TMPDIR:directory,LANG:"C.UTF-8",PDF_MAGIC_COMPILER_COMMIT_SHA:spec.commit}
        });
        const timeout = setTimeout(()=>child.kill("SIGKILL"),30_000);
        child.once("error",()=>{clearTimeout(timeout);reject(Error("Compiler unavailable"));});
        child.once("close",code=>{clearTimeout(timeout);code===0?resolve():reject(Error("Compiler failed or timed out"));});
      });
      const bytes = await readRegular(output,16*1024*1024);
      verifyPdf(bytes);
      return bytes;
    } finally { await rm(directory,{recursive:true,force:true}); }
  }
  return {ready,runLocal};
}

