import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve,dirname}from'node:path';import{spawn}from'node:child_process';import{createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'drafts/bounded-observation-queue-review-20261020'),hash=b=>createHash('sha256').update(b).digest('hex');
const plan=JSON.parse(await readFile(resolve(dir,'PROPOSAL.json'),'utf8')),runtime=JSON.parse(await readFile(resolve(root,'release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json'),'utf8'));
assert.equal(hash(await readFile(plan.path)),plan.sha256);
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension',before=hash(await readFile(installed));
const out=resolve(dir,'classes2');await mkdir(out);const cp=[out,installed,runtime.classpath].join(';'),rows=[];
async function run(exe,args,label){const p=spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',x=>stdout+=x);p.stderr.on('data',x=>stderr+=x);const exit=await new Promise((yes,no)=>{p.once('error',no);p.once('close',yes);});rows.push({label,exit,stdout:stdout.trim(),stderr:stderr.trim()});assert.equal(exit,0,stderr+'\n'+stdout);}
const oldEventTest=await readFile(resolve(root,'release-candidates/note-preflight-evidence-20261010/extension/src/test/java/de/jextcy/bitwigmcp/NativeEventsTest.java'),'utf8');
const newEventTest=oldEventTest.replace('i<2050','i<Graph.EVENT_PATH_CAPACITY+2').replace('graph.changed.size()==2048','graph.changed.size()==Graph.EVENT_PATH_CAPACITY');assert.notEqual(newEventTest,oldEventTest);
const eventTestPath=resolve(dir,'NativeEventsTest.java');await writeFile(eventTestPath,newEventTest,{flag:'wx'});
const oldPumpTest=await readFile(resolve(root,'checks/GapDispatchPumpTest.java'),'utf8'),newPumpTest=oldPumpTest.replace('i<2049','i<Graph.EVENT_PATH_CAPACITY+1');assert.notEqual(newPumpTest,oldPumpTest);
const pumpTestPath=resolve(dir,'GapDispatchPumpTest.java');await writeFile(pumpTestPath,newPumpTest,{flag:'wx'});
await writeFile(resolve(dir,'INITIAL_TEST_FAILURE.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'OLD_FIXED_CAPACITY_TEST_EXPECTATION_REJECTED_NEW_PROPOSAL',failedMain:'NativeEventsTest',reason:'Original fixture expects 2050 distinct paths to overflow a 2048 queue. Proposal capacity differs; adapt only threshold to the actual bounded constant, retain all original assertions and production sources.',originalEventTestSha256:hash(oldEventTest),adaptedEventTestSha256:hash(newEventTest),originalPumpTestSha256:hash(oldPumpTest),adaptedPumpTestSha256:hash(newPumpTest),firstPartialClassesPreserved:true},null,2)+'\n',{flag:'wx'});
await run(resolve(dirname(runtime.java),'javac.exe'),['-proc:none','-encoding','UTF-8','-cp',cp,'-d',out,plan.path,resolve(root,'checks/BoundedObservationQueueReviewTest.java'),eventTestPath,pumpTestPath],'compile-new-graph-and-threshold-aware-fixtures');
let error;
try{for(const name of ['BoundedObservationQueueReviewTest','TrackBankWindowTest','NativeEventsTest','GapDispatchPumpTest','ControllerLifecycleIsolationTest','LaterReadbackTest','CommandEvidenceTest'])await run(runtime.java,['-cp',cp,'de.jextcy.bitwigmcp.'+name],name);}catch(e){error=e;}
assert.equal(hash(await readFile(installed)),before);
const status=error?'BOUNDED_CAPACITY_REVIEW_OFFLINE_FAILED':'BOUNDED_CAPACITY_REVIEW_OFFLINE_PASSED';
await writeFile(resolve(dir,'OFFLINE_TESTED.json'),JSON.stringify({timestamp:new Date().toISOString(),status,installed:false,installedArchiveUnchanged:true,nativeBitwigVerified:false,rows},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status,rows}));if(error)process.exitCode=1;
