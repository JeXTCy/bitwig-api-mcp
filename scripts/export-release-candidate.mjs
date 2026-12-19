import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/';
const proof=JSON.parse(await readFile('docs/RELEASE_CANDIDATE_PARITY_VERIFICATION.json','utf8'));
const build=JSON.parse((await readFile('docs/RELEASE_CANDIDATE_BUILD_VERIFICATION.json','utf8')).replace(/^\uFEFF/,''));
if(proof.status!=='COMBINED_RELEASE_CANDIDATE_PARITY_AND_RUNTIME_RECORDED'||proof.candidateInstalled!==false||proof.liveCandidateVerified!==false||proof.goalComplete!==false||build.status!=='COMBINED_RELEASE_CANDIDATE_BUILD_PASS'||build.buildId!==proof.candidateBuildId||proof.nodeTests!==204)throw Error('Release-Nachweise fehlen oder ihr Umfang hat sich geändert.');
if(sha(await readFile(proof.candidateArchive))!==proof.candidateArchiveSha256||sha(await readFile(build.testLog))!==build.testLogSha256)throw Error('Release-Archiv oder Testlog verändert.');
const timestamp=new Date().toISOString(),stamp=timestamp.replaceAll(':','').replaceAll('.','');
const result={timestamp,status:'RELEASE_CANDIDATE_SECOND_BRAIN_EXPORT',securityChanged:false,codexMemoriesModified:false,candidateBuildId:proof.candidateBuildId,proofTimestamp:proof.timestamp,files:[]};
await mkdir('docs/second-brain-backups',{recursive:true});await mkdir('docs/second-brain-export-release-candidate',{recursive:true});
async function put(target,data,name){
 const entry={target,writeVerified:false};
 try{
  let previous;try{previous=await readFile(target);}catch(error){if(error.code!=='ENOENT')throw error;}
  if(previous===undefined)await writeFile(target,data,{flag:'wx'});
  else if(sha(previous)!==sha(data)){
   const backup='docs/second-brain-backups/'+stamp+'-'+name;await writeFile(backup,previous,{flag:'wx'});
   if(sha(await readFile(backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');entry.backup=backup;entry.backupVerified=true;
   if(sha(await readFile(target))!==sha(previous))throw Error('VAULT_CONCURRENT_CHANGE');await writeFile(target,data);
  }
  entry.expectedSha256=sha(data);entry.actualSha256=sha(await readFile(target));entry.writeVerified=entry.actualSha256===entry.expectedSha256;
 }catch(error){entry.errorCode=error.code||error.message||'VAULT_WRITE_OR_READBACK_FAILED';}result.files.push(entry);
}
for(const[local,name]of [['HANDOVER.md','Bitwig API MCP Handover.md'],['docs/RELEASE_CANDIDATE.md','Bitwig API MCP Release-Kandidat.md']]){
 const data=await readFile(local);await writeFile('docs/second-brain-export-release-candidate/'+name,data);await put(vault+'06_Musik/'+name,data,name);
}
const target=vault+'99_System/Agent_Status/AGENT_STATUS.md';
try{
 const previous=await readFile(target,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->';
 const note=`${start}\nBitwig API MCP ${timestamp}: Gesamtauftrag51Abschnitte/729Punkte ACTIVE, Abschluss unbewiesen. Eigenständiger kombinierter Release-Kandidat ${proof.candidateBuildId.slice(0,12)} gebaut:204 Node-Tests und6 Java-Testklassen PASS,63Tools,48 offline schema-/HTTP-geprüfte Beispiele,72 Dateien/Lock-SourceHash PASS. Fehler/Sitzungen/Protokoll/Audit/Ereignisse/Notenraster/Notentransforms in tatsächlichen Kandidatenmodulen integriert. Archiv520939Byte/SHA256 ${proof.candidateArchiveSha256}; Service/Build-ID geprüft, keine Test-/Bitwigklassen;38 Source-Paritätsbelege. Echter temporärer TCP/HTTP-Build-Grenztest gegen Mock, kein Bitwig-Nachweis. Kandidat nicht installiert oder dauerhaft gestartet/live geprüft. Veröffentlichte ParentSource/Archiv/Installation/Native91e6 unverändert; HTTP2d63, Build-Sperre. Letzte Runtime-Lesung ${proof.timestamp}: Projekt ${proof.projectName}, playing=${proof.playing}, Pending=${proof.nativePending}/${proof.httpPending}; eigene Fixtures ausschließlich New1. Eigener Node262196-Neustart autorisiert, automatische Richtlinienprüfung blocked by policy vor Ausführung. Manuelles geschütztes scripts/restart-owned-http-91e6.ps1 bereits angefragt, New1-Guard bleibt. Kandidateninstallation würde dessen91e6-Archivguard verändern; erst diesen konkreten Grenzschritt klären. Alle14Events, vollständige lange Clips/absolute Rasterkoordinaten/StepSize-Getter und übrige API-/Audio-/Last-/Langzeitabnahme offen; ganze Clip-Befehle verified=false. Keine DAW-/Prozess-/Sicherheitsänderung. Handover:06_Musik/Bitwig API MCP Handover.md; Release-Bericht:06_Musik/Bitwig API MCP Release-Kandidat.md.\n${end}`;
 const a=previous.indexOf(start);let next;
 if(a<0)next=previous.trimEnd()+'\n\n'+note+'\n';else{const b=previous.indexOf(end,a);if(b<0||previous.indexOf(start,a+start.length)>=0||previous.indexOf(end,b+end.length)>=0)throw Error('STATUS_MARKER_INVALID');next=previous.slice(0,a)+note+previous.slice(b+end.length);}
 if(await readFile(target,'utf8')!==previous)throw Error('STATUS_CONCURRENT_CHANGE');await put(target,Buffer.from(next),'AGENT_STATUS.md');
}catch(error){result.files.push({target,writeVerified:false,errorCode:error.code||error.message||'STATUS_FAILED'});}
result.allVerified=result.files.length===3&&result.files.every(f=>f.writeVerified);
await writeFile('docs/SECOND_BRAIN_RELEASE_CANDIDATE_EXPORT.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result));if(!result.allVerified)process.exitCode=1;
