import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),cli=fileURLToPath(new URL('../scripts/check-owned-mvp-reexport-20261018.mjs',import.meta.url));
const proof=JSON.parse(await readFile(new URL('../docs/MUSIC_MVP_EXCHANGE_CREATED_20261018.json',import.meta.url),'utf8')),file=proof.files.find(f=>f.path.endsWith('.mid'));
function run(args){const r=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8'});assert.equal(r.stderr,'');assert.ok(r.stdout.length<65536);return{exitCode:r.status,result:JSON.parse(r.stdout)};}
test('real local MIDI CLI checks pinned hash and all648 notes but never asserts native provenance',()=>{
 const {exitCode,result:r}=run(['--file',file.path,'--expected-sha256',file.sha256]);
 assert.equal(exitCode,0);assert.equal(r.success,true);assert.equal(r.verified,true);assert.equal(r.noteCount,648);assert.equal(r.tracks.length,4);assert.equal(r.expectedFileHashMatched,true);assert.equal(r.nativeCalls,0);assert.equal(r.nativeJournalRequired,true);
 for(const k of ['nativeReexportOriginVerified','bitwigImportVerified','bitwigSaveReopenVerified','persistenceVerified','audioVerified','fullGoalComplete'])assert.equal(r[k],false,k);
});
for(const [kind,args] of [
 ['arguments',[]],['wrong-switch',['--PRIVATE_SYNTHETIC','PRIVATE_SYNTHETIC_PATH','--expected-sha256',file.sha256]],
 ['invalid-hash',['--file',file.path,'--expected-sha256','PRIVATE_SYNTHETIC_HASH']],
 ['wrong-hash',['--file',file.path,'--expected-sha256','0'.repeat(64)]],
 ['outside-owned-directory',['--file',fileURLToPath(new URL('./PRIVATE_SYNTHETIC.mid',import.meta.url)),'--expected-sha256',file.sha256]],
 ['missing-owned-file',['--file',fileURLToPath(new URL('../logs/music-mvp-20261025/PRIVATE_SYNTHETIC_MISSING.mid',import.meta.url)),'--expected-sha256',file.sha256]]
])test(`real local MIDI CLI rejects ${kind} without paths or arbitrary exception data`,()=>{
 const {exitCode,result:r}=run(args);assert.equal(exitCode,1);assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.error.code,'MVP_REEXPORT_LOCAL_CHECK_FAILED');assert.equal(r.nativeCalls,0);assert.equal(r.persistenceVerified,false);assert.equal(JSON.stringify(r).includes('PRIVATE_SYNTHETIC'),false);
});
