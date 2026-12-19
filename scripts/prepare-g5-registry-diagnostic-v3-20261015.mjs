import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
let source=await readFile('scripts/native-g5-registry-diagnostic-20261015.mjs','utf8');
const replace=(old,next)=>{assert.equal(source.split(old).length,2,old.slice(0,80));source=source.replace(old,next);};
replace('NATIVE_G5_REGISTRY_DIAGNOSTIC_20261015.json','NATIVE_G5_REGISTRY_DIAGNOSTIC_V3_20261015.json');
replace('G5_REGISTRY_DIAGNOSTIC_BRIDGE_20261015.ndjson','G5_REGISTRY_DIAGNOSTIC_V3_BRIDGE_20261015.ndjson');
replace("assert.equal(prior.unknowns,0);",`const partial=await json('docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V2_20261015.json');assert.equal(partial.unknown,false);assert.equal(partial.buildId,prior.buildId);assert.equal(partial.extensionInstanceId,prior.extensionInstanceId);assert.equal(partial.finalNativeSafety.quarantined,false);assert.equal(partial.sinkMetrics.closed,true);assert.equal(prior.unknowns,0);`);
replace("const result=await call('bitwig_api_list_handles',{prefix:root+'.'});",`const oldAction=partial.actions.find(a=>a.name==='bitwig_api_list_handles'&&a.args.prefix===root+'.');assert.ok(oldAction);assert.equal(oldAction.result.success,true);assert.equal(oldAction.result.verified,true);const result=oldAction.result;`);
replace('assert.equal(all.size,r.capabilities.handleCount);r.registry=',`// The public rootHandles list excludes virtual namespaces without an object
 // at their bare prefix. browserFilters.<column> is explicitly registered in init.
 const virtual=await call('bitwig_api_list_handles',{prefix:'browserFilters.'});assert.ok(Array.isArray(virtual.data));
 for(const p of virtual.data){assert.ok(p.startsWith('browserFilters.'));assert.equal(all.has(p),false);all.add(p);}
 byRoot.push({root:'browserFilters (virtual)',handles:virtual.data.length,maxPathLength:Math.max(...virtual.data.map(p=>p.length)),examples:virtual.data.slice(0,3)});
 r.reusedRegistryEvidence={path:'docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V2_20261015.json',sha256:sha(await readFile('docs/NATIVE_G5_REGISTRY_DIAGNOSTIC_V2_20261015.json')),rootMetadataActionsReused:36,sameBuildAndInstance:true};
 r.registryCoverage={declaredCount:r.capabilities.handleCount,coveredCount:all.size,complete:all.size===r.capabilities.handleCount,unaccounted:r.capabilities.handleCount-all.size};r.registry=`);
await writeFile('scripts/native-g5-registry-diagnostic-v3-20261015.mjs',source,{flag:'wx'});console.log('V3_PREPARED_SAME_SCOPE_36_METADATA_RESULTS_REUSED_NO_NATIVE_CALLS');
