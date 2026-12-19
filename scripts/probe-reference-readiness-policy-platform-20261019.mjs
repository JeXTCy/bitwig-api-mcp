// Reference functions, synthetic probes only. No sockets, processes or DAW calls.
import assert from 'node:assert/strict';
import net from 'node:net';
import childProcess from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(root,'docs/REFERENCE_READINESS_POLICY_PLATFORM_PROBE_20261019.json');
await access(output).then(()=>{throw Error('EVIDENCE_ALREADY_EXISTS');},e=>{if(e.code!=='ENOENT')throw e;});
const digest=b=>createHash('sha256').update(b).digest('hex');
const catalog=JSON.parse(await readFile(resolve(root,'docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json'),'utf8'));
const relevant=['scripts/read-only-smoke.js','index.js','lib/ear-client.js'];
const sources=[];
for(const path of relevant){
 const record=catalog.files.find(f=>f.path===path);assert.ok(record,path);
 const bytes=await readFile(resolve(root,'research/beat-twin',path));assert.equal(digest(bytes),record.sha256);
 sources.push({path,sha256:record.sha256});
}
let networkAttempts=0,processAttempts=0,tableReads=0;
const originalConnect=net.Socket.prototype.connect,originalFetch=globalThis.fetch;
const processMethods=['execFile','execFileSync','exec','execSync','spawn','spawnSync','fork'];
const originals=Object.fromEntries(processMethods.map(k=>[k,childProcess[k]]));
net.Socket.prototype.connect=function(){networkAttempts++;throw Error('Reference probe forbids network');};
globalThis.fetch=async()=>{networkAttempts++;throw Error('Reference probe forbids network');};
for(const key of processMethods)childProcess[key]=()=>{processAttempts++;throw Error('Reference probe forbids subprocesses');};
syncBuiltinESMExports();
let cases,platformCases;
try{
 const smoke=await import('../research/beat-twin/scripts/read-only-smoke.js');
 const bridge=await import('../research/beat-twin/index.js');
 cases=[];
 for(const policy of ['midi_write','audio_capture','transport']){
  const env={BITWIG_MCP_WRITE_POLICY:policy};
  const canonical=bridge.getMcpDiagnostics({env});
  const report=await smoke.diagnoseReadOnlyReadiness({
   env,detectProcess:async()=>({status:'process_running',running:true,platform:'synthetic'}),
   probeController:async()=>({connected:true}),probeControllerProtocol:async()=>({connected:true,scope:'read-only'}),
   probeMcp:async()=>({available:true,scope:'read-only'})
  });
  assert.equal(canonical.mode,'selective-writes');assert.ok(canonical.enabled_policies.includes(policy));
  assert.equal(smoke.hasEnabledWritePolicy(env),policy==='transport');
  assert.equal(report.state,policy==='transport'?'ready_write_policy_enabled':'ready_read_only');
  cases.push({policy,canonicalMode:canonical.mode,canonicalPolicyEnabled:true,
   readinessWriteEnabled:report.layers.write_policy_enabled,readinessState:report.state,
   classificationsAgree:report.layers.write_policy_enabled===true,
   readinessDependenciesEntirelySynthetic:true});
 }
 platformCases=[];
 for(const platform of ['win32','linux']){
  const before=tableReads;
  const result=await smoke.detectBitwigProcess({platform,readProcessTable:async()=>{tableReads++;return '1 init /sbin/init';}});
  assert.equal(result.status,platform==='win32'?'unknown':'process_not_running');
  assert.equal(tableReads-before,platform==='win32'?0:1);
  platformCases.push({platform,status:result.status,reason:result.reason??null,syntheticTableReads:tableReads-before});
 }
 assert.equal(networkAttempts,0);assert.equal(processAttempts,0);
}finally{
 net.Socket.prototype.connect=originalConnect;globalThis.fetch=originalFetch;
 for(const key of processMethods)childProcess[key]=originals[key];syncBuiltinESMExports();
}
const report={timestamp:new Date().toISOString(),status:'REFERENCE_READINESS_POLICY_DRIFT_AND_PLATFORM_BOUNDARY_REPRODUCED_OFFLINE',
 referenceCommit:catalog.commit,sources,policyCases:cases,platformCases,
 sourceObservation:'read-only-smoke.test.js process detection case injects a Linux process table without platform:linux; on Windows default platform returns unknown before that table is read.',
 actualNodePlatform:process.platform,syntheticDiagnosticCases:5,networkAttempts,subprocessAttempts:processAttempts,
 nativeCalls:0,nativeActions:0,productSourcesChanged:false,referenceSourcesChanged:false,
 limitation:'This proves reference diagnostic classification only. No process presence, connection, own-server bug or native stability is inferred.',
 fullGoalComplete:false};
await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,syntheticDiagnosticCases:5,policyMismatches:2,networkAttempts,subprocessAttempts:processAttempts,nativeCalls:0}));
