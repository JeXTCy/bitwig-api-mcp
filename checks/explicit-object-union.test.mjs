import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
import{AjvJsonSchemaValidator}from'@modelcontextprotocol/sdk/validation/ajv';import{explicitObjectUnion}from'../src/explicit-object-union.mjs';
const catalog=JSON.parse(await readFile(new URL('../docs/SCOPE_TERMINAL_20261019_CONTRACTS.json',import.meta.url),'utf8'));
const source=catalog.tools.find(t=>t.name==='bitwig_insert_device').inputSchema.properties.source;
const fixed=explicitObjectUnion(source),ajv=new AjvJsonSchemaValidator();
test('source is explicitly an object and original discriminated branches remain intact',()=>{assert.equal(fixed.type,'object');assert.deepEqual(fixed.oneOf,source.oneOf);assert.deepEqual(fixed.required,['kind']);assert.equal(fixed.properties.path.type,'string');assert.ok(fixed.properties.kind.enum.includes('file'));assert.equal(source.type,undefined);});
test('valid sources retain identical acceptance for every existing insertion kind',()=>{
 const a=ajv.getValidator(source),b=ajv.getValidator(fixed);
 for(const value of [{kind:'bitwig',id:'10000000-0000-4000-8000-000000000001'},{kind:'vst3',id:'a'.repeat(32)},{kind:'vst2',id:42},{kind:'clap',id:'org.example.Synth'},{kind:'file',path:'C:/Own.bwdevice'},{kind:'file',path:'C:/Own.bwdevice',expectedSha256:'a'.repeat(64)}]){assert.equal(a(value).valid,true);assert.equal(b(value).valid,true);}
});
test('malformed strings, extra properties, wrong kinds and wrong field types stay rejected',()=>{
 const a=ajv.getValidator(source),b=ajv.getValidator(fixed);
 const values=[null,[],5,true,'{"kind":"file","path":"C:/Own.bwdevice"}',{}, {kind:'file'}, {kind:'other',path:'x'}, {kind:'file',path:9},{kind:'file',path:'x',id:'EXTRA'}, {kind:'vst2',id:'42'}, {kind:'file',path:'x',expectedSha256:'WRONG'}];
 for(const value of values){assert.equal(a(value).valid,false);assert.equal(b(value).valid,false);}
});
test('already typed or heterogeneous unions are not rewritten',()=>{for(const v of [{type:'object',oneOf:source.oneOf},{oneOf:[{type:'object'},{type:'string'}]},{type:'string'}])assert.deepEqual(explicitObjectUnion(v),v);});
