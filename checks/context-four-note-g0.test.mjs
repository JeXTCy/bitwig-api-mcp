import test from 'node:test';import assert from 'node:assert/strict';
import {runOfflineFullHandoff} from '../drafts/launcher-four-note-context-runtime-20261021/execution/offline-full-handoff.mjs';
import {allowedPermissions,forbiddenPermissions,nativeBuildId,archiveSha256} from '../drafts/launcher-four-note-context-runtime-20261021/runtime/policy.mjs';
import {own,regularBytes,digest,readRuntimeBinding} from '../drafts/launcher-four-note-context-runtime-20261021/execution/files.mjs';
import {resolve} from 'node:path';
for(const kind of ['positive','missing_decision','wrong_host','bad_catalog','unknown','changed_epoch','file_changed','journal_failure'])test('new full G0 with actual adapter and durable local journal: '+kind,async()=>{
 const context=await readRuntimeBinding(digest(await regularBytes(resolve(own,'RUNTIME_BINDING.json'))));
 const r=await runOfflineFullHandoff(context,kind);assert.equal(r.nativeRequests,0);assert.equal(r.nativeG0Passed,false);assert.deepEqual(r.guardedEffectAttempts,[]);
});
