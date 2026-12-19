import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{spawn}from'node:child_process';import{resolve}from'node:path';
const candidate=JSON.parse(await readFile('drafts/opencode-gap-dispatch-20261020/REVIEW_CANDIDATE.json','utf8'));
const runtime=JSON.parse(await readFile('release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json','utf8'));
const cp=[candidate.archive,resolve('checks/gap-dispatch-candidate-20261020-attempt3'),resolve('checks/opencode-observation-diagnostics-20261020'),runtime.classpath].join(';'),results=[];
for(const main of ['GapDispatchPumpTest','ObservationQueueDiagnosticsTest','TrackBankWindowTest','NativeEventsTest','ControllerLifecycleIsolationTest','LaterReadbackTest','CommandEvidenceTest']){
 const c=spawn(runtime.java,['-cp',cp,'de.jextcy.bitwigmcp.'+main],{windowsHide:true,stdio:['ignore','pipe','pipe']});let output='',error='';c.stdout.on('data',b=>output+=b);c.stderr.on('data',b=>error+=b);const exit=await new Promise((yes,no)=>{c.once('error',no);c.once('close',yes);});assert.equal(exit,0,error);assert.ok(output.includes('PASS'));results.push({main,exit,output:output.trim()});
}
const report={timestamp:new Date().toISOString(),status:'BUILT_ARCHIVE_FIRST_ON_CLASSPATH_SEVEN_JAVA_MAINS_PASSED',buildId:candidate.buildId,archiveSha256:candidate.archiveSha256,installed:false,nativeBitwigVerified:false,results};
await writeFile('drafts/opencode-gap-dispatch-20261020/ARCHIVE_TESTED.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
