// Verify every Java source against the preserved first-attempt construction.
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),work=resolve(root,'builds/note-reader-integration-workspace-20261019'),json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8')),sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex');
const prepared=await json('docs/NOTE_READER_RELEASE_WORKSPACE_PREPARED_20261019.json'),prior=await json('docs/NOTE_READ_TERMINAL_BUNDLE_OFFLINE_VERIFIED_20261019.json');
const patches=new Map([['extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java','drafts/note-read-terminal-bundle-20261019/NoteGridScopes.java'],['extension/src/test/java/de/jextcy/bitwigmcp/NoteReadFailureTest.java','drafts/note-read-failure-20261019/NoteReadFailureTest.java'],['extension/src/test/java/de/jextcy/bitwigmcp/NoteReadTerminalScopeTest.java','drafts/note-read-terminal-bundle-20261019/NoteReadTerminalScopeTest.java']]);
const files=new Map(prepared.copiedFiles.map(f=>[f.path.replaceAll('\\','/'),f.sha256]));let count=0;
async function walk(dir){for(const f of await readdir(resolve(work,dir),{withFileTypes:true})){const p=join(dir,f.name);if(f.isDirectory())await walk(p);else if(f.name.endsWith('.java')){const key=p.replaceAll('\\','/'),patch=patches.get(key),expected=patch?await sha(patch):files.get(key);assert.ok(expected,key);assert.equal(await sha(resolve(work,p)),expected,key);count++;}}}
await walk('extension/src');for(const f of prior.sources.filter(f=>[...patches.values()].includes(f.path)))assert.equal(await sha(f.path),f.sha256,f.path);
console.log(JSON.stringify({status:'ALL_JAVA_SOURCES_UNCHANGED_SINCE_FIRST_SUCCESSFUL_JAVA_BUILD',javaFiles:count,javaRecompileRequired:false,nativeCalls:0}));
