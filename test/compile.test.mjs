import {test} from "node:test";import assert from "node:assert/strict";import {mkdtemp,writeFile,readFile,symlink,rm} from "node:fs/promises";import {tmpdir} from "node:os";import {join} from "node:path";import {readChosenProse,saveChosenPdf} from "../src/compile-choice.mjs";
test("main-only chosen Markdown input and atomic no-overwrite PDF save",async()=>{
const d=await mkdtemp(join(tmpdir(),"compile-choice-test-"));
try{const md=join(d,"file.md"),alias=join(d,"alias.md"),out=join(d,"test.pdf");const bytes=Buffer.from("%PDF-1.4\nbenign mock content\n%%EOF\n");
await writeFile(md,"# Heading\n\nPlain fixture.");await symlink(md,alias);assert.match(await readChosenProse(md),/^# Heading/);await assert.rejects(readChosenProse(alias));await writeFile(md,"![asset](https://example.org/logo.png)");await assert.rejects(readChosenProse(md),/Only plain prose/);
const results=await Promise.allSettled([saveChosenPdf(out,bytes),saveChosenPdf(out,bytes)]);
assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
assert.equal(results.find(r=>r.status==="rejected").reason.code,"EEXIST");
assert.deepEqual(await readFile(out),bytes);await assert.rejects(saveChosenPdf(join(d,"invalid.pdf"),Buffer.from("not a PDF")),/Invalid output/);
}finally{await rm(d,{force:true,recursive:true});}});

test("chooser workflow holds renderer boundary and does not run without confirmation or confinement",async()=>{
const {makeCompileWorkflow}=await import("../src/compile-workflow.mjs");const d=await mkdtemp(join(tmpdir(),"compile-flow-test-"));const input=join(d,"sensitive-path.md"),dest=join(d,"chosen.pdf");const bytes=Buffer.from("%PDF-1.4\nbenign mock content\n%%EOF\n");let ready=false,save=false,runs=0;
try {await writeFile(input,"# Private fixture");const compile=makeCompileWorkflow({ready:async()=>ready, chooseMarkdown:async()=>input,chooseOutput:async()=>save?dest:null,runLocal:async text=>{runs++;assert.equal(text,"# Private fixture");return bytes;}});
assert.deepEqual(await compile(),{status:"compiler-unavailable"});ready=true;
assert.deepEqual(await compile(),{status:"canceled"});assert.equal(runs,0);save=true;const result=await compile();assert.equal(result.status,"saved");assert.deepEqual(Object.keys(result),["status","size","sha256"]);assert.equal(runs,1);assert.deepEqual(await readFile(dest),bytes);
}finally{await rm(d,{force:true,recursive:true});}});

