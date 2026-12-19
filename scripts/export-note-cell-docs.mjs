import {readFile,copyFile,writeFile,stat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik',sha=b=>createHash('sha256').update(b).digest('hex');
const old=join(vault,'Bitwig API MCP bed8 Native Abnahme.md'),beforeOld=sha(await readFile(old));
const source=join(root,'docs/NOTE_CELL_CANDIDATE_HANDOVER.md'),target=join(vault,'Bitwig API MCP - Notenzellen-Kandidat 2026-10-09.md');
const receipt={timestamp:new Date().toISOString(),source,target,sourceSha256:sha(await readFile(source)),targetDirectoryExists:(await stat(vault)).isDirectory(),status:'EXPORT_STARTED',attempts:1,verified:false};
try{await copyFile(source,target,constants.COPYFILE_EXCL);receipt.targetSha256=sha(await readFile(target));receipt.verified=receipt.targetSha256===receipt.sourceSha256;receipt.status=receipt.verified?'SECOND_BRAIN_NOTE_CELL_EXPORT_VERIFIED':'SECOND_BRAIN_EXPORT_HASH_MISMATCH';}
catch(error){receipt.status='SECOND_BRAIN_EXPORT_NOT_VERIFIED';receipt.errorCode=error.code||error.name;receipt.causeKnown=false;try{receipt.targetSha256=sha(await readFile(target));receipt.targetExists=true;}catch(readError){receipt.targetExists=false;receipt.readErrorCode=readError.code||readError.name;}}
receipt.oldNoteUnchanged=sha(await readFile(old))===beforeOld;
await writeFile(join(root,'docs/NOTE_CELL_SECOND_BRAIN_EXPORT.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(receipt));
