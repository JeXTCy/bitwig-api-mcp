import assert from 'node:assert/strict';
/** Prove the two legacy contracts differ only by one optional file hash and text. */
export function verifyPresetFileContracts(current,previous){
 assert.equal(current.length,175);assert.equal(previous.length,174);assert.deepEqual(current.filter(t=>!previous.some(p=>p.name===t.name)).map(t=>t.name),['bitwig_find_preset_files']);const changed=[],all=[];
 for(const prior of previous){const actual=current.find(t=>t.name===prior.name);assert.ok(actual,prior.name);if(!['bitwig_insert_device','bitwig_build_production'].includes(prior.name)){assert.deepEqual(actual,prior);all.push(prior.name);continue;}
  const restored=structuredClone(actual);let fields=0;function walk(value){if(!value||typeof value!=='object')return;if(value.properties?.kind?.const==='file'&&Object.hasOwn(value.properties,'expectedSha256')){assert.deepEqual(value.properties.expectedSha256,{type:'string',pattern:'^[a-f0-9]{64}$'});assert.ok(!value.required?.includes('expectedSha256'));delete value.properties.expectedSha256;fields++;}for(const child of Object.values(value))walk(child);}walk(restored.inputSchema);assert.equal(fields,1,prior.name);assert.notEqual(restored.description,prior.description);assert.ok(actual.description.includes('expectedSha256'));restored.description=prior.description;assert.deepEqual(restored,prior);changed.push({name:prior.name,onlyOptionalFileSha256AndDescriptionChanged:true,existingRequiredFieldsPreserved:true});
 }
 assert.equal(all.length,172);return{newTools:['bitwig_find_preset_files'],unchangedPreviousContracts:172,intentionalOptionalContractExtensions:changed,allPreviousRequiredSchemasPreserved:true};
}
