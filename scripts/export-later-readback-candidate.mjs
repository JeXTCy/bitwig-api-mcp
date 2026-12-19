import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const build=await json('docs/LATER_READBACK_CANDIDATE_BUILD_VERIFICATION.json'),parity=await json('docs/LATER_READBACK_CANDIDATE_PARITY_VERIFICATION.json'),audit=await json('docs/FULL_GOAL_AUDIT.json');
if(build.status!=='LATER_READBACK_CANDIDATE_BUILD_PASS'||parity.status!=='LATER_READBACK_CANDIDATE_PARITY_PASS'||build.buildId!==parity.buildId||audit.laterReadbackCandidate?.buildId!==build.buildId||audit.totalSections!==51||audit.totalExtractedItems!==729||build.candidateInstalled!==false||build.liveCandidateVerified!==false)throw Error('Nachweise unpassend.');
for(const [p,h]of [[build.archive,build.archiveSha256],[build.testLog,build.testLogSha256]])if(sha(await readFile(p))!==h)throw Error('Archiv/Log verändert.');
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/',timestamp=new Date().toISOString(),stamp=timestamp.replaceAll(':','').replaceAll('.',''),files=[];
await mkdir('docs/second-brain-backups',{recursive:true});await mkdir('docs/second-brain-export-readback',{recursive:true});
async function put(target,data,name){
 let previous;try{previous=await readFile(target);}catch(e){if(e.code!=='ENOENT')throw e;}
 const entry={target};
 if(previous===undefined)await writeFile(target,data,{flag:'wx'});
 else if(sha(previous)!==sha(data)){
  entry.backup='docs/second-brain-backups/'+stamp+'-'+name;await writeFile(entry.backup,previous,{flag:'wx'});
  if(sha(await readFile(entry.backup))!==sha(previous))throw Error('BACKUP_READBACK_MISMATCH');entry.backupVerified=true;
  if(sha(await readFile(target))!==sha(previous))throw Error('SECOND_BRAIN_CONCURRENT_CHANGE');await writeFile(target,data);
 }
 entry.expectedSha256=sha(data);entry.actualSha256=sha(await readFile(target));entry.writeVerified=entry.expectedSha256===entry.actualSha256;if(!entry.writeVerified)throw Error('SECOND_BRAIN_READBACK_MISMATCH');files.push(entry);
}
for(const [from,name]of [['HANDOVER.md','Bitwig API MCP Handover.md'],['docs/LATER_READBACK_CANDIDATE.md','Bitwig API MCP Zentraler Readback.md']]){const raw=await readFile(from);await writeFile('docs/second-brain-export-readback/'+name,raw);await put(vault+'06_Musik/'+name,raw,name);}
const target=vault+'99_System/Agent_Status/AGENT_STATUS.md',old=await readFile(target,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->',a=old.indexOf(start),b=old.indexOf(end,a);
if(a<0||b<0||old.indexOf(start,a+start.length)>=0||old.indexOf(end,b+end.length)>=0)throw Error('STATUS_MARKER_INVALID');
const prefix=old.slice(0,a),suffix=old.slice(b+end.length);
const own=`${start}\nBitwig API MCP ${timestamp}: Gesamtauftrag51Abschnitte/729Punkte ACTIVE/unvollständig. Neuester gemeinsamer Readback-Kandidat ${build.buildId}:227NodeTests/13JavaKlassen/27neueChecks; vorherige25CommandEvidencechecks erhalten;66Tools/71Beispiele schema-geprüft. SourceHash89/Syntax74/Archiv/Service/Build PASS; ${parity.unchangedFiles.length}Basisdateien bytegleich/${parity.changedFiles.length}geändert-neu. Zentrale set/invoke/setDirect-Pfade brauchen zwei getrennte spätere Controller-Ticks und stabilen Projekt-Root mit Observerrevision/Targetscope; Mismatch setzt Folge zurück, Frist0/1Pass unverifiziert, beobachteter Scopeverlust bleibt terminal. Directparameterobserver-Map muss aktuell gebunden bleiben; kein erfundener Directgetter. Toleranz vorInvoke validiert, isPlaying allein beweist restart nicht. No-op ohneSetter mit späteremReadback, DryRun ohnePending. Echte Extensionexecute-/Pendingfunktionen mit öffentlichen Interface-Mocks geprüft; sechs neue nativeFixtures ohne neuenHTTP-/JavaTCP-/Bitwig-Roundtrip. Zwei Testfixturefehler dokumentiert/korrigiert, finalerBuildPASS. Archiv ${build.archiveBytes}Byte/SHA256 ${build.archiveSha256}; installierte91e6 und Basis2a68 erhalten, keine DAW-/Prozess-/Sicherheitsänderung. Runtime ${build.timestamp}: HTTP${build.httpBuildId.slice(0,12)}/Native${build.nativeBuildId.slice(0,12)},buildMatches=${build.buildMatches},${build.projectName},playing=${build.playing},Pending=${build.nativePending}/${build.httpPending}. OwnNode262196-Neustart autorisiert, automatischePolicy blocked by policy; bereits angefragter manueller91e6-Guard verlangtNew1/stopped. Kandidat nicht in konkretenGuardpfad installieren; eigeneFixtures nurNew1. VolleAPI-/Scope-/Readback-/Audio-/Last-/Langzeit-/Originalbaselineabnahme offen. Handover:06_Musik/Bitwig API MCP Handover.md; Bericht:06_Musik/Bitwig API MCP Zentraler Readback.md.\n${end}`;
if(await readFile(target,'utf8')!==old)throw Error('STATUS_CONCURRENT_CHANGE');await put(target,Buffer.from(prefix+own+suffix),'AGENT_STATUS.md');
const actual=await readFile(target,'utf8'),aa=actual.indexOf(start),bb=actual.indexOf(end,aa);if(actual.slice(0,aa)!==prefix||actual.slice(bb+end.length)!==suffix)throw Error('OTHER_AGENT_STATUS_CHANGED');
const report={timestamp,status:'LATER_READBACK_SECOND_BRAIN_EXPORT_PASS',buildId:build.buildId,files,otherAgentStatusPrefixSha256:sha(prefix),otherAgentStatusSuffixSha256:sha(suffix),otherAgentStatusUnchanged:true,allVerified:files.length===3&&files.every(f=>f.writeVerified),codexMemoriesModified:false};
await writeFile('docs/SECOND_BRAIN_LATER_READBACK_EXPORT.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,files:files.length,allVerified:report.allVerified,otherAgentStatusUnchanged:true}));
