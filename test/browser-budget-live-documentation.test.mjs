import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {requireLiveDocumentationInputs,renderLiveDocumentation,writeBackedDocumentation} from '../scripts/browser-budget-live-documentation-core.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),build='a'.repeat(64),sha=b=>createHash('sha256').update(b).digest('hex');
function inputs(){
 const candidate={buildId:build,archiveSha256:'b'.repeat(64),nodeTests:356,javaTestClasses:Array(27).fill('fixture')},release={...candidate,localBuildEvidence:'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'},health={bitwigConnected:true,buildMatches:true,pendingCommands:0,state:{buildId:build,extensionInstanceId:id(1),projectName:'New 1',pendingCommands:0}};
 const common={buildId:build,extensionInstanceId:id(1)};
 const search=(offset,end)=>({arguments:{query:'',offset,limit:1024-offset},clientDurationMs:16000,result:{success:true,verified:true,atomic:false,resultSetIdentityVerified:false,budgetIsSoft:true,budgetMs:15000,elapsedMs:offset===0?15001:50,requestedRange:{offset,limit:1024-offset},inspectedRange:{offset,endExclusive:end},scannedEntries:end-offset,unavailableEntries:0,namesRead:end-offset,totalEntries:8,results:Array.from({length:end-offset},(_,i)=>({index:offset+i,name:'Device '+(offset+i)})),nextOffset:end<8?end:null,requestedRangeComplete:end===8,complete:false,timeBudgetExhausted:end<8}});
 const browser={...common,status:'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS',phase:'COMPLETE',ownedTrackId:id(5),projectRootId:id(4),ownedTrackRemoved:true,baselineRestored:true,browserClosed:true,baselineTransport:{playing:false,position:0},fullGoalComplete:false,sessions:[{ownSessionTerminated:true,unresolvedRequests:0}],searches:[search(0,4),search(4,8)],independentNameChecks:[0,7].map(index=>({index,name:'Device '+index,result:{success:true,verified:true,inspectedRange:{offset:index,endExclusive:index+1},results:[{index,name:'Device '+index}],totalEntries:8}}))};
 const snapshot={...common,status:'BROWSER_BUDGET_SNAPSHOT_CURRENT_NATIVE_READONLY_SCOPE_PASS',dawMutations:0,transportPages:2,projectIdentity:{project:'New 1',projectRootId:id(4)},sessionLifecycle:{ownSessionTerminated:true,unresolvedRequests:0}};
 const protocol={...common,status:'BROWSER_BUDGET_CURRENT_NATIVE_PROTOCOL_FILE_AUDIT_SCOPE_PASS',actualProtocolHttpChecks:2,dawCommands:0,checks:['INVALID_JSON','MCP_SESSION_REQUIRED'].map((code,i)=>({code,requestId:id(i+2),audit:{timestamp:'2026-10-06T00:00:00.000Z',requestId:id(i+2),tool:'mcp_protocol',error:code,executed:false,verified:false,durationMs:1}}))};
 const deployment={...common,pid:123,status:'CURRENT_RELEASE_INSTALLED_AND_HTTP_INDEPENDENTLY_VERIFIED',installedHashVerified:true,backupHashVerified:true,processIdentityVerified:true,loadedCandidateVerified:true},http={...common,status:'CURRENT_RELEASE_REAL_HTTP_MCP_VERIFIED',toolCount:72,resourceCount:2,statusResourceRead:true},security={...common,status:'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED',actualHttpChecks:14,optionalAuthFixtureChecks:6},listener={...common,listenerAddress:'127.0.0.1',processIdentityVerified:true};
 return{release,candidate,health,browser,snapshot,protocol,deployment,http,security,listener};
}
test('live documentation accepts matching actual-scope evidence and retains honest historical limitations',()=>{
 const p=inputs(),identity=requireLiveDocumentationInputs(p),doc=renderLiveDocumentation({identity,timestamp:'2026-10-06T00:00:00Z',baselineTransport:p.browser.baselineTransport});assert.equal(identity.coverage.scannedEntries,8);assert.match(doc,/51 Abschnitten und 729/);assert.match(doc,/Keine neue native EQ-\/Clip-\/elf-Smoke-Abnahme/);assert.match(doc,/Gesamtabschluss bleibt unbewiesen/);assert.match(doc,/historische Referenz/);assert.match(doc,/tatsächlich gelesen/i);
});
test('documentation rejects historical reports and stale native identities before write planning',()=>{
 for(const key of ['snapshot','protocol','browser','deployment','http','security','listener']){const p=inputs();p[key].buildId='c'.repeat(64);assert.throws(()=>requireLiveDocumentationInputs(p));}
 for(const key of ['snapshot','protocol','browser']){const p=inputs();p[key].extensionInstanceId=id(99);assert.throws(()=>requireLiveDocumentationInputs(p));}
});
test('documentation rejects false cleanup, independent names, unresolved sessions and absent real budget measurement',()=>{
 for(const change of [p=>p.browser.ownedTrackRemoved=false,p=>p.browser.browserClosed=false,p=>p.browser.baselineRestored=false,p=>p.browser.independentNameChecks[1].name='Changed',p=>p.browser.sessions[0].unresolvedRequests=1,p=>p.browser.searches[0].result.elapsedMs=20,p=>p.browser.phase='SEARCHED']){const p=inputs();change(p);assert.throws(()=>requireLiveDocumentationInputs(p));}
});
test('documentation refuses unsafe audit payloads, duplicate correlations and missing HTTP/runtime checks',()=>{
 for(const change of [p=>p.protocol.checks[0].audit.headers={private:'payload'},p=>p.protocol.checks[1].requestId=p.protocol.checks[0].requestId,p=>p.protocol.checks[0].audit.executed=true,p=>p.deployment.processIdentityVerified=false,p=>p.http.toolCount=62,p=>p.security.actualHttpChecks=0,p=>p.listener.listenerAddress='0.0.0.0',p=>p.snapshot.projectIdentity.projectRootId=id(99),p=>p.candidate.nodeTests=355]){const p=inputs();change(p);assert.throws(()=>requireLiveDocumentationInputs(p));}
});
function files(){const data=new Map([['current',Buffer.from('original user note')]]),events=[];const io={sha,read:async p=>data.has(p)?Buffer.from(data.get(p)):null,writeExclusive:async(p,b)=>{assert.ok(!data.has(p));events.push(['exclusive',p]);data.set(p,Buffer.from(b));},replace:async(p,b)=>{assert.ok(data.has(p));events.push(['replace',p]);data.set(p,Buffer.from(b));}};return{data,events,io};}
test('all document originals are preserved and independently read before any overwrite',async()=>{
 const f=files();f.data.set('vault',Buffer.from('old vault'));const targets=['current','vault','additional'].map(path=>({path,bytes:Buffer.from('new note')}));const r=await writeBackedDocumentation({targets,backupDirectory:'backup',io:f.io});assert.equal(r.backups.length,2);assert.equal(r.artifacts.length,3);assert.deepEqual(f.events.slice(0,2),[['exclusive','backup/0.bak'],['exclusive','backup/1.bak']]);assert.equal(f.data.get('backup/0.bak').toString(),'original user note');assert.equal(f.data.get('backup/1.bak').toString(),'old vault');assert.ok(r.artifacts.every(e=>e.sha256===sha(Buffer.from('new note'))));
});
test('backup failure prevents current notes or Vault from being overwritten',async()=>{
 const f=files(),io={...f.io,writeExclusive:async()=>{throw Error('disk failure');}};await assert.rejects(writeBackedDocumentation({targets:[{path:'current',bytes:Buffer.from('new')}],backupDirectory:'backup',io}));assert.equal(f.data.get('current').toString(),'original user note');assert.equal(f.events.length,0);
});
test('concurrent user edit during backup aborts before the first document replacement',async()=>{
 const f=files(),old=f.io.writeExclusive;f.io.writeExclusive=async(p,b)=>{await old(p,b);f.data.set('current',Buffer.from('user update'));};await assert.rejects(writeBackedDocumentation({targets:[{path:'current',bytes:Buffer.from('new')}],backupDirectory:'backup',io:f.io}));assert.equal(f.data.get('current').toString(),'user update');assert.equal(f.events.filter(e=>e[0]==='replace').length,0);
});
test('a false document readback never yields a verified artifact',async()=>{
 const f=files(),old=f.io.replace;f.io.replace=async(p,b)=>old(p,Buffer.from('corrupt'));await assert.rejects(writeBackedDocumentation({targets:[{path:'current',bytes:Buffer.from('new')}],backupDirectory:'backup',io:f.io}));assert.equal(f.data.get('backup/0.bak').toString(),'original user note');
});
test('real local filesystem preserves UTF8 originals and reads updated documents after Windows-compatible rename',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'bitwig-docs-local-')),backupDirectory=join(directory,'backup');await mkdir(backupDirectory);const current=join(directory,'current.md'),additional=join(directory,'additional.md'),original=Buffer.from('Benutzernotiz: äöü\r\nErhalten.\r\n'),next=Buffer.from('Geprüfte lokale Fixture\n');await writeFile(current,original,{flag:'wx'});
 const io={sha,read:async p=>readFile(p).catch(e=>{if(e.code==='ENOENT')return null;throw e;}),writeExclusive:(p,b)=>writeFile(p,b,{flag:'wx'}),replace:async(p,b)=>{await writeFile(p+'.tmp',b,{flag:'wx'});await rename(p+'.tmp',p);}};
 const result=await writeBackedDocumentation({targets:[current,additional].map(path=>({path,bytes:next})),backupDirectory,io});assert.equal(result.backups.length,1);assert.deepEqual(await readFile(result.backups[0].backup),original);assert.deepEqual(await readFile(current),next);assert.deepEqual(await readFile(additional),next);assert.equal(result.artifacts[0].sha256,sha(await readFile(current)));
});
