import{readFile,writeFile}from'node:fs/promises';import assert from'node:assert/strict';
let t=await readFile('release-candidates/note-preflight-evidence-20261010/test/selection-primary-http.test.mjs','utf8');
t=t.replace("['primary','strict','missingFlags','unknown','epoch','source','fence','missingProof','proofMissing','guardIncomplete','nativeEffect']","['refreshed','missingProof','owner','revision','callbacksZero','registrationReturn','generation','scope','source','unknown']").replace('SDK selection primary getter ','SDK selection actual callback refresh ');
const setupStart=t.indexOf(' let native='),setupEnd=t.indexOf(' const bridge={');assert.ok(setupStart>0&&setupEnd>setupStart);
t=t.slice(0,setupStart)+` let native=structuredClone(inputs[scenario==='unknown'?'primaryGetterUnknown':'callbackRefreshedSelection']),terminal=false,after=0;const commands=[],receipts=[];
 if(!['refreshed','unknown'].includes(scenario)){
  for(const data of [native.data,...native.selectionSamples.map(s=>s.selection),native]){if(scenario==='missingProof'){delete data.callbackRefreshEvidence;continue;}const proof=Object.values(data.callbackRefreshEvidence)[0];if(scenario==='owner')proof.ownerId='foreign';if(scenario==='revision')proof.editorRevision++;if(scenario==='callbacksZero')proof.editorCallbacks=0;if(scenario==='registrationReturn')proof.mixerRegistrationReturned=false;if(scenario==='generation')proof.generation=0;if(scenario==='scope')proof.scopeEpoch=-1;if(scenario==='source')proof.source='FABRICATED';}
  for(const sample of native.selectionSamples){const frame=JSON.parse(sample.frameContext);frame[1]=sample.selection;sample.frameContext=JSON.stringify(frame);sample.context=createHash('sha256').update(sample.frameContext).digest('hex');}
 }
`+t.slice(setupEnd);
t=t.replace("assert.equal(command.primaryFreshness,'stableGetters');","assert.equal(command.primaryFreshness,'stableGetters');assert.equal(command.callbackRefresh,'ifMissing');");
const assertionStart=t.indexOf("  if(['primary','strict'].includes(scenario))"),assertionEnd=t.indexOf('  assert.equal(after,0);');assert.ok(assertionStart>0&&assertionEnd>assertionStart);
t=t.slice(0,assertionStart)+`  if(scenario==='refreshed'){assert.equal(result.verified,true,JSON.stringify(result));assert.equal(result.primaryTrackId,'tracks-id-0');assert.deepEqual(result.editorTrackIds,['tracks-id-0']);assert.equal(native.callbackRefreshMode,'ifMissing');assert.ok(Object.values(native.data.callbackRefreshEvidence).every(p=>p.source==='PUBLIC_SELECTION_CALLBACK_REBIND'&&p.editorCallbacks>0&&p.mixerCallbacks>0&&p.ready));}
  else{assert.equal(result.verified,false);assert.equal(result.executionUnknown,true);assert.equal(result.executed,null);}
`+t.slice(assertionEnd);
t=t.replaceAll('selection-primary-http-','selection-callback-refresh-http-').replaceAll('selection-primary-production-service','selection-callback-refresh-production-service');
await writeFile('release-candidates/note-preflight-evidence-20261010/test/selection-callback-refresh-http.test.mjs',t,{flag:'wx'});console.log('SELECTION_CALLBACK_REFRESH_HTTP_TEST_CREATED cases=40');
