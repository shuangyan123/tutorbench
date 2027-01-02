import { readFile, writeFile, realpath, stat } from "node:fs/promises";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildHistoricalShadow, verifyHistoricalShadow } from "../research/history-shadow.js";

function check(condition: unknown): asserts condition {
  if(!condition) throw new Error("D02 historical evidence rejected.");
}
async function assertOutsideRepository(path: string): Promise<void> {
  // Restrict new private outputs to explicit out-of-checkout custody. Existing
  // source and bundle are read-only; never create a directory or overwrite.
  let dir=await realpath(dirname(resolve(path)));
  for(;;){
    let git=false;
    try {await stat(join(dir,".git"));git=true;} catch(e){
      if((e as NodeJS.ErrnoException).code!=="ENOENT") throw e;
    }
    check(!git);
    const parent=dirname(dir);
    if(parent===dir) return;
    dir=parent;
  }
}

export const historicalImportHelp = `Private, offline D02 historical replay (research only).
Usage:
  tutorbench history-import build --source <manifest.json> --source-sha256 <trusted SHA-256> --output <new shadow.json>
  tutorbench history-import verify --source <manifest.json> --source-sha256 <trusted SHA-256> --bundle <shadow.json>

The independently checked source digest is required every time. Outputs must
live outside every Git checkout. No Tutor, Judge, network, automatic retry,
or formal admission. Do not share the private source or bundle publicly.`;

export async function runHistoryImport(args: readonly string[]): Promise<void> {
  if(args.length===1 && args[0]==="--help"){console.log(historicalImportHelp);return;}
  const mode=args[0];
  check(mode==="build" || mode==="verify");
  const outFlag=mode==="build"?"--output":"--bundle";
  const allowed=new Set(["--source","--source-sha256",outFlag]);
  const flags=new Map<string,string>();
  check(args.length===7);
  for(let i=1;i<args.length;i+=2){
    const key=args[i], val=args[i+1];
    check(key!==undefined && allowed.has(key) && !flags.has(key) && val!==undefined && val.trim() && !val.startsWith("--"));
    flags.set(key,val);
  }
  check(flags.size===allowed.size);
  const bytes=await readFile(flags.get("--source")!);
  const trusted=flags.get("--source-sha256")!;
  if(mode==="build"){
    const result=await buildHistoricalShadow(bytes,trusted);
    const path=flags.get("--output")!;
    await assertOutsideRepository(path);
    await writeFile(path,JSON.stringify(result,null,2)+"\n",{encoding:"utf8",flag:"wx",mode:0o600});
    console.log("D02 INTERNAL_RESEARCH_ONLY: shadow built.");
  }else{
    const candidate=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await readFile(flags.get("--bundle")!)));
    await verifyHistoricalShadow(bytes,trusted,candidate);
    console.log("D02 INTERNAL_RESEARCH_ONLY: source and projection verified.");
  }
}
export async function runHistoryImportSafely(args: readonly string[]): Promise<void> {
  try {await runHistoryImport(args);} catch {
    console.error("D02 historical evidence rejected.");
    process.exitCode=1;
  }
}
if(process.argv[1] && resolve(process.argv[1])===resolve(fileURLToPath(import.meta.url))){
  await runHistoryImportSafely(process.argv.slice(2));
}
