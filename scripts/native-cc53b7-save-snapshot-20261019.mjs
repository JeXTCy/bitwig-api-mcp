import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { nativeSession } from './cc53b7-native-session-20261019.mjs';
const mode = process.argv[2]; assert.ok(['--pre-save', '--post-save'].includes(mode)); assert.equal(process.argv.length, 3);
const readJournal = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
const p1 = await readJournal('docs/CC53B7_P1_NATIVE_ATTEMPT_20261019.jsonl');
const p5 = (await readJournal('docs/CC53B7_P5_MARKERS_NATIVE_ATTEMPT_20261019.jsonl')).at(-1);
assert.equal(p1.at(-1).type, 'completed'); assert.equal(p5.type, 'completed');
const expectedNotes = p1.filter(x => x.type === 'response_received' && x.result.data?.notes).at(-1).result.data.notes;
const ownId = p1.at(-1).ownTrackId;
const noteValues = notes => notes.map(n => Object.fromEntries(['channel','step','pitch','velocity','duration'].map(k => [k,n[k]]))).sort((a,b)=>a.step-b.step||a.pitch-b.pitch);
const file = new URL('../logs/native-priority-TEST-20261014/MCP TEST Native Production cc53b7 20261019/MCP TEST Native Production cc53b7 20261019.bwproject', import.meta.url);
const s = await nativeSession({ journal: new URL('../docs/CC53B7_' + (mode === '--pre-save' ? 'PRE' : 'POST') + '_SAVE_SNAPSHOT_20261019.jsonl', import.meta.url),
  label: 'cc53b7-own-' + mode.slice(2), allowedTools: ['bitwig_api_read','bitwig_get_track_bank_window','bitwig_get_notes','bitwig_list_clips','bitwig_cue_markers'], maxWrites: 0 });
try {
  await s.connect(); const observations = [];
  for (let pass = 0; pass < 2; pass++) {
    const w = s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
    const own = w.items.find(x => x.id === ownId); assert.equal(own.mute, true); assert.equal(own.arm, false);
    const clips = s.verified(await s.call('bitwig_list_clips', { track: { id: ownId }, offset: 0, limit: 16 }));
    const notes = s.verified(await s.call('bitwig_get_notes', { cursor: 'selection', channel: 0 }));
    assert.deepEqual(noteValues(notes.data.notes), noteValues(expectedNotes));
    const markers = s.verified(await s.call('bitwig_cue_markers', { request: { action: 'window' } }));
    assert.equal(markers.markerRowsVerified, true); assert.deepEqual(markers.markerRows, p5.allMarkerRows);
    const modified = await s.read('project.isModified'); assert.equal(modified, mode === '--pre-save');
    const bytes = await readFile(file);
    observations.push({ ownTrackId: ownId, ownMute: own.mute, ownArm: own.arm, notes: noteValues(notes.data.notes), markerRows: markers.markerRows,
      modified, fileBytes: bytes.length, fileSha256: createHash('sha256').update(bytes).digest('hex'), clipInventory: clips });
  }
  assert.equal(observations[0].fileSha256, observations[1].fileSha256);
  if (mode === '--post-save') assert.notEqual(observations[1].fileSha256, 'b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9');
  await s.record({ type: 'own_content_and_file_double_samples', observations }); await s.guards();
  const result = { status: mode === '--pre-save' ? 'OWN_PRE_SAVE_CONTENT_MODIFIED_AND_BASELINE_FILE_VERIFIED' : 'OWN_POST_GUI_SAVE_MODIFIED_FALSE_CONTENT_AND_CHANGED_STABLE_FILE_VERIFIED',
    ownTrackId: ownId, ownArm: false, ownMute: true, noteWindowCount: expectedNotes.length, markers: p5.allMarkerRows,
    modified: observations[1].modified, fileSha256: observations[1].fileSha256, fileBytes: observations[1].fileBytes,
    mcpSaveExecuted: false, mcpSaveVerified: false, audioVerified: false, reopenVerified: false, ...s.counts };
  await s.complete(result); console.log(JSON.stringify(result));
} catch(error) { await s.record({ type: 'local_or_native_failure', errorClass: error?.constructor?.name, errorCode: error?.code ?? null }); await s.hold(); console.log(JSON.stringify({ status: 'SAVE_SNAPSHOT_HELD', mode, ...s.counts })); process.exitCode = 1; }
