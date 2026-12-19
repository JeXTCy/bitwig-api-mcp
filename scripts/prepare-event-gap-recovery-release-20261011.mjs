import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const run=promisify(execFile),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const base=await json('docs/PRODUCTION_BEFORE_EVENT_GAP_CURRENT_RELEASE_20261011.json'),cp=await json('docs/EVENT_GAP_RECOVERY_CHECKPOINT_20261011.json'),dir=base.releaseDirectory;
assert.equal(cp.nodeTests,617);assert.equal(cp.javaNames.length,47);assert.equal(sha(await readFile(base.extensionDestination)),base.archiveSha256);
async function newest(prefix){const paths=[];for(const e of await readdir(join(dir,'build'),{withFileTypes:true}))if(e.isDirectory()&&e.name.startsWith(prefix)){const p=join(dir,'build',e.name);paths.push({p,time:(await stat(p)).birthtimeMs});}paths.sort((a,b)=>b.time-a.time);return paths[0].p;}
const jdk='C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/java.exe',bitwig='C:/Program Files/Bitwig Studio/bin';
async function reproduction(classes,tests){
 const classpath=[resolve('checks/event-gap-recovery-20261011/before'),classes,tests,join(bitwig,'bitwig.jar'),join(bitwig,'libs.jar'),bitwig].join(';');
 try{const r=await run(jdk,['-cp',classpath,'de.jextcy.bitwigmcp.EventGapRecoveryReproduction'],{windowsHide:true});return{exitCode:0,observation:JSON.parse(r.stdout.trim()),assertionFailed:false};}
 catch(e){assert.equal(e.code,1);return{exitCode:e.code,observation:JSON.parse(e.stdout.trim()),assertionFailed:/Native-event gap must reseed/.test(e.stderr)};}
}
const before=await reproduction(join(dir,'build/classes-9cfd272a9b7f49f6a451ae1690cf1865'),join(dir,'build/test-42d6a25e396247e686e4068a1e9eae4f'));
const after=await reproduction(await newest('classes-'),await newest('test-'));
assert.equal(before.assertionFailed,true);assert.equal(before.observation.transportBaselineReseeded,false);assert.equal(after.exitCode,0);assert.equal(after.observation.transportBaselineReseeded,true);
const log=await readFile(cp.buildLog,'utf8');assert.match(log,/actual Java pump reseeds unchanged transport and clip baselines/);assert.match(log,/pass 617/);assert.match(log,/fail 0/);
const proof={timestamp:new Date().toISOString(),status:'ACTUAL_JAVA_PUMP_GAP_RECOVERY_RED_GREEN_AND_HTTP_SSE_REGRESSION_PASS',beforeBuildId:base.buildId,afterBuildId:cp.buildId,before,after,
 transportAndClipHttpRegressionPassed:true,buildLog:cp.buildLog,buildLogSha256:cp.buildLogSha256,scope:'Actual Extension pump, TCP Bridge and HTTP SSE with public API interface fixtures; no live DAW commands.',nativeVerified:false,fullGoalComplete:false};
await writeFile('docs/EVENT_GAP_RECOVERY_REPRODUCTION_20261011.json',JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
const source=await json(join(dir,'docs/SOURCE_VERIFICATION.json'));assert.equal(source.buildId,cp.buildId);
const manifest={...base,preparedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),previousBuildId:base.buildId,buildId:cp.buildId,
 releasePurpose:'RESEED_VALUE_AND_SELECTION_BASELINES_AFTER_ALL_NATIVE_EVENT_GAPS',archiveSha256:cp.archiveSha256,archiveBytes:cp.archiveBytes,
 immutableCheckpoint:cp.checkpointArchive,nodeTests:cp.nodeTests,sourceFilesPlusLock:source.filesPlusDependencyLock,
 candidateEvidence:'docs/EVENT_GAP_RECOVERY_CHECKPOINT_20261011.json',automatedBuildLog:cp.buildLog,automatedBuildLogSha256:cp.buildLogSha256,
 installationEvidence:null,installationScope:'NOT_INSTALLED',nativeVerified:false,loadedInBitwig:false,fullGoalComplete:false,
 expectedInstalledBeforeSha256:base.archiveSha256,fallbackArchive:base.immutableCheckpoint,fallbackArchiveSha256:base.archiveSha256,
 cliLifecycleVerificationEvidence:null,predecessorCliLifecycleVerificationEvidence:base.cliLifecycleVerificationEvidence,
 nativeAcceptanceInherited:false,eventGapRegressionEvidence:'docs/EVENT_GAP_RECOVERY_REPRODUCTION_20261011.json'};
manifest.requiredDocuments=[];for(const e of base.requiredDocuments){const b=await readFile(e.path);manifest.requiredDocuments.push({...e,sha256:sha(b),bytes:b.length});}
manifest.capabilityMatrixInventorySha256=sha(await readFile(join(dir,'docs/api-inventory.json')));
for(const e of manifest.capabilityMatrixGeneratorHashes)e.sha256=sha(await readFile(join(dir,e.path)));
await writeFile('docs/EVENT_GAP_RECOVERY_RELEASE_20261011.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,buildId:cp.buildId,nodeTests:cp.nodeTests,installed:false,nativeVerified:false}));
