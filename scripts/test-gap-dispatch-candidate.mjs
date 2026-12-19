import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawn}from'node:child_process';import{resolve,dirname}from'node:path';
const runtime=JSON.parse(await readFile('release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json','utf8'));
const manifest=JSON.parse(await readFile('drafts/opencode-gap-dispatch-20261020/MANIFEST.json','utf8'));
const suffix=process.argv[2]??'';assert.ok(['','-attempt2','-attempt3'].includes(suffix));
const out=resolve('checks/gap-dispatch-candidate-20261020'+suffix);await mkdir(out);const rows=[];
async function run(exe,args,label){const c=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';c.stdout.on('data',b=>stdout+=b);c.stderr.on('data',b=>stderr+=b);const exit=await new Promise((yes,no)=>{c.once('error',no);c.once('close',yes);});rows.push({label,exit,stdout:stdout.trim(),stderr:stderr.trim()});assert.equal(exit,0,stderr+'\n'+stdout);return stdout;}
let error;
try{
 const compiler=resolve(dirname(runtime.java),'javac.exe');
 // First compile the same test alone against the original production classes.
 const original=resolve(out,'original-test');await mkdir(original);
 await run(compiler,['-proc:none','-encoding','UTF-8','-cp',runtime.classpath,'-d',original,'checks/GapDispatchPumpTest.java'],'compile-original-reproducer');
 await run(runtime.java,['-cp',original+';'+runtime.classpath,'de.jextcy.bitwigmcp.GapDispatchPumpTest','--original-baseline'],'original-pump-reproduces-dispatch-in-gap');
 await run(compiler,['-proc:none','-encoding','UTF-8','-cp',runtime.classpath,'-d',out,...manifest.files.map(f=>f.path),'checks/GapDispatchPumpTest.java'],'compile-candidate');
 await run(runtime.java,['-cp',out+';'+runtime.classpath,'de.jextcy.bitwigmcp.GapDispatchPumpTest'],'candidate-pump-regressions');
 for(const main of ['TrackBankWindowTest','NativeEventsTest','ControllerLifecycleIsolationTest','LaterReadbackTest','CommandEvidenceTest'])await run(runtime.java,['-cp',out+';'+runtime.classpath,'de.jextcy.bitwigmcp.'+main],main);
}catch(e){error=e;}
await writeFile('docs/OPENCODE_GAP_DISPATCH_OFFLINE_TEST_20261020'+suffix+'.json',JSON.stringify({timestamp:new Date().toISOString(),status:error?'OFFLINE_CANDIDATE_FAILED':'OFFLINE_GAP_DISPATCH_CANDIDATE_VERIFIED',nativeCalls:0,installed:false,rows},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:error?'OFFLINE_CANDIDATE_FAILED':'OFFLINE_GAP_DISPATCH_CANDIDATE_VERIFIED',rows}));if(error)process.exitCode=1;
