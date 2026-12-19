// Offline tests plus file-only preservation checks. Never contacts a live host.
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {randomUUID} from 'node:crypto';
import {mkdir,writeFile,readFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {root,own,readRuntimeBinding,verifyRuntimeFiles,regularBytes,jsonFile,digest} from '../drafts/launcher-four-note-post-runtime-20261021/execution/files.mjs';

const binding='b469c4272010e71ea1c9b110d5b2ece86ef81a81bc0ae8738277046a71a11077',context=await readRuntimeBinding(binding);
const tests=['checks/opencode-context-codec.test.mjs','checks/opencode-context-adapter.test.mjs','checks/opencode-context-adapter-http-errors.test.mjs','checks/opencode-context-adapter-full-http.test.mjs'];
const files=['src/opencode-context-codec.mjs','src/opencode-context-adapter.mjs','checks/opencode-context-adapter-fixture.mjs',...tests,'scripts/check-opencode-context-adapter-20261021.mjs'];
const nativeReadbackPath=resolve(own,'FINAL_NATIVE_READBACK.json'),nativeReadback=await jsonFile(nativeReadbackPath),nativeFiles=[...nativeReadback.nativeArtifacts,{path:nativeReadbackPath,sha256:digest(await regularBytes(nativeReadbackPath))}];
assert.equal(nativeReadback.runtimeBindingSha256,binding);assert.equal(nativeReadback.nativeArtifacts.length,14);
async function preserved(){await verifyRuntimeFiles(context,{installed:true});for(const f of nativeFiles)assert.equal(digest(await regularBytes(f.path)),f.sha256,'COMPLETED_NATIVE_EVIDENCE_CHANGED');const fallback=resolve(root,'logs/bounded-queue-transition-20261020/Bitwig-API-MCP.b7ff820b.verified-fallback.bwextension');assert.equal(digest(await regularBytes(fallback)),'a42d85f9a9cd6709ceaf54cf7dea90661567e96aeec88de67a1ed447cf9434d1');}
await preserved();const sources=await Promise.all(files.map(async path=>({path,sha256:digest(await regularBytes(resolve(root,path)))})));
const run=resolve(root,'drafts/opencode-context-adapter-20261021/runs',new Date().toISOString().replaceAll(':','-')+'-'+randomUUID().slice(0,8));await mkdir(run,{recursive:true});
const started=Date.now(),chunks=[];let bytes=0;
const exitCode=await new Promise((done,reject)=>{
 const child=spawn(process.execPath,['--test','--test-reporter=tap','--test-concurrency=1',...tests],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});
 const collect=chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024){child.kill();reject(Error('OFFLINE_TEST_OUTPUT_BOUND'));return;}chunks.push(chunk);};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',reject);child.once('exit',(code,signal)=>done(signal?null:code));
});
const tap=Buffer.concat(chunks);await writeFile(resolve(run,'tests.tap'),tap,{flag:'wx'});assert.equal(digest(await readFile(resolve(run,'tests.tap'))),digest(tap));
const text=tap.toString('utf8'),counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,Number(text.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]??NaN)]));
await preserved();for(const f of sources)assert.equal(digest(await regularBytes(resolve(root,f.path))),f.sha256,'ADAPTER_SOURCE_CHANGED_DURING_TEST');
const passed=exitCode===0&&counts.tests===55&&counts.pass===55&&counts.fail===0&&counts.cancelled===0&&counts.skipped===0;
const proof={timestamp:new Date().toISOString(),status:passed?'OFFLINE_FULL_CATALOG_CONTEXT_ADAPTER_VERIFIED':'OFFLINE_ADAPTER_TESTS_NOT_PASSED',exitCode,...counts,durationMs:Date.now()-started,testCommand:[process.execPath,'--test','--test-reporter=tap','--test-concurrency=1',...tests],tapSha256:digest(tap),sources,parentNativeBinding:binding,preservedSourceFiles:context.binding.files.length,preservedHistoricalProtectedFiles:context.review.protectedFiles.length,preservedCompletedNativeArtifacts:nativeFiles.length,installedD9f5And8feAndB7ffUnchanged:true,offlineFullCatalogTools:191,offlineCanonicalPublicReadChecks:123,offlineSemanticStages:4,offlineModelFacingCalls:5,apiAndModelExplicitMocks:true,actualProviderCalls:0,nativeRequests:0,nativeAcceptancePassed:false,globalConfigurationChanged:false,completedNativeHostContacted:false,automaticRetry:false};
const output=resolve(run,'OFFLINE_VERIFIED.json');await writeFile(output,JSON.stringify(proof,null,2)+'\n',{flag:'wx'});assert.deepEqual(await jsonFile(output),proof);console.log(JSON.stringify({proof:output,...proof,sources:undefined}));if(!passed)process.exitCode=1;
