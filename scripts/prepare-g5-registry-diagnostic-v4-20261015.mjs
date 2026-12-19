import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
let source=await readFile('scripts/native-g5-registry-diagnostic-v3-20261015.mjs','utf8');
const replace=(old,next)=>{assert.equal(source.split(old).length,2,old.slice(0,90));source=source.replace(old,next);};
replace('NATIVE_G5_REGISTRY_DIAGNOSTIC_V3_20261015.json','NATIVE_G5_REGISTRY_DIAGNOSTIC_V4_20261015.json');
replace('G5_REGISTRY_DIAGNOSTIC_V3_BRIDGE_20261015.ndjson','G5_REGISTRY_DIAGNOSTIC_V4_BRIDGE_20261015.ndjson');
replace("assert.equal(prior.unknowns,0);",`const values=await json('docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V3_20261015.json');assert.equal(values.unknown,false);assert.equal(values.extensionInstanceId,prior.extensionInstanceId);assert.equal(values.finalNativeSafety.quarantined,false);assert.equal(prior.unknowns,0);`);
replace("const virtual=await call('bitwig_api_list_handles',{prefix:'browserFilters.'});",`const virtual=values.actions.find(a=>a.name==='bitwig_api_list_handles'&&a.args.prefix==='browserFilters.').result;`);
replace("r.registryCoverage={declaredCount:",`for(const prefix of ['launcherSource.','launcherTarget.','sceneSource.','sceneTarget.','moveOrigin.','moveTarget.','clipBrowser.','trackChainBrowser.','actionSelection.','midi.']){
 const x=await call('bitwig_api_list_handles',{prefix});assert.ok(Array.isArray(x.data));for(const p of x.data){assert.ok(p.startsWith(prefix));assert.equal(all.has(p),false);all.add(p);}byRoot.push({root:prefix.slice(0,-1)+' (virtual)',handles:x.data.length,maxPathLength:x.data.length?Math.max(...x.data.map(p=>p.length)):0,examples:x.data.slice(0,3)});}
 r.reusedValueDiagnostic={path:'docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V3_20261015.json',sha256:sha(await readFile('docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V3_20261015.json')),valuesNotRetried:true};
 r.registryCoverage={declaredCount:`);
replace("await scope();r.grooveSnapshot=await call('bitwig_get_session_snapshot',{prefix:'groove.get',offset:0,limit:256},true);r.monitorModeGetter=await read('cursorTrack.monitorMode');",'await scope();/* Existing independent Groove getter proof and AUTO read preserved in V3; no repeat. */');
replace("r.status='INDEPENDENT_NATIVE_REGISTRY_GROOVE_REVISION_AND_MONITOR_GETTER_DIAGNOSIS_CAPTURED';","r.status=r.registryCoverage.complete?'FULL_NATIVE_INIT_REGISTRY_PARTITION_CAPTURED':'PARTIAL_NATIVE_INIT_REGISTRY_PARTITION_CAPTURED';");
await writeFile('scripts/native-g5-registry-diagnostic-v4-20261015.mjs',source,{flag:'wx'});console.log('V4_METADATA_ONLY_PREPARED_EXISTING_REGISTRY_AND_VALUE_PROOFS_REUSED');
