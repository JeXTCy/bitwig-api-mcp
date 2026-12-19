import {readFile,writeFile,copyFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub';
const current=await readFile('docs/CURRENT_STATUS.md','utf8'),handover=await readFile('HANDOVER.md','utf8');
const installation=JSON.parse(await readFile('docs/SCENE_STOP_INSTALLATION.json','utf8'));
const section=`## Bitwig API MCP – aktueller Stand 2026-10-04\n\n${current.replace(/^# Aktueller Prüfstand\s*/, '')}\n\nÜbergabe [[06_Musik/Bitwig API MCP Handover]]. Neue Scene-Stopp-Implementierung lokal geprüft, keine neue Live-Abnahme. Historische native Tests behalten Originalbuild6ce.\n`;
const exportDir='docs/second-brain-export-scene-stop';await mkdir(exportDir,{recursive:true});
await writeFile(exportDir+'/STATUS_APPEND.md',section);await writeFile(exportDir+'/Bitwig API MCP Handover.md',handover);
const sha=t=>createHash('sha256').update(t).digest('hex');
const result={timestamp:new Date().toISOString(),sourceBuildId:installation.sourceBuildId,loadedBuildId:installation.loadedBuildId,newToolLiveVerified:false,targets:[],securitySettingsChanged:false};
async function put(relative,next) {
  const path=vault+'/'+relative,old=await readFile(path,'utf8').catch(()=>null),entry={path,writeVerified:false};result.targets.push(entry);
  try {
    if(old!==next) {
      if(await stat(path).catch(()=>null)){entry.backup=path+'.backup-scene-stop-'+Date.now();await copyFile(path,entry.backup);if(sha(await readFile(entry.backup,'utf8'))!==sha(old))throw Error('BACKUP_READBACK_MISMATCH');}
      await writeFile(path,next);
    }
    const actual=await readFile(path,'utf8');entry.expectedSha256=sha(next);entry.actualSha256=sha(actual);entry.writeVerified=actual===next;if(!entry.writeVerified)throw Error('READBACK_MISMATCH');
  } catch(e) {entry.error=e.code||e.message;}
}
await put('06_Musik/Bitwig API MCP Handover.md',handover);
const statusPath='99_System/Agent_Status/AGENT_STATUS.md',old=await readFile(vault+'/'+statusPath,'utf8');
const start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->';
const first=old.indexOf(start),last=first<0?-1:old.indexOf(end,first);
if(first>=0&&last<0)throw Error('STATUS_MARKER_INVALID');
const replacement=start+'\n'+section+'\n'+end;
await put(statusPath,first<0?old+'\n\n'+replacement+'\n':old.slice(0,first)+replacement+old.slice(last+end.length));
for(const[dir,file,type]of[['Agent_Memory','Bitwig API MCP - Readback.md','agent-memory'],['Decisions','2026-10-04 Bitwig API MCP - Native HTTP.md','decision'],['Changelog','2026-10-04 Bitwig API MCP.md','changelog']]) {
  await put('99_System/'+dir+'/'+file,`---\ntype: ${type}\nproject: Bitwig API MCP\nstatus: active\nupdated: 2026-10-04\nevidence_class: local_tests_and_historical_runtime\nsource_build: ${installation.sourceBuildId}\nloaded_build: ${installation.loadedBuildId}\nnew_tool_live_verified: false\ntags: [bitwig, mcp, java]\n---\n\n${section}`);
}
result.allWritesVerified=result.targets.length===5&&result.targets.every(t=>t.writeVerified);
await writeFile('docs/SECOND_BRAIN_SCENE_STOP_PREPARATION_EXPORT.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));if(!result.allWritesVerified)process.exitCode=1;
