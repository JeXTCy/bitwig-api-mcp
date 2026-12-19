import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/';
const proof=JSON.parse(await readFile('docs/NOTE_TRANSFORM_DRAFT_CURRENT_RUNTIME.json','utf8'));
if(proof.status!=='NOTE_TRANSFORM_DRAFT_AND_CURRENT_RUNTIME_RECORDED'||proof.liveDraftVerified!==false||proof.sourceIntegrated!==false)throw Error('Aktueller Notenbearbeitungsnachweis fehlt.');
const timestamp=new Date().toISOString(),stamp=timestamp.replaceAll(':','').replaceAll('.',''),result={timestamp,securityChanged:false,codexMemoriesModified:false,sourceBuildId:proof.sourceBuildId,projectName:proof.projectName,files:[]};
await mkdir('docs/second-brain-backups',{recursive:true});await mkdir('docs/second-brain-export-note-transform',{recursive:true});
async function put(target,data,name){
 const entry={target,writeVerified:false};
 try{
  let previous;try{previous=await readFile(target);}catch(error){if(error.code!=='ENOENT')throw error;}
  if(previous===undefined)await writeFile(target,data,{flag:'wx'});
  else if(sha(previous)!==sha(data)){
   const backup='docs/second-brain-backups/'+stamp+'-'+name;await writeFile(backup,previous,{flag:'wx'});if(sha(await readFile(backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');entry.backup=backup;entry.backupVerified=true;
   if(sha(await readFile(target))!==sha(previous))throw Error('VAULT_CONCURRENT_CHANGE');await writeFile(target,data);
  }
  entry.expectedSha256=sha(data);entry.actualSha256=sha(await readFile(target));entry.writeVerified=entry.actualSha256===entry.expectedSha256;
 }catch(e){entry.errorCode=e.code||e.message||'VAULT_WRITE_OR_READBACK_FAILED';}result.files.push(entry);
}
for(const[local,name]of [['HANDOVER.md','Bitwig API MCP Handover.md'],['docs/NOTE_TRANSFORM_DRAFT.md','Bitwig API MCP Notenbearbeitung Entwurf.md']]){const data=await readFile(local);await writeFile('docs/second-brain-export-note-transform/'+name,data);await put(vault+'06_Musik/'+name,data,name);}
const target=vault+'99_System/Agent_Status/AGENT_STATUS.md';
try{
 const previous=await readFile(target,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->';
 const note=`${start}\nBitwig API MCP ${timestamp}: Vollständiger51-Abschnitt-/729-Punkte-Auftrag ACTIVE, Abschluss nicht belegt. Source/Archiv/Installation/Native91e6, HTTP2d63, Build-Sperre. Projekt ${proof.projectName}, playing=${proof.playing}, Pending=${proof.nativePending}/${proof.httpPending}; Fixtures ausschließlich New1. OwnNode262196-Restart autorisiert, automatische Policy blocked by policy vor Ausführung; manuelles geschütztes scripts/restart-owned-http-91e6.ps1 angefragt, New1-Guard bleibt. Neue öffentliche moveStep/velocityScale/transposeClip/quantizeClip-Tooloperationen in gemeinsamer isolierter Kopie implementiert: all-target preflight, Collision-/Vorwert-/Root-/Kontextguards, Expressions-Readback, generische Coordinate-Invalidierung, known/partial/unknown/getter receipts. Gemeinsame Fehler-/Sitzungs-/Protokoll-/Ereignis-/Raster-/Transform-HTTP-Kopie138 Tests/63Tools, sechs Java-Public-API-Testklassen PASS,4 Beispiele Schema-validiert. Veröffentlichte Source62Tools unverändert; noch nicht integriert/installiert/live geprüft. Clipweite API-Befehle known-executed/verified=false, vollständiger Clip-/Startnachweis unbewiesen. Keine DAW-/Prozess-/Sicherheitsänderung. Handover:06_Musik/Bitwig API MCP Handover.md; neuer Entwurf:06_Musik/Bitwig API MCP Notenbearbeitung Entwurf.md.\n${end}`;
 const a=previous.indexOf(start);let next;if(a<0)next=previous.trimEnd()+'\n\n'+note+'\n';else{const b=previous.indexOf(end,a);if(b<0||previous.indexOf(start,a+start.length)>=0)throw Error('STATUS_MARKER_INVALID');next=previous.slice(0,a)+note+previous.slice(b+end.length);}
 if(await readFile(target,'utf8')!==previous)throw Error('STATUS_CONCURRENT_CHANGE');await put(target,Buffer.from(next),'AGENT_STATUS.md');
}catch(e){result.files.push({target,writeVerified:false,errorCode:e.code||e.message||'STATUS_FAILED'});}
result.allVerified=result.files.length===3&&result.files.every(f=>f.writeVerified);await writeFile('docs/SECOND_BRAIN_NOTE_TRANSFORM_EXPORT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.allVerified)process.exitCode=1;
