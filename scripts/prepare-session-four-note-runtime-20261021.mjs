// Offline-only exclusive fork. Never contacts or stops the held host/Bitwig.
import assert from 'node:assert/strict';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {readRuntimeBinding,verifyRuntimeFiles,regularBytes,digest} from '../drafts/launcher-four-note-context-runtime-20261021/execution/files.mjs';
const root=resolve(import.meta.dirname,'..'),old=resolve(root,'drafts/launcher-four-note-context-runtime-20261021'),own=resolve(root,'drafts/launcher-four-note-session-runtime-20261021');
const parentHash='269a919531a50d13eb9a3845cae8e7d1753b3b2cd981e13c2754ca91922bdc4a';
const parent=await readRuntimeBinding(parentHash);await verifyRuntimeFiles(parent,{installed:true});
const fix=resolve(root,'drafts/four-note-session-lifecycle-20261021'),fixBinding=JSON.parse(await readFile(resolve(fix,'OFFLINE_BINDING.v2.json'),'utf8'));
assert.equal(digest(await regularBytes(resolve(fix,'OFFLINE_BINDING.v2.json'))),'d78cbc76930cd143d480841812d2e9b903e1c7e9c98ac8d42054cf4317a0a91e');
for(const f of [...fixBinding.files,...fixBinding.protectedFiles])assert.equal(digest(await regularBytes(f.path)),f.sha256);
const proof=JSON.parse(await readFile(resolve(fix,'FINAL_READBACK.json'),'utf8'));assert.equal(proof.offlineTestsPassed,16);assert.equal(proof.offlineFailures,0);
await mkdir(own);const copied=[];
const replace=text=>text.replaceAll('four-note-context-transition-20261021','four-note-session-transition-20261021')
 .replaceAll('FOUR_NOTE_CONTEXT_NATIVE_20261021','FOUR_NOTE_SESSION_NATIVE_20261021')
 .replaceAll('opencode-four-note-context-20261021','opencode-four-note-session-20261021')
 .replaceAll('MCP TEST Four Notes Context 20261021','MCP TEST Four Notes Sessions 20261021')
 .replaceAll('DIRECT_USER_APPROVED_CONTEXT_RELAY_FOUR_NOTE_TEST_20261021','DIRECT_USER_APPROVED_SESSION_REUSE_FOUR_NOTE_TEST_20261021')
 .replaceAll('FRESH_CONTEXT_FOUR_NOTE_DECISION_REQUIRED','FRESH_SESSION_FOUR_NOTE_DECISION_REQUIRED');
async function write(name,bytes){await writeFile(resolve(own,name),bytes,{flag:'wx'});copied.push({file:name,sha256:digest(Buffer.from(bytes))});}
async function copyMjs(relative){await mkdir(resolve(own,relative),{recursive:true});for(const e of await readdir(resolve(old,relative),{withFileTypes:true})){
 const name=relative+'/'+e.name;if(e.isDirectory()){if(!e.name.startsWith('offline-binding'))await copyMjs(name);}else if(e.name.endsWith('.mjs'))await write(name,replace((await regularBytes(resolve(old,name))).toString('utf8')));
}}
for(const name of['candidate-node.mjs','native-call-contract.mjs','wait-created-track-count.mjs'])await write(name,await regularBytes(resolve(old,name)));
await copyMjs('runtime');await copyMjs('execution');
let policy=(await readFile(resolve(own,'runtime/policy.mjs'),'utf8')).replace("'manualBitwigStart'","'adoptRunningBitwigInstance','allowControlledHeldHostStop','preserveHeldTestTabs'");
policy=policy.replace("'personalProjectActions'","'saveHeldScope','closeHeldTestTab','personalProjectActions'");await writeFile(resolve(own,'runtime/policy.mjs'),policy);
await write('runtime/shared-read-channel.mjs',await regularBytes(resolve(fix,'shared-read-channel.mjs')));
let reader=(await regularBytes(resolve(fix,'public-read-session.mjs'))).toString('utf8').replaceAll("'../launcher-four-note-context-runtime-20261021/runtime/","'./");await writeFile(resolve(own,'runtime/public-read-session.mjs'),reader);
let entry=await readFile(resolve(own,'execution/run-native.mjs'),'utf8');
function change(a,b){assert.equal(entry.split(a).length,2,'ONE_ENTRY_REPLACEMENT_REQUIRED');entry=entry.replace(a,b);}
entry="import {createSharedReadChannel} from '../runtime/shared-read-channel.mjs';\n"+entry;
change('let boundary,phase,sink,server;','let boundary,phase,sink,server,readChannel;');
change("  const readSequence=async requests=>{","  readChannel=createSharedReadChannel();\n  const readSequence=async requests=>{");
change('readNativeLog:()=>readNativeReceiptLog(plan.run.bridgeJournal),record:r=>phase.record(r)','readNativeLog:()=>readNativeReceiptLog(plan.run.bridgeJournal),record:r=>phase.record(r),readChannel');
change('  const native=await readNativeReceiptLog(plan.run.bridgeJournal)',"  assert.equal(readChannel.status().leases,10);assert.equal(readChannel.status().held,false);await readChannel.closeLocal();\n  const native=await readNativeReceiptLog(plan.run.bridgeJournal)");
change(" }catch(e){boundary?.hold();"," }catch(e){boundary?.hold();try{await readChannel?.closeLocal();}catch{}");
change('phaseByteChainVerified:true,','sharedReadChannel:readChannel.status(),expectedMaximumServerSessions:6,phaseByteChainVerified:true,');
await writeFile(resolve(own,'execution/run-native.mjs'),entry);
const projectName='MCP TEST Four Notes Sessions 20261021',directory=resolve(root,'logs/four-note-session-transition-20261021',projectName);
await mkdir(directory,{recursive:true});const targetFile=resolve(directory,projectName+'.bwproject'),baseline=await regularBytes(parent.review.baseline.sourcePreservedFile);
assert.equal(digest(baseline),parent.review.baseline.sha256);await writeFile(targetFile,baseline,{flag:'wx'});
const staging={timestamp:new Date().toISOString(),previousHeldBinding:parentHash,nativeActionsAllowed:false,approvalGranted:false,sourceBaseline:parent.review.baseline.sourcePreservedFile,targetFile,projectName,baselineSha256:digest(baseline),copied,runtimeIncomplete:true,nativeRequests:0,providerRequests:0,agentHostStops:0,bitwigActions:0,extensionInstallations:0};
await writeFile(resolve(own,'STAGING.json'),JSON.stringify(staging,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({newRuntime:own,copied:copied.length,sharedReaderIntegrated:true,existingFilesUnchanged:true,runtimeIncomplete:true,nativeRequests:0,hostStops:0}));
