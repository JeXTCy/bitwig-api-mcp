import {resolve,relative,isAbsolute,sep,extname} from 'node:path';
import {stableLocalFileDigest,canonicalLocalFile} from '../release-candidates/note-preflight-evidence-20261010/src/local-file-evidence.mjs';
import {DomainError} from '../release-candidates/note-preflight-evidence-20261010/src/core.mjs';

const directory=resolve(import.meta.dirname,'../logs/music-mvp-20261025');
function requireFact(value,code){if(!value)throw new DomainError(code,'Eigener MVP-Projektdateistand nicht bestätigt.');}
function requireOwned(path){
 requireFact(typeof path==='string'&&isAbsolute(path),'MVP_PROJECT_FILE_ABSOLUTE_REQUIRED');
 const part=relative(directory,resolve(path));
 requireFact(part!==''&&!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep),'MVP_PROJECT_FILE_OUTSIDE_OWN_DIRECTORY');
 requireFact(extname(path).toLowerCase()==='.bwproject','MVP_PROJECT_FILE_EXTENSION_REQUIRED');
}

/** Read-only byte witness. No parser or application state is inferred from it.
 * Native save/close/reopen and actual root/project witnesses belong to a
 * separate journal. Two equal digests cannot establish that journal's origin.
 */
export async function inspectOwnedMvpProjectFile(path,{expectedSha256,signal}={}){
 requireOwned(path);
 requireFact(expectedSha256===undefined||typeof expectedSha256==='string'&&/^[a-f0-9]{64}$/.test(expectedSha256),'MVP_PROJECT_FILE_HASH_INVALID');
 const canonical=await canonicalLocalFile(path);requireOwned(canonical);
 const file=await stableLocalFileDigest(canonical,{expectedSha256,maxBytes:64*1024*1024,signal});
 requireOwned(await canonicalLocalFile(canonical));
 return{success:true,verified:true,verificationScope:'owned_local_project_file_repeated_byte_digest_only',file,expectedHashMatched:expectedSha256===undefined?null:true,projectFormatVerified:false,bitwigSaveVerified:false,bitwigCloseVerified:false,bitwigReopenVerified:false,projectContentsVerified:false,persistenceVerified:false,audioVerified:false,nativeCalls:0,applicationCalls:0,fullGoalComplete:false};
}

/** Obtain a fresh witness of the same owned pathname after an independently
 * journaled reopen. The expected hash is caller evidence, not proof of save.
 */
export async function rereadOwnedMvpProjectFile(path,expectedSha256,options={}){
 requireFact(typeof expectedSha256==='string'&&/^[a-f0-9]{64}$/.test(expectedSha256),'MVP_PROJECT_FILE_HASH_INVALID');
 return inspectOwnedMvpProjectFile(path,{...options,expectedSha256});
}
