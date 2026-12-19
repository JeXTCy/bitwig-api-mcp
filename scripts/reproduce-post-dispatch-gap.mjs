import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve,dirname}from'node:path';import{spawn}from'node:child_process';import{createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const c=JSON.parse(await readFile(resolve(root,'drafts/opencode-gap-dispatch-20261020/REVIEW_CANDIDATE.json'),'utf8'));
const runtime=JSON.parse(await readFile(resolve(root,'release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json'),'utf8'));
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';assert.equal(hash(await readFile(installed)),c.archiveSha256);
const out=resolve(root,'checks/post-dispatch-gap-installed-20261020');await mkdir(out);
const rows=[];async function run(exe,args,label){const p=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',x=>stdout+=x);p.stderr.on('data',x=>stderr+=x);const exit=await new Promise((yes,no)=>{p.once('error',no);p.once('close',yes);});rows.push({label,exit,stdout:stdout.trim(),stderr:stderr.trim()});assert.equal(exit,0,stderr+'\n'+stdout);}
const cp=[installed,out,runtime.classpath].join(';');
await run(resolve(dirname(runtime.java),'javac.exe'),['-proc:none','-encoding','UTF-8','-cp',cp,'-d',out,resolve(root,'checks/PostDispatchGapWindowTest.java')],'compile-only-new-fixture');
await run(runtime.java,['-cp',cp,'de.jextcy.bitwigmcp.PostDispatchGapWindowTest'],'installed-archive-pending-gap-reproduction');
const report={timestamp:new Date().toISOString(),status:'INSTALLED_ARCHIVE_POST_DISPATCH_GAP_REPRODUCED_OFFLINE',archiveSha256:c.archiveSha256,originalProductSourcesChanged:false,installedArchiveChanged:false,nativeCalls:0,rows};
await writeFile(resolve(root,'docs/GAP_CANDIDATE_POST_DISPATCH_GAP_REPRODUCTION_20261020.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
