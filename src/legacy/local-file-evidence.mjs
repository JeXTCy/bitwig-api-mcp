import {lstat,realpath,open} from 'node:fs/promises';import {resolve,parse,join,isAbsolute,relative,sep} from 'node:path';import {createHash} from 'node:crypto';import {DomainError} from './core.mjs';
export const fileSha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const fileIdentity=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.mode].map(String).join(':');
export const localAbsolute=p=>typeof p==='string'&&isAbsolute(p)&&!/^[/\\]{2}/.test(p)&&!p.includes('\0')&&!p.slice(parse(p).root.length).includes(':');
export const containedFile=(root,p)=>{const r=relative(root,p);return r!==''&&r!=='..'&&!r.startsWith('..'+sep)&&!isAbsolute(r);};
export function fileFailure(code,message){throw new DomainError(code,message);}
export async function canonicalLocalFile(p){
 if(!localAbsolute(p))fileFailure('LOCAL_PATH_INVALID','Absoluter lokaler Pfad ohne UNC, NUL oder Datenstrom erforderlich.');const path=resolve(p),root=parse(path).root;let current=root;
 for(const part of path.slice(root.length).split(/[/\\]/).filter(Boolean)){current=join(current,part);const s=await lstat(current,{bigint:true});if(s.isSymbolicLink()||resolve(await realpath(current))!==current||current!==path&&!s.isDirectory())fileFailure('LOCAL_PATH_UNSAFE','Symlink, Junction oder nichtkanonische Pfadkomponente.');}return path;
}
export async function hashFileHandle(handle,size,signal){
 const h=createHash('sha256'),buffer=Buffer.alloc(Math.min(1024*1024,size));let at=0;while(at<size){if(signal?.aborted)fileFailure('REQUEST_CANCELLED','Lokaler Datei-Read abgebrochen.');const r=await handle.read(buffer,0,Math.min(buffer.length,size-at),at);if(!r.bytesRead)fileFailure('LOCAL_FILE_CHANGED','Datei während Hashlesung abgeschnitten.');h.update(buffer.subarray(0,r.bytesRead));at+=r.bytesRead;}return h.digest('hex');
}
/** A byte digest only; no format parser, file validity or host acceptance claim. */
export async function stableLocalFileDigest(path,{expectedSha256,expectedStatIdentity,maxBytes=16*1024*1024,signal}={}){
 let handle;try{
  if(signal?.aborted)fileFailure('REQUEST_CANCELLED','Lokale Dateiinspektion abgebrochen.');const canonical=await canonicalLocalFile(path),before=await lstat(canonical,{bigint:true});if(!before.isFile()||before.size<1n||before.size>BigInt(maxBytes))fileFailure('LOCAL_FILE_LIMIT','Reguläre lokale Datei innerhalb des Lesebudgets erforderlich.');const identity=fileIdentity(before);if(expectedStatIdentity&&identity!==expectedStatIdentity)fileFailure('LOCAL_FILE_CHANGED','Datei entspricht nicht der beobachteten Statidentität.');
  handle=await open(canonical,'r');if(fileIdentity(await handle.stat({bigint:true}))!==identity)fileFailure('LOCAL_FILE_CHANGED','Datei während Öffnung geändert.');const first=await hashFileHandle(handle,Number(before.size),signal),second=await hashFileHandle(handle,Number(before.size),signal);await canonicalLocalFile(canonical);if(first!==second||identity!==fileIdentity(await handle.stat({bigint:true}))||identity!==fileIdentity(await lstat(canonical,{bigint:true})))fileFailure('LOCAL_FILE_CHANGED','Wiederholte Dateibytes oder Identität änderten sich.');if(expectedSha256&&first!==expectedSha256)fileFailure('LOCAL_FILE_HASH_MISMATCH','Datei stimmt nicht mit dem ausdrücklich erwarteten SHA256 überein.');
  return{path:canonical,bytes:Number(before.size),sha256:first,stableByteReadVerified:true,atomicFilesystemSnapshot:false};
 }finally{await handle?.close();}
}
