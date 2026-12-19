// Historical native samples explicitly relabelled as an OFFLINE protocol model.
// The original log is only read; this does not certify a new live identity.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,realpath,rm,appendFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve,join,dirname,basename} from 'node:path';
import {assessControlledG0JournalRecords,verifyControlledG0Journal} from '../scripts/a1-g0-journal-readback-20261019.mjs';
import {createControlledG0Journal} from '../scripts/a1-g0-attempt-journal-20261019.mjs';
const original=JSON.parse(await readFile(new URL('../docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json',import.meta.url),'utf8'));
const oldName='MCP TEST Native Production cc53b7 20261019',oldBuild='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824';
const text=await readFile(new URL('../logs/controlled-native-cc53b7-20261019/controlled-g0-attempt.jsonl',import.meta.url),'utf8');
function model(){const p=structuredClone(original);Object.assign(p,{decision:'A1_G0_MARKER_SAVE_REOPEN_EXPLICITLY_AUTHORIZED',executable:true,nativeActionsAllowed:true});Object.assign(p.holdResolution,{authorized:true,completed:true});
 const records=JSON.parse('['+text.trimEnd().split('\n').join(',')+']').map(r=>JSON.parse(JSON.stringify(r.record).replaceAll(oldName,p.target.expectedProjectName).replaceAll(oldBuild,p.candidateBuildId)));
 const header=records.shift();header.metadata={buildId:p.candidateBuildId,projectName:p.target.expectedProjectName,planObjectSha256:createHash('sha256').update(JSON.stringify(p)).digest('hex'),preparedFileSha256:p.target.sha256};return{p,journal:{header,records}};
}
test('new A1 assessment replays all25 historical samples as an explicitly non-native model',()=>{const {p,journal}=model(),r=assessControlledG0JournalRecords(p,journal);assert.equal(r.samples,25);assert.equal(r.transcriptConsistent,true);assert.equal(r.nativeG0Passed,false);assert.equal(r.writeAuthorizationGranted,false);assert.equal(r.nativeProvenanceVerified,false);});
test('different root in one model sample is rejected',()=>{const {p,journal}=model(),sample=journal.records.find(r=>r.type==='sample_accepted'&&r.request.arguments?.path==='project.getRootTrackGroup.channelId');sample.response.structuredContent.value='changed-root';assert.throws(()=>assessControlledG0JournalRecords(p,journal));});
test('changed generation in model sample is rejected',()=>{const {p,journal}=model(),sample=journal.records.find(r=>r.type==='sample_accepted');sample.healthAfter.bridgeLifecycle.generation++;assert.throws(()=>assessControlledG0JournalRecords(p,journal));});
test('wrong candidate plan cannot adopt historical model',()=>{const {p,journal}=model();p.candidateBuildId=oldBuild;assert.throws(()=>assessControlledG0JournalRecords(p,journal));});
test('actual own-file hash-chain writer/readback works for A1, and tampering is terminal',async t=>{const {p,journal}=model(),parent=await realpath(tmpdir()),dir=await mkdtemp(join(parent,'a1-g0-offline-'));
 t.after(async()=>{assert.equal(dirname(resolve(dir)),parent);assert.ok(basename(dir).startsWith('a1-g0-offline-'));assert.equal(await realpath(dir),resolve(dir));await rm(dir,{recursive:true});});
 const writer=await createControlledG0Journal(dir,journal.header.metadata);for(const record of journal.records)await writer.record(record);await writer.close();
 const r=await verifyControlledG0Journal(dir,p);assert.equal(r.journalReadbackVerified,true);assert.equal(r.byteChainVerified,true);assert.equal(r.nativeG0Passed,false);assert.equal(r.samples,25);
 await appendFile(join(dir,'controlled-g0-attempt.jsonl'),'{}\n');await assert.rejects(verifyControlledG0Journal(dir,p));await assert.rejects(createControlledG0Journal(dir,journal.header.metadata));
});
