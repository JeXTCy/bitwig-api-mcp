import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/';
const proof=JSON.parse(await readFile('docs/NATIVE_EVENT_INTEGRATION_DRAFT_VERIFICATION.json','utf8'));
if(proof.status!=='NATIVE_NODE_HTTP_EVENT_DRAFT_INTEGRATION_PASS'||proof.liveNamedBitwigEventsVerified!==false||proof.productionSourceIntegrated!==false)throw Error('Entwurfs-Nachweis fehlt oder Umfang verändert.');
const timestamp=new Date().toISOString(),stamp=timestamp.replaceAll(':','').replaceAll('.','');
const result={timestamp,securityChanged:false,codexMemoriesModified:false,sourceBuildId:proof.sourceBuildId,files:[]};
await mkdir('docs/second-brain-backups',{recursive:true});await mkdir('docs/second-brain-export-native-events',{recursive:true});
const targets=[{target:vault+'06_Musik/Bitwig API MCP Handover.md',local:'HANDOVER.md',name:'Bitwig API MCP Handover.md'},{target:vault+'06_Musik/Bitwig API MCP Echtzeitereignisse Entwurf.md',local:'docs/NATIVE_EVENTS_DRAFT.md',name:'Bitwig API MCP Echtzeitereignisse Entwurf.md'}];
for(const t of targets){
 const data=await readFile(t.local,'utf8');await writeFile('docs/second-brain-export-native-events/'+t.name,data);
 const entry={target:t.target,writeVerified:false};
 try{
  const previous=await readFile(t.target);if(sha(previous)!==sha(data)){
   const backup='docs/second-brain-backups/'+stamp+'-'+t.name;await writeFile(backup,previous,{flag:'wx'});
   if(sha(await readFile(backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');entry.backup=backup;entry.backupVerified=true;await writeFile(t.target,data);
  }
  entry.expectedSha256=sha(data);entry.actualSha256=sha(await readFile(t.target));entry.writeVerified=entry.expectedSha256===entry.actualSha256;
 }catch(e){entry.errorCode=e.code||'VAULT_WRITE_OR_READBACK_FAILED';}
 result.files.push(entry);
}
const statusTarget=vault+'99_System/Agent_Status/AGENT_STATUS.md',entry={target:statusTarget,writeVerified:false};
try{
 const previous=await readFile(statusTarget,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->';
 const note=`${start}\nBitwig API MCP ${timestamp}: Gesamtauftrag51Abschnitte/729Punkte ACTIVE, vollständiger Abschluss unbewiesen. Source/Archiv/Installation/Native91e6; HTTP2d63, Build-Sperre. Eigener Node-Neustart ausdrücklich freigegeben, Auto-Review blocked by policy vor Ausführung; manuelle Ausführung scripts/restart-owned-http-91e6.ps1 angefragt. Native/Node/Ereignis-Entwurf in getrennten Kopien geprüft:19 Node-Tests, Java-Public-API-Compile/Interface-Mocks, Java→Node→echtes Loopback-SSE; kombinierte Fehler-/Sitzungs-/Ereignis-Preview133 bestehendeTests+1 Integrationstest. Noch nicht produktiv integriert oder in Bitwig live abgenommen. Keine neue DAW-Mutation/alteRecovery/Bitwig-Neustart/Sicherheitsänderung. Vollständiger aktueller Handover:06_Musik/Bitwig API MCP Handover.md; Ereignisnotiz:06_Musik/Bitwig API MCP Echtzeitereignisse Entwurf.md.\n${end}`;
 const a=previous.indexOf(start);let next;
 if(a<0)next=previous.trimEnd()+'\n\n'+note+'\n';else{const b=previous.indexOf(end,a);if(b<0||previous.indexOf(start,a+start.length)>=0)throw Error('STATUS_MARKER_INVALID');next=previous.slice(0,a)+note+previous.slice(b+end.length);}
 const backup='docs/second-brain-backups/'+stamp+'-AGENT_STATUS.md';await writeFile(backup,previous,{flag:'wx'});
 if(sha(await readFile(backup))!==sha(previous))throw Error('STATUS_BACKUP_MISMATCH');entry.backup=backup;entry.backupVerified=true;
 await writeFile(statusTarget,next);entry.expectedSha256=sha(next);entry.actualSha256=sha(await readFile(statusTarget));entry.writeVerified=entry.actualSha256===entry.expectedSha256;
}catch(e){entry.errorCode=e.code||'STATUS_WRITE_OR_READBACK_FAILED';}
result.files.push(entry);result.allVerified=result.files.every(f=>f.writeVerified);
await writeFile('docs/SECOND_BRAIN_NATIVE_EVENT_INTEGRATION_EXPORT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.allVerified)process.exitCode=1;
