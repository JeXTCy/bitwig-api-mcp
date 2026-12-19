import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {a1BuildId,a1ArchiveSha256} from './a1-native-readiness-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
export async function readA1BoundFile(path,sha256){
 const full=resolve(root,path),s=await lstat(full);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.size<=64*1024*1024);assert.equal((await realpath(full)).toLowerCase(),full.toLowerCase());
 const bytes=await readFile(full);assert.equal(hash(bytes),sha256);return bytes;
}
export async function checkA1PreparedFiles(plan){
 const proof=JSON.parse(await readFile(resolve(root,'docs/PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json'),'utf8'));
 assert.equal(proof.candidateBuildId,a1BuildId);assert.equal(proof.archiveSha256,a1ArchiveSha256);assert.equal(proof.nodeTests,3966);assert.equal(proof.nodeFail,0);
 const manifest=JSON.parse(await readA1BoundFile(proof.manifest,proof.manifestSha256));
 for(const f of manifest.files)await readA1BoundFile(resolve(proof.path,f.path),f.sha256);
 await readA1BoundFile(proof.archive,a1ArchiveSha256);await readA1BoundFile(plan.target.file,plan.target.sha256);
 for(const f of plan.sources)await readA1BoundFile(f.path,f.sha256);
 for(const f of plan.historicalEvidence)await readA1BoundFile(f.path,f.sha256);
 return{candidateBuildId:a1BuildId,manifestFiles:manifest.files.length,ownTargetFileVerified:true,authorizationGranted:false,nativeCalls:0};
}
