import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {DomainError} from '../src/legacy/core.mjs';
import {createAuditWriter} from '../src/legacy/error-contract-logger.mjs';
import {safeAuditEntry,thrownResult} from '../src/legacy/error-contract-errors.mjs';

const requestId='1a5c95e1-a3de-4b7f-8e6d-21e11a7d1cc5';

async function writeSelectionAudit(receipt){
 const directory=await mkdtemp(join(tmpdir(),'bitwig-selection-audit-'));
 try{
  const result=thrownResult(new DomainError('GUARD_READ_UNKNOWN','Auswahlread wurde sicher gestoppt.',{result:receipt}),{requestId});
  await createAuditWriter(directory)(safeAuditEntry('bitwig_get_track_selection',result,37));
  return JSON.parse((await readFile(join(directory,'audit.jsonl'),'utf8')).trim());
 }finally{await rm(directory,{recursive:true,force:true});}
}

test('selection audit stores allowlisted observer uncertainty without native payloads',async()=>{
 const row=await writeSelectionAudit({state:'GUARD_READ_UNKNOWN',guardExecutionUnknown:true,error:{code:'SELECTION_CALLBACK_REFRESH_UNCERTAIN',causeType:'IllegalStateException',message:'Private diagnostic text'},selectionFailurePath:'tracks.7.selectionCallbacks',preconditionHelperReadUnknown:false,callbackRefreshMode:'ifMissing',callbackRefreshRegistrationsPerInstance:4,callbackRefreshEvidence:{'tracks.7':{ownerId:'PRIVATE_TRACK_ID'}},callbackRefreshUncertainty:{active:true,stage:'EDITOR_OBSERVER_REGISTRATION',exceptionMessage:'SECRET_EXCEPTION_TEXT'},data:{name:'PRIVATE_TRACK_NAME'}});
 assert.equal(row.nativeReceiptState,'GUARD_READ_UNKNOWN');
 assert.equal(row.nativeReceiptError,'CALLBACK_REFRESH_UNCERTAIN');
 assert.equal(row.nativeReceiptCauseType,'IllegalStateException');
 assert.equal(row.selectionFailureClass,'TRACK_SELECTION_CALLBACKS');
 assert.equal(row.preconditionReadUnknown,false);
 assert.equal(row.callbackRefreshMode,'ifMissing');
 assert.equal(row.callbackRefreshRegistrations,4);
 assert.equal(row.callbackRefreshEvidencePresent,true);
 assert.equal(row.callbackRefreshLatchActive,true);
 assert.equal(row.callbackRefreshLatchStage,'EDITOR_OBSERVER_REGISTRATION');
 assert.equal(JSON.stringify(row).includes('PRIVATE_TRACK_ID'),false);
 assert.equal(JSON.stringify(row).includes('PRIVATE_TRACK_NAME'),false);
 assert.equal(JSON.stringify(row).includes('Private diagnostic text'),false);
 assert.equal(JSON.stringify(row).includes('SECRET_EXCEPTION_TEXT'),false);
});

test('selection audit drops unrecognized callback latch stage and exception values',async()=>{
 const row=await writeSelectionAudit({state:'GUARD_READ_UNKNOWN',error:{code:'SELECTION_CALLBACK_REFRESH_UNCERTAIN',causeType:'PrivatePluginException'},selectionFailurePath:'primaryFreshness',callbackRefreshMode:'ifMissing',callbackRefreshUncertainty:{active:true,stage:'SECRET_EXCEPTION_TEXT'}});
 assert.equal(row.callbackRefreshLatchActive,true);
 assert.equal(Object.hasOwn(row,'callbackRefreshLatchStage'),false);
 assert.equal(Object.hasOwn(row,'nativeReceiptCauseType'),false);
 assert.equal(JSON.stringify(row).includes('SECRET_EXCEPTION_TEXT'),false);
});

test('selection audit distinguishes a failed precondition getter from observer uncertainty',async()=>{
 const row=await writeSelectionAudit({state:'GUARD_READ_UNKNOWN',error:{code:'SELECTION_PRECONDITION_READ_UNKNOWN'},selectionFailurePath:'primaryFreshness',preconditionHelperReadUnknown:true,callbackRefreshMode:'ifMissing',callbackRefreshRegistrationsPerInstance:0,callbackRefreshEvidence:{}});
 assert.equal(row.nativeReceiptError,'PRECONDITION_READ_UNKNOWN');
 assert.equal(row.selectionFailureClass,'PRIMARY_FRESHNESS');
 assert.equal(row.callbackRefreshRegistrations,0);
});

test('audit writer drops malformed primitive values from execution, verification, and duration',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'bitwig-audit-primitives-'));
 try{
  await createAuditWriter(directory)({requestId,tool:'bitwig_get_track_selection',state:'FAILED',error:'GUARD_READ_UNKNOWN',executed:'PRIVATE_TRACK_ID',verified:'PRIVATE_TRACK_NAME',durationMs:-1});
  const row=JSON.parse((await readFile(join(directory,'audit.jsonl'),'utf8')).trim());
  assert.equal(Object.hasOwn(row,'executed'),false);
  assert.equal(Object.hasOwn(row,'verified'),false);
  assert.equal(Object.hasOwn(row,'durationMs'),false);
  assert.equal(JSON.stringify(row).includes('PRIVATE_TRACK_ID'),false);
  assert.equal(JSON.stringify(row).includes('PRIVATE_TRACK_NAME'),false);
 }finally{await rm(directory,{recursive:true,force:true});}
});
