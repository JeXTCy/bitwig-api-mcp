import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';import {join,resolve} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
import {inspectOwnedMvpProjectFile,rereadOwnedMvpProjectFile} from '../scripts/music-mvp-project-file-evidence-20261018.mjs';
const ownRoot=resolve(fileURLToPath(new URL('../logs/music-mvp-20261025/',import.meta.url))),sha=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t){const dir=await mkdtemp(join(ownRoot,'file-witness-fixture-')),path=join(dir,'Own.bwproject');t.after(()=>rm(dir,{recursive:true,force:true}));return{dir,path};}
const notNative=r=>{for(const key of ['projectFormatVerified','bitwigSaveVerified','bitwigCloseVerified','bitwigReopenVerified','projectContentsVerified','persistenceVerified','audioVerified','fullGoalComplete'])assert.equal(r[key],false,key);assert.equal(r.nativeCalls,0);assert.equal(r.applicationCalls,0);};
test('physical own file witness proves stable bytes while arbitrary fixture bytes never become a Bitwig format/save claim',async t=>{
 const {path}=await fixture(t),bytes=Buffer.from('synthetic fixture; deliberately not a valid Bitwig project');await writeFile(path,bytes);
 const r=await inspectOwnedMvpProjectFile(path);assert.equal(r.success,true);assert.equal(r.verified,true);assert.equal(r.expectedHashMatched,null);assert.equal(r.file.sha256,sha(bytes));assert.equal(r.file.bytes,bytes.length);assert.equal(r.file.stableByteReadVerified,true);assert.equal(r.file.atomicFilesystemSnapshot,false);notNative(r);
 const after=await rereadOwnedMvpProjectFile(path,r.file.sha256);assert.equal(after.expectedHashMatched,true);assert.equal(after.file.sha256,r.file.sha256);notNative(after);
});
test('actual bytes changed between journal phases fail expected-hash readback without changing or restoring them',async t=>{
 const {path}=await fixture(t);await writeFile(path,'first owned fixture');const before=await inspectOwnedMvpProjectFile(path);await writeFile(path,'second owned fixture');
 await assert.rejects(rereadOwnedMvpProjectFile(path,before.file.sha256),e=>e.code==='LOCAL_FILE_HASH_MISMATCH');
 const after=await inspectOwnedMvpProjectFile(path);assert.equal(after.file.sha256,sha('second owned fixture'));notNative(after);
});
test('file changed and restored between captures is explicitly not claimed as atomic history',async t=>{
 const {path}=await fixture(t);await writeFile(path,'first');const before=await inspectOwnedMvpProjectFile(path);await writeFile(path,'changed');await writeFile(path,'first');
 const after=await rereadOwnedMvpProjectFile(path,before.file.sha256);assert.equal(after.file.atomicFilesystemSnapshot,false);notNative(after);
});
test('relative, outside, sibling-prefix and other-extension paths fail before any file read',async()=>{
 for(const [path,code] of [
  ['relative.bwproject','MVP_PROJECT_FILE_ABSOLUTE_REQUIRED'],
  [resolve(ownRoot,'../outside.bwproject'),'MVP_PROJECT_FILE_OUTSIDE_OWN_DIRECTORY'],
  [resolve(ownRoot+'-other','Own.bwproject'),'MVP_PROJECT_FILE_OUTSIDE_OWN_DIRECTORY'],
  [join(ownRoot,'Own.mid'),'MVP_PROJECT_FILE_EXTENSION_REQUIRED']
 ])await assert.rejects(inspectOwnedMvpProjectFile(path),e=>e.code===code);
});
test('invalid expected hashes cannot weaken the reread to a fresh unbound capture',async t=>{
 const {path}=await fixture(t);await writeFile(path,'owned');
 for(const hash of [undefined,null,'','0'.repeat(63),'G'.repeat(64),42])await assert.rejects(rereadOwnedMvpProjectFile(path,hash),e=>e.code==='MVP_PROJECT_FILE_HASH_INVALID');
});
test('empty, directory and oversized files are rejected before byte hashing',async t=>{
 const {dir,path}=await fixture(t);await writeFile(path,'');await assert.rejects(inspectOwnedMvpProjectFile(path),e=>e.code==='LOCAL_FILE_LIMIT');
 const directory=join(dir,'Directory.bwproject');await mkdir(directory);await assert.rejects(inspectOwnedMvpProjectFile(directory),e=>e.code==='LOCAL_FILE_LIMIT');
 // Sparse-size change avoids allocating a 64 MiB fixture in memory.
 const {open}=await import('node:fs/promises');const handle=await open(path,'r+');try{await handle.truncate(64*1024*1024+1);}finally{await handle.close();}
 await assert.rejects(inspectOwnedMvpProjectFile(path),e=>e.code==='LOCAL_FILE_LIMIT');
});
test('missing own file is a failed read, with no new file or application operation',async t=>{
 const {path}=await fixture(t);await assert.rejects(inspectOwnedMvpProjectFile(path),e=>e.code==='ENOENT');
});
test('pre-aborted file read cannot produce a witness',async t=>{
 const {path}=await fixture(t);await writeFile(path,'owned');const controller=new AbortController();controller.abort();await assert.rejects(inspectOwnedMvpProjectFile(path,{signal:controller.signal}),e=>e.code==='REQUEST_CANCELLED');
});
test('junctions within the owned namespace cannot redirect reads to another location',async t=>{
 const {dir}=await fixture(t),target=join(dir,'target'),link=join(dir,'link');await mkdir(target);await writeFile(join(target,'Own.bwproject'),'owned');await symlink(target,link,'junction');
 await assert.rejects(inspectOwnedMvpProjectFile(join(link,'Own.bwproject')),e=>e.code==='LOCAL_PATH_UNSAFE');
});
