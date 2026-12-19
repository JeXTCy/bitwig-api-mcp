import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryCounts,renderCapabilityMatrix,matrixColumns} from '../scripts/api-inventory-contract.mjs';
const row={type:'com.bitwig.extension.controller.api.Fixture',method:'read',signature:'Value read()',classificationSource:'installed_public_api_reflection',matchingOverloads:1,reflectedMethods:[{signature:'public Value Fixture.read()'}],readable:true,writable:false,observable:true,available:true,since:25};
function input(){return{methods:[{...row},{...row,method:'Fixture',signature:'public Fixture()',classificationSource:'installed_public_api_constructor',matchingOverloads:0,reflectedMethods:undefined}],methodCount:2,classificationIsRuntimeVerification:false,highestDocumentedApiVersion:25};}
test('declaration, constructor and overloaded signature counts do not conflate different scopes',()=>{
 const data=input();data.methods.push({...row,matchingOverloads:2,reflectedMethods:[...row.reflectedMethods,{signature:'public Value Fixture.read(int)'}]});data.methodCount=3;
 assert.deepEqual(inventoryCounts(data),{documentedDeclarationRows:3,constructorRows:1,reflectedMethodDeclarationRows:2,unclassifiedDeclarationRows:0,uniqueReflectedMethodSignatures:2,documentedTypes:1});
});
test('unclassified metadata is explicit and does not turn into a fabricated constructor or unavailable API',()=>{
 const data=input();data.methods[0]={...row,classificationSource:'local_javadoc_only',reflectedMethods:undefined};assert.equal(inventoryCounts(data).unclassifiedDeclarationRows,1);assert.equal(inventoryCounts(data).constructorRows,1);
});
test('inconsistent row counts, constructor identity and reflected overload counts are refused',()=>{
 for(const change of [p=>p.methodCount=1,p=>p.methods[1].method='other',p=>p.methods[0].matchingOverloads=2,p=>p.classificationIsRuntimeVerification=true,p=>p.methods[0].type='private.Other']){const p=input();change(p);assert.throws(()=>inventoryCounts(p));}
});
test('matrix uses all exact requested columns and retains every declaration while rejecting blind execution claims',()=>{
 const data=input();data.methods[0].runtimeEvidence={report:'old.json',testedBuildId:'c'.repeat(64),scope:'old limited getter'};const text=renderCapabilityMatrix(data,{sourceBuildId:'a'.repeat(64),sourceSha256:'b'.repeat(64)});
 assert.ok(text.includes(matrixColumns));assert.equal(text.split('\n').filter(line=>line.startsWith('| Fixture |')).length,2);assert.ok(text.includes('Build '+'c'.repeat(64)));assert.match(text,/nicht als aktuelle Ausführung bestätigt/);assert.match(text,/Kein Runtime-MCP-Konstruktor/);assert.match(text,/2 dokumentierte Deklarationen: 1 reflektierte Methodendeklarationen, 1 Konstruktoren/);
});
test('HTML, pipes and multiline descriptions cannot break table rows or insert active markup',()=>{
 const data=input();data.methods[0].signature='<script>\nA | B';const text=renderCapabilityMatrix(data,{sourceBuildId:'a'.repeat(64),sourceSha256:'b'.repeat(64)});assert.ok(!text.includes('<script>'));assert.ok(text.includes('&lt;script&gt; A &#124; B'));assert.equal(text.split('\n').filter(line=>line.startsWith('| Fixture |')).length,2);
});
