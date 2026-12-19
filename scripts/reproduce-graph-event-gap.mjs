import assert from 'node:assert/strict';import{readFile,mkdir,writeFile}from'node:fs/promises';import{spawn}from'node:child_process';import{resolve,dirname}from'node:path';
const runtime=JSON.parse(await readFile('release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json','utf8'));
const out=resolve('checks/graph-event-gap-reproduction-20261020');await mkdir(out);
async function run(exe,args){const c=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';c.stdout.on('data',b=>stdout+=b);c.stderr.on('data',b=>stderr+=b);const exit=await new Promise((yes,no)=>{c.once('error',no);c.once('close',yes);});assert.equal(exit,0,stderr);return stdout.trim();}
await run(resolve(dirname(runtime.java),'javac.exe'),['-encoding','UTF-8','-cp',runtime.classpath,'-d',out,'checks/GraphEventGapReproduction.java']);
const result=await run(runtime.java,['-cp',out+';'+runtime.classpath,'de.jextcy.bitwigmcp.GraphEventGapReproduction']);
const report={timestamp:new Date().toISOString(),status:'CURRENT_CC53B7_GRAPH_2049_PATH_OVERFLOW_OFFLINE_REPRODUCED',result,
 nativeCalls:0,productionSourcesChanged:false,installedExtensionChanged:false,nativeBurstSizeMeasured:false,
 guardStillFailClosed:true,nextStep:'Measure actual observer fanout with bounded offline initializer fixtures before preparing any extension change.'};
await writeFile('docs/OPENCODE_GRAPH_EVENT_GAP_REPRODUCTION_20261020.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
