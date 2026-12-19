// Read existing own-scope files only. No HTTP, MCP, model, UI or process actions.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
import {readPhaseJournal} from '../drafts/launcher-four-note-manual-install-20261021/execution/phase-journal.mjs';
import {readRuntimeBinding,verifyRuntimeFiles} from '../drafts/launcher-four-note-manual-install-20261021/execution/files.mjs';
const base='drafts/launcher-four-note-manual-install-20261021/execution/';
const sum=v=>createHash('sha256').update(v).digest('hex');
const json=async f=>JSON.parse(await readFile(f,'utf8'));
const binding=await readRuntimeBinding('659c7b8a8521da223d12d35609a99be75b4da7ec9314d9f76f7c99eb83a809cd');
await verifyRuntimeFiles(binding,{installed:true});
const phase=await readPhaseJournal(base+'NATIVE_PHASES.jsonl');
assert.equal(phase.records.at(-1).type,'held');
assert.equal(phase.records.at(-1).noRetry,true);
const journal='docs/FOUR_NOTE_MANUAL_NATIVE_20261021.ndjson';
const native=await readNativeReceiptLog(journal);
const mutationOps=new Set(['invoke','bindNoteCursor','writeNotes','editNotes','targetTrack','set']);
const mutations=native.receipts.filter(r=>mutationOps.has(r.request.op));
const counts=Object.fromEntries([...mutationOps].map(op=>[op,mutations.filter(r=>r.request.op===op).length]));
assert.equal(counts.invoke,1);assert.equal(counts.bindNoteCursor,1);
for(const op of ['writeNotes','editNotes','set'])assert.equal(counts[op],0);
assert.ok(counts.targetTrack<=1);
assert.equal(mutations.find(r=>r.request.op==='invoke').request.method,'createEmptyClip');
const clip=phase.records.find(r=>r.type==='stage_clip_readback_verified');
assert.deepEqual(clip.notes,[]);assert.equal(clip.independentReadToolCalls,20);
const held=await json(base+'MODEL_notes_HELD.json');
assert.equal(held.admission.consumed,false);assert.deepEqual(held.admission.admitted,[]);
assert.equal(held.admission.rejected.length,1);
assert.equal(held.admission.rejected[0].reason,'EXACT_ARGUMENTS_REQUIRED');
assert.equal(held.exit,0);assert.equal(held.timedOut,false);assert.equal(held.gatewayErrors,0);
const expected=phase.records.find(r=>r.type==='stage_notes_reserved').request.arguments;
const database='logs/opencode-four-note-manual-20261021/notes/data/opencode/opencode.db';
const db=new DatabaseSync(database,{readOnly:true});
let parts;
try {parts=db.prepare('SELECT data FROM part').all().map(r=>JSON.parse(r.data)).filter(p=>p.type==='tool');}
finally {db.close();}
assert.equal(parts.length,1);const part=parts[0];
assert.equal(part.tool,'bitwig-mcp_bitwig_set_notes');assert.equal(part.state.status,'error');
const actual=part.state.input;
const {context:expectedContext,...expectedRest}=expected;
const {context:actualContext,...actualRest}=actual;
assert.ok(isDeepStrictEqual(expectedRest,actualRest));assert.notEqual(expectedContext,actualContext);
assert.doesNotThrow(()=>JSON.parse(expectedContext));assert.throws(()=>JSON.parse(actualContext));
let firstDifference=0;while(expectedContext[firstDifference]===actualContext[firstDifference]&&firstDifference<expectedContext.length)firstDifference++;
const g0=await json(base+'G0_ACCEPTANCE.json');assert.equal(g0.nativeG0Passed,true);
const projectSha256=sum(await readFile(binding.review.baseline.file));assert.equal(projectSha256,binding.review.baseline.sha256);
const report={timestamp:new Date().toISOString(),status:'HELD_MODEL_CONTEXT_TRANSCRIPTION_REJECTED_BEFORE_UPSTREAM',
 harnessManifestSha256:binding.bindings.harnessManifestSha256,sourceFilesVerified:binding.binding.files.length,protectedFilesVerified:binding.review.protectedFiles.length,
 nativeG0Passed:true,nativeScope:g0.scope,nativeReceipts:native.receipts.length,journal,journalSha256:sum(await readFile(journal)),
 phaseRecords:phase.records.length,phaseByteChainVerified:true,phaseLastRecordSha256:phase.lastRecordSha256,
 nativeMutations:counts,confirmedStage:'clip',independentClipReadCalls:20,confirmedClipNotes:[],
 modelNotes:{exit:held.exit,timedOut:held.timedOut,gatewayErrors:held.gatewayErrors,admitted:0,rejected:1,reason:'EXACT_ARGUMENTS_REQUIRED',
  otherArgumentsExact:true,expectedContext:{length:expectedContext.length,sha256:sum(expectedContext),validJson:true},
  suppliedContext:{length:actualContext.length,sha256:sum(actualContext),validJson:false},firstDifferenceIndex:firstDifference,
  expectedCharacterCode:expectedContext.charCodeAt(firstDifference),suppliedCharacterCode:actualContext.charCodeAt(firstDifference)},
 projectFileSha256:projectSha256,notesWriteDispatched:false,velocityDispatched:false,durationDispatched:false,
 nativeScopeHeld:true,noRetry:true,noCleanup:true,fullWorkflowVerified:false,audioVerified:false,persistenceVerified:false,mcpSaveVerified:false,
 diagnosticNativeRequests:0,diagnosticProviderRequests:0};
await writeFile('docs/FOUR_NOTE_MANUAL_HOLD_AUDIT_20261021.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report));
