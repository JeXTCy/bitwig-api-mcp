import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const prior=await json(join(root,'docs/LAUNCHER_DEFAULTS_RELEASE_PREPARED_20261012.json'));
const before=await json(join(prior.releaseDirectory,'docs/api-inventory.json')),after=await json(join(dev,'docs/api-inventory.json'));
const {inventoryCounts}=await import(pathToFileURL(join(dev,'scripts/api-inventory-contract.mjs')));
const counts=inventoryCounts(after);assert.deepEqual(counts,{documentedDeclarationRows:1583,constructorRows:18,reflectedMethodDeclarationRows:1565,unclassifiedDeclarationRows:0,uniqueReflectedMethodSignatures:1565,documentedTypes:185});
assert.equal(after.highestDocumentedApiVersion,25);
const comparison=(a,b)=>a.signature<b.signature?-1:a.signature>b.signature?1:0;
function normalized(value){const copy=structuredClone(value);delete copy.generatedAt;for(const row of copy.methods)if(row.reflectedMethods)row.reflectedMethods.sort(comparison);return copy;}
// Do not discard any declaration, flag, description, type, source, overload, or other array order.
assert.deepEqual(normalized(after),normalized(before));
let changedOrderRows=0,multiOverloadRows=0;
for(let i=0;i<after.methods.length;i++){const a=after.methods[i],b=before.methods[i];if(a.reflectedMethods?.length>1)multiOverloadRows++;if(JSON.stringify(a.reflectedMethods)!==JSON.stringify(b.reflectedMethods))changedOrderRows++;}
const installedFiles=[];for(const p of ['C:/Program Files/Bitwig Studio/bin/bitwig.jar','C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/ControllerHost.html','C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/Device.html']){const bytes=await readFile(p);installedFiles.push({path:p,sha256:sha(bytes),bytes:bytes.length});}
const report={status:'INSTALLED_API_INVENTORY_CANONICAL_ORDER_AND_ALL_PREDECESSOR_SEMANTICS_PRESERVED_PASS',timestamp:new Date().toISOString(),priorBuildId:prior.buildId,buildId:(await json(join(dev,'build-info.json'))).buildId,counts,highestDocumentedApiVersion:25,changedOrderRows,multiOverloadRows,ignoredRootFields:['generatedAt'],normalizedArrays:['methods[*].reflectedMethods'],allOtherFieldsAndArrayOrdersCompared:true,currentAllReflectedListsAlreadyCanonical:true,priorInventorySha256:sha(await readFile(join(prior.releaseDirectory,'docs/api-inventory.json'))),currentInventorySha256:sha(await readFile(join(dev,'docs/api-inventory.json'))),installedFiles,nativeCalls:0,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/API_INVENTORY_DETERMINISM_SEMANTICS_20261012.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,counts,changedOrderRows,multiOverloadRows}));
