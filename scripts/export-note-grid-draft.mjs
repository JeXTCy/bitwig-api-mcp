import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/';
const proof=JSON.parse(await readFile('docs/NOTE_GRID_DRAFT_CURRENT_RUNTIME.json','utf8'));
if(proof.status!=='NOTE_GRID_DRAFT_AND_CURRENT_RUNTIME_RECORDED'||proof.liveDraftVerified!==false||proof.productionSourceIntegrated!==false)throw Error('Aktueller Notenentwurfsnachweis fehlt.');
const timestamp=new Date().toISOString(),stamp=timestamp.replaceAll(':','').replaceAll('.',''),result={timestamp,securityChanged:false,codexMemoriesModified:false,sourceBuildId:proof.sourceBuildId,projectName:proof.projectName,files:[]};
await mkdir('docs/second-brain-backups',{recursive:true});await mkdir('docs/second-brain-export-note-grid',{recursive:true});
for(const[local,name]of [['HANDOVER.md','Bitwig API MCP Handover.md'],['docs/NOTE_GRID_DRAFT.md','Bitwig API MCP Notenraster Entwurf.md']]){
 const data=await readFile(local),target=vault+'06_Musik/'+name,entry={target,writeVerified:false};await writeFile('docs/second-brain-export-note-grid/'+name,data);
 try{
  let previous;try{previous=await readFile(target);}catch(error){if(error.code!=='ENOENT')throw error;}
  if(previous===undefined)await writeFile(target,data,{flag:'wx'});
  else if(sha(previous)!==sha(data)){const backup='docs/second-brain-backups/'+stamp+'-'+name;await writeFile(backup,previous,{flag:'wx'});if(sha(await readFile(backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');entry.backup=backup;entry.backupVerified=true;await writeFile(target,data);}
  entry.expectedSha256=sha(data);entry.actualSha256=sha(await readFile(target));entry.writeVerified=entry.actualSha256===entry.expectedSha256;
 }catch(e){entry.errorCode=e.code||'VAULT_WRITE_OR_READBACK_FAILED';}result.files.push(entry);
}
const target=vault+'99_System/Agent_Status/AGENT_STATUS.md',entry={target,writeVerified:false};
try{
 const previous=await readFile(target,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->';
 const note=`${start}\nBitwig API MCP ${timestamp}: Vollständiger51-Abschnitt-/729-Punkte-Auftrag ACTIVE, Abschluss nicht belegt. Source/Archiv/Installation/Native91e6, HTTP2d63, Build-Sperre. Aktives Projekt ${proof.projectName}, playing=${proof.playing}, Pending=${proof.nativePending}/${proof.httpPending}; Fixtures nur New1. Eigener Node262196-Neustart autorisiert, automatische Policy blocked by policy vor Ausführung; manuelles geschütztes scripts/restart-owned-http-91e6.ps1 angefragt, New1-Guard bleibt. Separater Notenrasterentwurf11 öffentliche Navigation-/Step-Size-Methoden mit Generation-/Root-/fresh-context-Guards und zwei begrenzten lokalen Getter-Pässen. Bekannte Ausführung auch bei initialem Getterfehler erhalten; absolute Rasterursprünge/Step-Size nicht als gelesen behauptet. Gemeinsame Fehler-/Sitzungs-/Protokoll-/Ereignis-/Notenkopie136 HTTP-Tests sowie Java-Public-API-Mocks PASS. Noch nicht veröffentlicht/live geprüft. Lange Clips/Transforms/alle14NativeEvents/Audio/Last/Langzeit offen. Keine DAW-/Prozess-/Sicherheitsänderung. Aktueller Handover:06_Musik/Bitwig API MCP Handover.md; Notenraster:06_Musik/Bitwig API MCP Notenraster Entwurf.md.\n${end}`;
 const a=previous.indexOf(start);let next;if(a<0)next=previous.trimEnd()+'\n\n'+note+'\n';else{const b=previous.indexOf(end,a);if(b<0||previous.indexOf(start,a+start.length)>=0)throw Error('STATUS_MARKER_INVALID');next=previous.slice(0,a)+note+previous.slice(b+end.length);}
 const backup='docs/second-brain-backups/'+stamp+'-AGENT_STATUS.md';await writeFile(backup,previous,{flag:'wx'});if(sha(await readFile(backup))!==sha(previous))throw Error('STATUS_BACKUP_MISMATCH');entry.backup=backup;entry.backupVerified=true;
 if(await readFile(target,'utf8')!==previous)throw Error('STATUS_CONCURRENT_CHANGE');
 await writeFile(target,next);entry.expectedSha256=sha(next);entry.actualSha256=sha(await readFile(target));entry.writeVerified=entry.expectedSha256===entry.actualSha256;
}catch(e){entry.errorCode=e.code||'STATUS_WRITE_OR_READBACK_FAILED';}
result.files.push(entry);result.allVerified=result.files.every(f=>f.writeVerified);await writeFile('docs/SECOND_BRAIN_NOTE_GRID_EXPORT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.allVerified)process.exitCode=1;
