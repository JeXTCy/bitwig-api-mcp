// Project-local offline test evidence. Never clears a native/DAW hold.
import {readFile,open,mkdir,lstat,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {canonicalLocalFile,stableLocalFileDigest,fileIdentity} from '../release-candidates/note-preflight-evidence-20261010/src/local-file-evidence.mjs';
const repository=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const fail=code=>{throw Error(code);},digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const inside=(base,path)=>{const r=relative(base,path);return r!==''&&r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r);};
const json=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
const maxFile=16*1024*1024,maxLog=64*1024*1024;
async function directory(path){const full=resolve(path);if(!inside(repository,full))fail('OFFLINE_EVIDENCE_PATH_OUTSIDE_PROJECT');await canonicalLocalFile(full);if(!(await lstat(full)).isDirectory())fail('OFFLINE_EVIDENCE_DIRECTORY_INVALID');return full;}
function localPath(base,path,{artifact=false,test=false}={}){
 if(typeof path!=='string'||path.includes('\\')||path.includes(':')||path.includes('\0')||path.split('/').some(p=>!p||p==='.'||p==='..')||isAbsolute(path))fail('OFFLINE_EVIDENCE_RELATIVE_PATH_INVALID');
 if(artifact&&(!path.startsWith('docs/')||!path.endsWith('.json')||/\.(?:local|config)\.json$/i.test(path)))fail('OFFLINE_EVIDENCE_ARTIFACT_PATH_INVALID');
 if(test&&(!path.startsWith('test/')||!path.endsWith('.test.mjs')))fail('OFFLINE_EVIDENCE_TEST_PATH_INVALID');
 const full=resolve(base,path);if(!inside(base,full))fail('OFFLINE_EVIDENCE_PATH_OUTSIDE_WORKSPACE');return full;
}
async function bytes(path,limit=maxFile,expected){
 const checked=await stableLocalFileDigest(path,{maxBytes:limit,expectedSha256:expected});let file;
 try{file=await open(path,'r');const before=fileIdentity(await file.stat({bigint:true}));const data=await file.readFile();if(hash(data)!==checked.sha256||before!==fileIdentity(await file.stat({bigint:true})))fail('OFFLINE_EVIDENCE_SOURCE_CHANGED');return data;}finally{await file?.close();}
}
async function exclusive(path,data){let f;try{f=await open(path,'wx');await f.writeFile(data);await f.sync();}finally{await f?.close();}if(hash(await bytes(path,Math.max(maxLog,data.length)))!==hash(data))fail('OFFLINE_EVIDENCE_COPY_UNCONFIRMED');}
export function parseOfflineSpecFailureLog(buffer){
 const text=buffer.toString('utf8');if(Buffer.byteLength(text)>maxLog)fail('OFFLINE_EVIDENCE_LOG_LIMIT');
 const count=key=>{const rows=[...text.matchAll(new RegExp('^(?:ℹ|#)\\s+'+key+' (\\d+)\\r?$','gm'))];if(rows.length!==1)fail('OFFLINE_EVIDENCE_TERMINAL_SUMMARY_INVALID');return Number(rows[0][1]);};
 const counts=Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(k=>[k,count(k)]));
 if(Object.values(counts).some(n=>!Number.isSafeInteger(n)||n<0)||counts.tests!==counts.pass+counts.fail+counts.cancelled+counts.skipped||counts.cancelled!==0)fail('OFFLINE_EVIDENCE_TERMINAL_SUMMARY_INVALID');
 const failed=[...new Set([...text.matchAll(/^✖ ([^\r\n]{1,512}) \([0-9.]+ms\)\r?$/gm)].map(m=>m[1]))];if(failed.length!==counts.fail)fail('OFFLINE_EVIDENCE_FAILURE_COUNT_MISMATCH');
 const builds=[];for(const line of text.split(/\r?\n/)){if(!line.startsWith('{'))continue;try{const value=JSON.parse(line);if(digest(value.buildId))builds.push(value.buildId);}catch{}}
 if(!builds.length||new Set(builds).size!==1)fail('OFFLINE_EVIDENCE_LOG_BUILD_ID_MISSING_OR_MIXED');
 return{counts,failedCases:failed,buildId:builds[0]};
}
export function knownOfflineFailureArtifacts(name){
 let m=/^full export production SDK (stateful|stateless) (track|selection) ([A-Za-z][A-Za-z0-9]{0,63})$/.exec(name);
 if(m)return['docs/note-export-attempt-'+m.slice(1).join('-')+'.json'];
 m=/^SDK rooted scale (stateful|stateless) (track|selection) ([A-Za-z][A-Za-z0-9]{0,63})$/.exec(name);
 return m?['docs/rooted-scale-attempt-'+m.slice(1).join('-')+'.json']:null;
}
async function checkedPlan(plan){
 if(!plan||plan.mode!=='offline'||!digest(plan.buildId)||!digest(plan.logSha256)||typeof plan.workspace!=='string'||typeof plan.vaultDirectory!=='string'||typeof plan.logPath!=='string')fail('OFFLINE_EVIDENCE_PLAN_INVALID');
 const workspace=await directory(plan.workspace),vault=await directory(plan.vaultDirectory);
 if(inside(workspace,vault)||workspace===vault)fail('OFFLINE_EVIDENCE_VAULT_INSIDE_WORKSPACE');
 // Sealed candidates are never used as writable test workspaces.
 try{await lstat(join(workspace,'MANIFEST.json'));fail('OFFLINE_EVIDENCE_FROZEN_WORKSPACE');}catch(e){if(e.code!=='ENOENT')throw e;}
 const meta=json(await bytes(join(workspace,'build-info.json'),65536));if(meta.buildId!==plan.buildId)fail('OFFLINE_EVIDENCE_WORKSPACE_BUILD_CHANGED');
 const log=resolve(plan.logPath);if(!inside(repository,log))fail('OFFLINE_EVIDENCE_LOG_OUTSIDE_PROJECT');
 const logBytes=await bytes(log,maxLog,plan.logSha256),parsed=parseOfflineSpecFailureLog(logBytes);if(parsed.buildId!==plan.buildId)fail('OFFLINE_EVIDENCE_LOG_BUILD_MISMATCH');
 if(parsed.counts.fail>10000)fail('OFFLINE_EVIDENCE_FAILURE_LIMIT');
 if(plan.extraMappings!==undefined&&!Array.isArray(plan.extraMappings))fail('OFFLINE_EVIDENCE_MAPPING_INVALID');
 const extra=new Map();for(const entry of plan.extraMappings??[]){if(!entry||typeof entry.name!=='string'||extra.has(entry.name)||entry.name.length>512||entry.paths!==undefined&&!Array.isArray(entry.paths)||(!Array.isArray(entry.paths)&&entry.logOnly!==true)||entry.logOnly===true&&entry.paths?.length)fail('OFFLINE_EVIDENCE_MAPPING_INVALID');const paths=entry.paths??[];if(paths.length>8||paths.length===0&&entry.logOnly!==true)fail('OFFLINE_EVIDENCE_MAPPING_INVALID');for(const path of paths)localPath(workspace,path,{artifact:true});extra.set(entry.name,paths);}
 return{workspace,vault,log,logBytes,parsed,extra};
}
/** Preserve current bytes only. Filesystem snapshots do not authenticate which
 * process/test produced them, nor recover previously overwritten originals. */
export async function preserveOfflineFailure(plan){
 const p=await checkedPlan(plan);if(p.parsed.counts.fail===0)return{status:'NO_FAILED_CASES',captureCreated:false,nativeScopeReleaseGranted:false};
 const id=plan.attemptId??randomUUID();if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))fail('OFFLINE_EVIDENCE_ATTEMPT_ID_INVALID');
 const attempt=join(p.vault,id);await mkdir(attempt); // Exclusive directory, no overwrite/retry.
 const manifest={formatVersion:1,status:'CAPTURE_RESERVED',buildId:plan.buildId,workspace:p.workspace,attemptId:id,counts:p.parsed.counts,files:[],failedCases:[],captureComplete:false,nativeScopeReleaseGranted:false,originalFailureRecovered:false,testOutputCausationVerified:false,atomicFilesystemSnapshot:false};
 await exclusive(join(attempt,'reservation.json'),Buffer.from(JSON.stringify({attemptId:id,buildId:plan.buildId,failedCaseCount:p.parsed.counts.fail,nativeScopeReleaseGranted:false})+'\n'));
 const captured=new Map();let totalBytes=0;
 async function copy(source,name){const data=source===p.log?p.logBytes:await bytes(source),destination=join(attempt,name);if(totalBytes+data.length>256*1024*1024)fail('OFFLINE_EVIDENCE_TOTAL_LIMIT');await exclusive(destination,data);totalBytes+=data.length;const record={path:destination,sha256:hash(data),bytes:data.length,sourceRelativeToRepository:relative(repository,source).replaceAll('\\','/')};manifest.files.push(record);return record;}
 await copy(p.log,'runner.log');let n=0;
 for(const name of p.parsed.failedCases){const paths=p.extra.has(name)?p.extra.get(name):knownOfflineFailureArtifacts(name),row={name,artifacts:[],state:paths?'PENDING':'MAPPING_REQUIRED'};
  if(paths)try{for(const path of paths){const source=localPath(p.workspace,path,{artifact:true});let record=captured.get(source);if(!record){record=await copy(source,String(n++).padStart(4,'0')+'.json');captured.set(source,record);}row.artifacts.push(record.path);}row.state=paths.length?'CURRENT_BYTES_PRESERVED':'DECLARED_LOG_ONLY';}catch{row.state='ARTIFACT_UNCONFIRMED';}
  manifest.failedCases.push(row);
 }
 manifest.captureComplete=manifest.failedCases.every(c=>['CURRENT_BYTES_PRESERVED','DECLARED_LOG_ONLY'].includes(c.state));manifest.status=manifest.captureComplete?'FAILED_OFFLINE_CASE_BYTES_PRESERVED':'FAILED_OFFLINE_CAPTURE_INCOMPLETE';
 const manifestPath=join(attempt,'manifest.json');await exclusive(manifestPath,Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
 return{status:manifest.status,manifestPath,manifestSha256:hash(await bytes(manifestPath)),captureCreated:true,captureComplete:manifest.captureComplete,failedCases:manifest.failedCases.length,preservedCaseFiles:captured.size,nativeScopeReleaseGranted:false,originalFailureRecovered:false,testOutputCausationVerified:false};
}
export async function verifyOfflineFailureCapture({manifestPath,manifestSha256}){
 if(!digest(manifestSha256)||!inside(repository,resolve(manifestPath)))fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');
 const manifest=json(await bytes(resolve(manifestPath),maxFile,manifestSha256));if(manifest.formatVersion!==1||manifest.captureComplete!==true||manifest.status!=='FAILED_OFFLINE_CASE_BYTES_PRESERVED'||manifest.nativeScopeReleaseGranted!==false||manifest.originalFailureRecovered!==false)fail('OFFLINE_EVIDENCE_CAPTURE_INCOMPLETE');
 const folder=resolve(manifestPath,'..');if(!Array.isArray(manifest.files)||manifest.files.length<1||!Array.isArray(manifest.failedCases)||manifest.failedCases.length!==manifest.counts?.fail||manifest.testOutputCausationVerified!==false)fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');
 const files=new Set();for(const file of manifest.files){if(!inside(folder,resolve(file.path))||!digest(file.sha256)||files.has(file.path))fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');const data=await bytes(file.path,maxLog,file.sha256);if(data.length!==file.bytes)fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');files.add(file.path);}
 const names=new Set();for(const c of manifest.failedCases){if(typeof c.name!=='string'||names.has(c.name)||!Array.isArray(c.artifacts))fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');if(c.state==='CURRENT_BYTES_PRESERVED'){if(c.artifacts.length<1||c.artifacts.length>8)fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');}else if(c.state!=='DECLARED_LOG_ONLY'||c.artifacts.length!==0)fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');names.add(c.name);for(const path of c.artifacts)if(!files.has(path)||path===join(folder,'runner.log'))fail('OFFLINE_EVIDENCE_MANIFEST_INVALID');}
 return{failureBytesVerified:true,failedCases:manifest.failedCases.length,nativeScopeReleaseGranted:false,originalFailureRecovered:false,testOutputCausationVerified:false};
}
/** Narrow caller-reviewed Node test entry. No shell command, npm or native app.
 * Tests remain trusted project code; this is not a sandbox for their contents. */
export async function runGuardedOfflineRepeat(plan){
 if(plan.offlineTestSourceReviewed!==true||!Array.isArray(plan.tests)||plan.tests.length<1||plan.tests.length>512)fail('OFFLINE_EVIDENCE_REVIEWED_TESTS_REQUIRED');
 const p=await checkedPlan(plan),tests=[];
 for(const t of plan.tests){if(!t||!digest(t.sha256))fail('OFFLINE_EVIDENCE_TEST_BINDING_INVALID');const path=localPath(p.workspace,t.path,{test:true});if(tests.includes(path))fail('OFFLINE_EVIDENCE_DUPLICATE_TEST');await bytes(path,maxFile,t.sha256);tests.push(path);}
 const capture=await preserveOfflineFailure(plan);if(!capture.captureComplete)fail('OFFLINE_EVIDENCE_CAPTURE_INCOMPLETE');await verifyOfflineFailureCapture(capture);
 for(let i=0;i<tests.length;i++)await bytes(tests[i],maxFile,plan.tests[i].sha256);
 if(json(await bytes(join(p.workspace,'build-info.json'),65536)).buildId!==plan.buildId)fail('OFFLINE_EVIDENCE_WORKSPACE_BUILD_CHANGED');
 const folder=resolve(capture.manifestPath,'..'),logPath=join(folder,'next-run.log'),log=await open(logPath,'wx');let child;
 try{await log.writeFile(JSON.stringify({buildId:plan.buildId,priorCaptureSha256:capture.manifestSha256})+'\n');await log.sync();
  await exclusive(join(folder,'next-run-reserved.json'),Buffer.from(JSON.stringify({buildId:plan.buildId,tests:plan.tests,priorCaptureSha256:capture.manifestSha256,nodeOnly:true,nativeScopeReleaseGranted:false})+'\n'));
  const environment={...process.env,FORCE_COLOR:'0'};
  // A nested Node runner must not impersonate its parent's test worker.
  delete environment.NODE_TEST_CONTEXT;
  child=spawn(process.execPath,['--test','--test-concurrency=4','--test-reporter=spec',...tests],{cwd:p.workspace,windowsHide:true,stdio:['ignore',log.fd,log.fd],env:environment});
  const terminal=await new Promise((accept,reject)=>{child.once('error',()=>reject(Error('OFFLINE_EVIDENCE_NODE_START_UNCONFIRMED')));child.once('close',(exitCode,signal)=>accept({exitCode,signal}));});await log.sync();
  let summary=null,summaryErrorCode=null;
  try{summary=parseOfflineSpecFailureLog(await bytes(logPath,maxLog));if(summary.buildId!==plan.buildId||summary.counts.tests<1||terminal.signal!==null||!Number.isInteger(terminal.exitCode)||(terminal.exitCode===0)!==(summary.counts.fail===0))fail('OFFLINE_EVIDENCE_NEXT_SUMMARY_EXIT_MISMATCH');}
  catch(error){summary=null;const code=error.code??error.message;summaryErrorCode=/^[A-Z][A-Z0-9_]{0,95}$/.test(code??'')?code:'OFFLINE_EVIDENCE_NEXT_SUMMARY_UNCONFIRMED';}
  const summaryVerified=summary!==null;
  await exclusive(join(folder,'next-run-terminal.json'),Buffer.from(JSON.stringify({...terminal,nodeStarted:true,summaryVerified,summary,summaryErrorCode,nativeScopeReleaseGranted:false})+'\n'));
  return{capture,...terminal,nodeStarted:true,summaryVerified,summary,summaryErrorCode,logPath,nativeScopeReleaseGranted:false};
 }finally{await log.close();}
}
