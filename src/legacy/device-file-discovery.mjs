import {z} from 'zod';
import {readFile,readdir,realpath,lstat,open} from 'node:fs/promises';
import {resolve,dirname,join,extname,isAbsolute,win32} from 'node:path';
import {createHash} from 'node:crypto';
import {DomainError} from './core.mjs';

export const deviceFileDiscoverySchema={query:z.string().max(256).default(''),match:z.enum(['contains','exact']).default('contains'),offset:z.number().int().min(0).max(100000).default(0),limit:z.number().int().min(1).max(64).default(16)};
const failure=(code,message)=>{throw new DomainError(code,message);};
const localAbsolute=path=>typeof path==='string'&&isAbsolute(path)&&!/^[/\\]{2}/.test(path)&&!win32.parse(path).root.startsWith('\\\\');
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const compare=(a,b)=>a.name<b.name?-1:a.name>b.name?1:a.filename<b.filename?-1:a.filename>b.filename?1:0;

export async function findDeviceFiles(args,options){
 try{return await discoverDeviceFiles(args,options);}
 catch(e){return {success:false,verified:false,executed:false,executionUnknown:false,dawCallsIssued:0,error:{code:e instanceof DomainError?e.code:e instanceof z.ZodError?'INVALID_ARGUMENTS':'DEVICE_DIRECTORY_UNAVAILABLE',message:e instanceof DomainError?e.message:'Gerätedateisuche konnte nicht sicher ausgeführt werden.'}};}
}

// The directory comes from installed, trusted project metadata. The MCP schema
// intentionally exposes no arbitrary filesystem root or user supplied path.
export async function discoverDeviceFiles(args,{metadataFile=resolve(import.meta.dirname,'../../docs/DEVICE_FILE_CATALOG.json')}={}){
 const a=z.object(deviceFileDiscoverySchema).strict().parse(args);
 let configured;
 try{configured=JSON.parse(await readFile(metadataFile,'utf8')).directory;}catch{failure('DEVICE_DIRECTORY_UNAVAILABLE','Installiertes Geräteverzeichnis ist nicht konfiguriert.');}
 if(!localAbsolute(configured))failure('DEVICE_DIRECTORY_UNAVAILABLE','Geräteverzeichnis muss ein absolutes lokales Verzeichnis sein.');
 try{
  const directory=await realpath(configured);
  if(!localAbsolute(directory))failure('DEVICE_DIRECTORY_UNAVAILABLE','Aufgelöstes Geräteverzeichnis muss lokal sein.');
  const entries=await readdir(directory,{withFileTypes:true});
  if(entries.length>100000)failure('DEVICE_CATALOG_TOO_LARGE','Geräteverzeichnis überschreitet die Suchgrenze.');
  const query=a.query.toLowerCase();
  const matches=entries.filter(e=>e.isFile()&&['.bwdevice','.bwpreset'].includes(extname(e.name).toLowerCase())).map(e=>({name:e.name.slice(0,-extname(e.name).length),filename:e.name})).filter(e=>a.match==='exact'?e.name.toLowerCase()===query:e.name.toLowerCase().includes(query)).sort(compare);
  const files=[];let bytesRead=0;
  for(const entry of matches.slice(a.offset,a.offset+a.limit)){
   const path=join(directory,entry.filename),before=await lstat(path);
   if(!before.isFile()||before.isSymbolicLink()||dirname(await realpath(path))!==directory)failure('DEVICE_FILE_CHANGED','Gerätedatei wurde während der Suche ersetzt.');
   if(before.size>16*1024*1024||bytesRead+before.size>64*1024*1024)failure('DEVICE_CATALOG_TOO_LARGE','Hash-Lesebudget für Gerätedateien überschritten.');
   const handle=await open(path,'r');let data;
   try{
    const opened=await handle.stat();if(!sameFile(before,opened))failure('DEVICE_FILE_CHANGED','Gerätedatei wurde während der Suche ersetzt.');
    // A bounded read also limits allocation if a file grows after stat().
    data=Buffer.alloc(opened.size);let read=0;
    while(read<data.length){const r=await handle.read(data,read,data.length-read,read);if(r.bytesRead===0)break;read+=r.bytesRead;}
    if(read!==data.length||!sameFile(opened,await handle.stat()))failure('DEVICE_FILE_CHANGED','Gerätedatei wurde während der Hash-Lesung geändert.');
   }finally{await handle.close();}
   const after=await lstat(path);if(!sameFile(before,after)||after.isSymbolicLink()||await realpath(path)!==path)failure('DEVICE_FILE_CHANGED','Gerätedatei wurde während der Suche ersetzt.');
   bytesRead+=data.length;
   const sha256=createHash('sha256').update(data).digest('hex');
   files.push({name:entry.name,path,bytes:data.length,sha256,source:{kind:'file',path,expectedSha256:sha256},nativeInsertionVerified:false,expectedDeviceNameVerified:false,parameterCoverageVerified:false});
  }
  return {success:true,verified:true,executed:false,executionUnknown:false,verificationScope:'local_file_presence_and_sha256_only',directory,query:a.query,match:a.match,offset:a.offset,total:matches.length,files,nextOffset:a.offset+files.length<matches.length?a.offset+files.length:null,complete:a.offset===0&&files.length===matches.length,atomic:false,bytesRead,dawCallsIssued:0,nativeInsertionVerified:false,expectedDeviceNameVerified:false,parameterCoverageVerified:false};
 }catch(e){if(e instanceof DomainError)throw e;failure('DEVICE_DIRECTORY_UNAVAILABLE','Geräteverzeichnis oder ausgewählte Gerätedatei konnte nicht sicher gelesen werden.');}
}
