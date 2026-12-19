import assert from 'node:assert/strict';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireNativeCandidate(release,candidate,health){
 assert.equal(release.localBuildEvidence,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json','Browser-/Audit-Kandidat nicht ausgewählt');
 assert.equal(release.buildId,candidate.buildId,'Release nicht an Kandidaten gebunden');
 assert.equal(release.archiveSha256,candidate.archiveSha256,'Archiv nicht an Kandidaten gebunden');
 assert.equal(health.bitwigConnected,true,'Native Extension nicht verbunden');assert.equal(health.buildMatches,true,'HTTP-/Native-Build unterschiedlich');
 assert.equal(health.state?.buildId,candidate.buildId,'Geladener nativer Kandidat nicht bestätigt');
 assert.ok(uuid.test(health.state?.extensionInstanceId||''),'Native Instanz nicht identifizierbar');
 assert.equal(health.state.projectName,'New 1','Freigegebenes Testprojekt nicht aktiv');
 assert.equal(health.pendingCommands,0,'Warteschlange nicht leer');assert.equal(health.state.pendingCommands,0,'Native Warteschlange nicht leer');
 return {buildId:candidate.buildId,extensionInstanceId:health.state.extensionInstanceId};
}
export function requireSnapshotPage(result,{prefix,offset,limit,identity}){
 assert.equal(result.executed,false);assert.equal(result.atomic,false);assert.equal(result.selectionChanged,false);assert.equal(result.bankPagingChanged,false);assert.deepEqual(result.projectIdentity,identity);
 const c=result.coverage;assert.equal(c.prefix,prefix);assert.equal(c.offset,offset);assert.equal(c.limit,limit);assert.equal(c.completeProjectState,false);assert.equal(c.crossPageAtomic,false);
 const targets=result.entries.map(e=>e.target);assert.deepEqual(targets,[...targets].sort());assert.equal(new Set(targets).size,targets.length);
 assert.equal(c.returnedEntries,result.entries.length);assert.equal(c.valuesRead,Object.keys(result.data).length);assert.equal(c.returnedEntries,c.valuesRead+c.failedValues+c.unavailableTargets);
 for(const e of result.entries){if(e.verified){assert.equal(e.state,'OBSERVED_VALUE_READ');assert.deepEqual(e.sample,result.data[e.target]);assert.ok(e.observedRevision>0);}else{assert.equal(result.data[e.target],undefined);assert.ok(e.error?.code);assert.ok(['VALUE_NOT_VERIFIED','TARGET_NOT_PRESENT'].includes(e.state));}}
 assert.equal(result.success,c.failedValues===0);assert.equal(result.verified,c.failedValues===0);if(c.failedValues>0)assert.equal(result.error?.code,'SNAPSHOT_INCOMPLETE');
 return targets;
}
export function requireProtocolAuditRow(row,requestId,code){
 const allowed=new Set(['timestamp','requestId','tool','state','executed','verified','error','durationMs','targetHash','apiCallHash','previous','requested','actual']);
 assert.ok(Object.keys(row).every(k=>allowed.has(k)),'Unerlaubtes Feld im Dateiaudit');
 assert.ok(Object.values(row).every(v=>v===null||typeof v==='boolean'||typeof v==='string'||(typeof v==='number'&&Number.isFinite(v))),'Strukturelle oder nicht endliche Auditdaten');
 assert.equal(row.requestId,requestId);assert.ok(uuid.test(row.requestId));assert.equal(row.tool,'mcp_protocol');assert.equal(row.error,code);assert.equal(row.executed,false);assert.equal(row.verified,false);
 assert.equal(typeof row.timestamp,'string');assert.ok(Number.isFinite(Date.parse(row.timestamp)));
 for(const k of ['previous','requested','actual'])if(Object.hasOwn(row,k))assert.ok(typeof row[k]==='boolean'||(typeof row[k]==='number'&&Number.isFinite(row[k])));
 for(const k of ['targetHash','apiCallHash'])if(Object.hasOwn(row,k))assert.match(row[k],/^[a-f0-9]{64}$/);
 if(Object.hasOwn(row,'state'))assert.match(row.state,/^[A-Z][A-Z0-9_]{0,95}$/);
 if(Object.hasOwn(row,'durationMs'))assert.ok(Number.isFinite(row.durationMs)&&row.durationMs>=0);
}
export async function verifyProtocolAudit({release,candidate,health,post,readAuditRows}){
 const before=await health();const native=requireNativeCandidate(release,candidate,before),checks=[];
 for(const request of [{label:'malformed_json',body:'{',code:'INVALID_JSON'},{label:'missing_session',body:JSON.stringify({jsonrpc:'2.0',id:'own-private-protocol-fixture',method:'tools/list'}),code:'MCP_SESSION_REQUIRED'}]){
  const response=await post(request.body);assert.equal(response.status,400);const result=response.body?.error?.data;
  assert.equal(result?.error?.code,request.code);assert.equal(result.executed,false);assert.equal(result.verified,false);assert.equal(result.auditError,undefined);assert.ok(uuid.test(result.requestId));
  const rows=await readAuditRows(result.requestId);assert.equal(rows.length,1,'Protokoll-Auditzeile nicht eindeutig gespeichert');const row=rows[0];
  requireProtocolAuditRow(row,result.requestId,request.code);assert.ok(!JSON.stringify(row).includes('own-private-protocol-fixture'));
  checks.push({label:request.label,httpStatus:response.status,code:request.code,executed:false,verified:false,requestId:result.requestId,audit:row,auditStored:true});
 }
 const after=await health();requireNativeCandidate(release,candidate,after);assert.equal(after.state.extensionInstanceId,native.extensionInstanceId);assert.equal(after.state.projectName,before.state.projectName);
 return {status:'BROWSER_BUDGET_CURRENT_NATIVE_PROTOCOL_FILE_AUDIT_SCOPE_PASS',...native,actualProtocolHttpChecks:checks.length,checks,before,after,dawCommands:0,dawMutations:0,ownSessionsCreated:0,fullGoalComplete:false,sessionLimitIntentionallyNotSaturated:true,scope:'Zwei tatsächliche abgewiesene HTTP-Anfragen und zugehörige sichere Dateiauditzeilen am passenden geladenen Kandidaten. Keine vollständige Logging-/Sicherheitsabnahme und keine Sättigung fremd geteilter Sitzungsgrenzen.'};
}
export function requireBrowserAcceptance(proof,buildId,extensionInstanceId){
 assert.equal(proof.status,'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS');assert.equal(proof.buildId,buildId);assert.equal(proof.extensionInstanceId,extensionInstanceId);
 assert.ok(uuid.test(proof.ownedTrackId||''));assert.equal(proof.ownedTrackRemoved,true);assert.equal(proof.baselineRestored,true);assert.equal(proof.browserClosed,true);
 assert.ok(Array.isArray(proof.searches)&&proof.searches.length>1);let next=0,total,exhaustions=0;const indices=[],names=new Map();
 for(const search of proof.searches){const {arguments:args,result:r}=search;
  assert.equal(args.query,'');assert.equal(args.offset,next);assert.equal(args.limit,1024-next);assert.equal(r.success,true);assert.equal(r.verified,true);assert.equal(r.atomic,false);assert.equal(r.resultSetIdentityVerified,false);assert.equal(r.budgetIsSoft,true);assert.equal(r.budgetMs,15000);
  assert.equal(r.requestedRange.offset,next);assert.equal(r.requestedRange.limit,args.limit);assert.equal(r.inspectedRange.offset,next);assert.equal(r.inspectedRange.endExclusive,next+r.scannedEntries);assert.ok(r.scannedEntries>0);assert.equal(r.unavailableEntries,0);assert.equal(r.namesRead,r.scannedEntries);assert.equal(r.results.length,r.scannedEntries);
  if(total===undefined)total=r.totalEntries;assert.equal(r.totalEntries,total);assert.ok(Number.isSafeInteger(total)&&total>=0);assert.ok(r.inspectedRange.endExclusive<=Math.min(1024,total));
  for(let i=0;i<r.results.length;i++){assert.equal(r.results[i].index,next+i);assert.equal(typeof r.results[i].name,'string');indices.push(next+i);names.set(next+i,r.results[i].name);}
  next=r.inspectedRange.endExclusive;assert.equal(r.nextOffset,next<total?next:null);assert.equal(r.requestedRangeComplete,next===Math.min(1024,total));assert.equal(r.complete,r.requestedRangeComplete&&args.offset===0&&next===total);
  assert.ok(Number.isFinite(r.elapsedMs)&&r.elapsedMs>=0);
  if(r.timeBudgetExhausted){exhaustions++;assert.equal(r.requestedRangeComplete,false);assert.ok(r.elapsedMs>=r.budgetMs);}
  assert.ok(Number.isFinite(search.clientDurationMs)&&search.clientDurationMs>=0&&search.clientDurationMs<60000,'Native Antwort nicht vor dem SDK-Timeout bestätigt');
 }
 assert.equal(proof.searches[0].arguments.limit,1024);assert.equal(next,Math.min(1024,total));assert.ok(exhaustions>0,'Native Budget-Unterbrechung nicht tatsächlich geprüft');assert.equal(new Set(indices).size,indices.length);
 assert.ok(proof.independentNameChecks.length>=2);assert.ok(new Set(proof.independentNameChecks.map(c=>c.index)).size>=2);
 for(const check of proof.independentNameChecks){const r=check.result;assert.ok(indices.includes(check.index));assert.equal(check.name,names.get(check.index));assert.equal(r.success,true);assert.equal(r.verified,true);assert.equal(r.inspectedRange.offset,check.index);assert.equal(r.inspectedRange.endExclusive,check.index+1);assert.deepEqual(r.results,[{index:check.index,name:check.name}]);assert.equal(r.totalEntries,total);}
 return {scannedEntries:indices.length,totalEntries:total,nativeBudgetExhaustions:exhaustions,completeGlobalCatalog:next===total};
}
