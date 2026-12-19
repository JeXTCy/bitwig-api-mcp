import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const root='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/';
const current=JSON.parse(await readFile('docs/SCENE_VIEWPORT_INSTALLATION_RESOLVED.json','utf8'));
const stamp=new Date().toISOString().replaceAll(':','').replaceAll('.','');
const continuation=`\n\n## Aktueller Installationsstand ${current.timestamp}\n\nSource/Archiv/Installation und tatsächlich verbundener Native-Host91e6 bestätigt,511023 Byte und SHA256 ${current.installedSha256}. HTTP ${current.httpBuildId}; buildMatches=${current.buildMatches}, native/HTTP pending=${current.nativePending}/${current.httpPending}, New1 stopped. Agent-Neustart des eigenen Node262196 trotz ausdrücklicher Freigabe vor Ausführung mit blocked by policy abgewiesen, keine genauere Begründung. Geschütztes manuelles Skript scripts/restart-owned-http-91e6.ps1 vorbereitet; Benutzer um Ausführung gebeten. Kein Bitwig-Neustart/Sicherheitsänderung. Neuer Leer-Scene-Fenstertest scripts/runtime-scene-viewport-91e6.mjs vorbereitet, bisher Build-Unterschied vor MCP-Verbindung abgewiesen, kein Journal/Mutationsrequest. Entwürfe bleiben separat, vollständiger51-Abschnitt-Auftrag offen. Verbindlicher aktueller Fortsetzungsstand: Projekt HANDOVER.md/CURRENT_STATUS.md und docs/SCENE_VIEWPORT_INSTALLATION_RESOLVED.json. Ältere2d63-Nachweise behalten ihren datierten Umfang.\n`;
const targets=[
 {name:'Bitwig API MCP Handover.md',data:await readFile('HANDOVER.md','utf8')},
 {name:'Bitwig API MCP Echtzeitereignisse Entwurf.md',data:await readFile('docs/REALTIME_EVENTS_DRAFT.md','utf8')+continuation},
 {name:'Bitwig API MCP Fehlervertrag Entwurf.md',data:await readFile('docs/ERROR_CONTRACT_DRAFT.md','utf8')+continuation}
];
await mkdir('docs/second-brain-backups',{recursive:true});
await mkdir('docs/second-brain-export-91e6-continuation',{recursive:true});
const report={timestamp:new Date().toISOString(),securityChanged:false,codexMemoriesModified:false,sourceBuildId:current.sourceBuildId,httpBuildId:current.httpBuildId,nativeBuildId:current.nativeBuildId,files:[]};
for(const item of targets){
 const target=root+item.name,entry={target,writeVerified:false,backupVerified:false};
 await writeFile('docs/second-brain-export-91e6-continuation/'+item.name,item.data);
 try{
  const previous=await readFile(target).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  if(previous&&sha(previous)!==sha(item.data)){
   const backup='docs/second-brain-backups/'+stamp+'-'+item.name;
   await writeFile(backup,previous,{flag:'wx'});
   if(sha(await readFile(backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');
   entry.backup=backup;entry.backupVerified=true;
  }
  if(!previous||sha(previous)!==sha(item.data))await writeFile(target,item.data,previous?{}:{flag:'wx'});
  entry.expectedSha256=sha(item.data);entry.actualSha256=sha(await readFile(target));
  entry.writeVerified=entry.actualSha256===entry.expectedSha256;
  if(!entry.writeVerified)throw Error('VAULT_READBACK_MISMATCH');
 }catch(e){entry.errorCode=e.code||'WRITE_OR_READBACK_FAILED';}
 report.files.push(entry);
}
report.allVerified=report.files.every(f=>f.writeVerified);
await writeFile('docs/SECOND_BRAIN_91E6_CONTINUATION_EXPORT.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));if(!report.allVerified)process.exitCode=1;
