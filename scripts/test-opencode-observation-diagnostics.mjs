import assert from 'node:assert/strict';import{readFile,mkdir,writeFile}from'node:fs/promises';import{spawn}from'node:child_process';import{resolve,dirname}from'node:path';
const runtime=JSON.parse(await readFile('release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json','utf8'));
const manifest=JSON.parse(await readFile('drafts/opencode-observation-diagnostics-20261020/MANIFEST.json','utf8'));
const out=resolve('checks/opencode-observation-diagnostics-20261020');await mkdir(out);
async function run(exe,args){const c=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';c.stdout.on('data',b=>stdout+=b);c.stderr.on('data',b=>stderr+=b);const exit=await new Promise((yes,no)=>{c.once('error',no);c.once('close',yes);});assert.equal(exit,0,stderr);return stdout.trim();}
await run(resolve(dirname(runtime.java),'javac.exe'),['-encoding','UTF-8','-cp',runtime.classpath,'-d',out,...manifest.files.map(f=>f.path),'checks/ObservationQueueDiagnosticsTest.java']);
const result=await run(runtime.java,['-cp',out+';'+runtime.classpath,'de.jextcy.bitwigmcp.ObservationQueueDiagnosticsTest']);
const report={timestamp:new Date().toISOString(),status:'DIAGNOSTIC_JAVA_SHADOW_BUILD_AND_GUARD_REGRESSION_VERIFIED',result,nativeCalls:0,
 installed:false,releaseArchiveBuilt:false,installedExtensionChanged:false,guardCapacity:2048,guardStillFailClosed:true,nativeBurstSizeMeasured:false};
await writeFile('docs/OPENCODE_OBSERVATION_DIAGNOSTICS_TEST_20261020.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
