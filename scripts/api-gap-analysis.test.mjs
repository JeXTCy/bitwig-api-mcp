import test from 'node:test';
import assert from 'node:assert/strict';
import {selectHandles,analyzeDeclarations} from './api-gap-analysis.mjs';
test('Numerische Bankbeispiele begrenzen, Root-Handles priorisieren und Vollständigkeit korrekt halten',()=>{
 const p=selectHandles(['tracks.0.name','tracks.1.name','tracks','sceneSource.scene','tracks.0.name'],3);
 assert.deepEqual(p.selected,['tracks','sceneSource.scene','tracks.0.name']);assert.equal(p.registeredHandleCount,4);assert.equal(p.distinctPathShapes,3);assert.equal(p.completeHandleInspection,false);
 assert.equal(selectHandles(['transport'],1).completeHandleInspection,true);assert.throws(()=>selectHandles(['transport'],0));
});
test('Exakte Overloads und konkrete Bindungen; Namensähnlichkeit liefert keinen API-Nachweis',()=>{
 const inventory={methods:[{type:'api.A',method:'set',signature:'set(int)',available:true,reflectedMethods:[{signature:'void A.set(int)'}]},{type:'api.A',method:'set',signature:'set(String)',available:true,reflectedMethods:[{signature:'void A.set(java.lang.String)'}]},{type:'api.B',method:'set',signature:'set(int)',available:true,reflectedMethods:[{signature:'void B.set(int)'}]}]};
 const r=analyzeDeclarations(inventory,[{target:'a',methods:[{signature:'void A.set(int)',callable:true},{signature:'void A.set(java.lang.String)',callable:false}]}]);
 assert.equal(r.rows[0].classification,'CALLABLE_DECLARATION_ON_INSPECTED_BINDING_EXECUTION_UNPROVEN');assert.equal(r.rows[1].classification,'DECLARATION_PRESENT_GENERIC_POLICY_BLOCKED');assert.equal(r.rows[2].classification,'DECLARATION_NOT_OBSERVED_IN_THIS_BOUNDED_SCAN');assert.ok(r.rows.every(x=>x.executed===null&&x.executionEvidence==='NOT_COLLECTED_PER_DECLARATION'&&!x.targetStateVerified&&!x.globalApiLimitationProven));
});
test('Unterschiedliche Binding-Policy sichtbar; unbekannte Runtime-Signaturen erhalten',()=>{
 const r=analyzeDeclarations({methods:[{reflectedMethods:[{signature:'void A.f()'}]}]},[{target:'one',methods:[{signature:'void A.f()',callable:true}]},{target:'two',methods:[{signature:'void A.f()',callable:false},{signature:'int B.get()',callable:true}]}]);
 assert.equal(r.rows[0].classification,'MIXED_BINDING_POLICY_EXECUTION_UNPROVEN');assert.deepEqual(r.rows[0].inspectedBindings[0].callablePaths,['one']);assert.deepEqual(r.unmatchedRuntimeDeclarations.map(x=>x.signature),['int B.get()']);assert.throws(()=>analyzeDeclarations({methods:[]},[{target:'x',methods:[{signature:'a'}]}]));
});
