import assert from 'node:assert/strict';
import {readFile,writeFile,cp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const prep=await json(join(root,'docs/DEBUG_STATE_CANDIDATE_PREPARATION.json')),fixturePath=join(prep.directory,'docs/debug-state-base-contract.json'),fixture=await json(fixturePath),oldInventory=await json(join(prep.baseDirectory,'docs/api-inventory.json')),newInventory=await json(join(prep.directory,'docs/api-inventory.json'));
assert.equal(sha(JSON.stringify(oldInventory)),fixture.inventorySha256);
// Class.getMethods() explicitly guarantees no ordering. Preserve every
// reflected signature and its complete metadata, sorting only that list.
const contract=({generatedAt,...rest})=>({...rest,methods:rest.methods.map(m=>({...m,...(Array.isArray(m.reflectedMethods)?{reflectedMethods:[...m.reflectedMethods].sort((a,b)=>a.signature.localeCompare(b.signature))}:{})}))});
assert.equal(sha(JSON.stringify(contract(newInventory))),sha(JSON.stringify(contract(oldInventory))),'Alle API-Inhalte/Policies nach ausschliesslich Reflektionssortierung gleich');assert.notEqual(newInventory.generatedAt,oldInventory.generatedAt);
await cp(join(prep.directory,'logs/debug-state-build.log'),join(prep.directory,'logs/debug-state-build-first-failed.log'),{errorOnExist:true});
await cp(fixturePath,join(prep.directory,'docs/debug-state-base-contract-before-time-fix.json'),{errorOnExist:true});
fixture.inventoryContractSha256=sha(JSON.stringify(contract(oldInventory)));fixture.inventoryComparisonIgnoresOnly=['generatedAt','reflectedMethods array ordering'];await writeFile(fixturePath,JSON.stringify(fixture,null,2)+'\n');
const path=join(prep.directory,'test/debug-state-http.test.mjs');let test=await readFile(path,'utf8');const previous="assert.equal(sha(JSON.stringify(current.capabilities)),baseline.inventorySha256);",replacement="const {generatedAt,...apiMetadata}=current.capabilities;assert.equal(typeof generatedAt,'string');const apiContract={...apiMetadata,methods:apiMetadata.methods.map(m=>({...m,...(Array.isArray(m.reflectedMethods)?{reflectedMethods:[...m.reflectedMethods].sort((a,b)=>a.signature.localeCompare(b.signature))}:{})}))};assert.equal(sha(JSON.stringify(apiContract)),baseline.inventoryContractSha256);";
assert.equal(test.split(previous).length,2);test=test.replace(previous,replacement);await writeFile(path,test);
const record={timestamp:new Date().toISOString(),status:'DEBUG_CANDIDATE_INVENTORY_METADATA_CONTENT_PARITY_CONFIRMED',ignoredField:'generatedAt',sortedUnorderedCollection:'reflectedMethods',noSignaturesOrMetadataDiscarded:true,officialReference:'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html#getMethods()',allOtherInventoryFieldsEqual:true,baseGeneratedAt:oldInventory.generatedAt,candidateGeneratedAt:newInventory.generatedAt,fixtureSha256:sha(await readFile(fixturePath)),testSha256:sha(await readFile(path)),productionSourceChanged:false,nativeVerified:false};
await writeFile(join(root,'docs/DEBUG_STATE_CANDIDATE_INVENTORY_COMPARISON.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:record.status,ignoredField:record.ignoredField,allOtherInventoryFieldsEqual:true}));
