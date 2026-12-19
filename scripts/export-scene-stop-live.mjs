import {readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub',exportDir='docs/second-brain-export-scene-stop-live';
const current=await readFile('docs/CURRENT_STATUS.md','utf8'),handover=await readFile('HANDOVER.md','utf8'),report=JSON.parse(await readFile('docs/SCENE_STOP_INSTALLATION_RESOLVED.json','utf8'));
if(report.status!=='SCENE_STOP_INSTALLATION_AND_LIVE_VERIFIED'||!report.sceneStopLiveVerified||report.baselineComplete)throw Error('Datierter scoped Nachweis fehlt.');
await mkdir(exportDir,{recursive:true});
const section='## Bitwig API MCP – datierter Scene-Stopp-Nachweis\n\n'+current.replace(/^# Aktueller Prüfstand\s*/,'')+'\n\nÜbergabe [[06_Musik/Bitwig API MCP Handover]].\n';
await writeFile(exportDir+'/STATUS_APPEND.md',section);await writeFile(exportDir+'/Bitwig API MCP Handover.md',handover);
await copyFile('docs/CURRENT_STATUS.md',exportDir+'/CURRENT_STATUS.md');await copyFile('docs/FULL_GOAL_AUDIT.md',exportDir+'/FULL_GOAL_AUDIT.md');
const sha=text=>createHash('sha256').update(text).digest('hex'),result={timestamp:new Date().toISOString(),sourceBuildId:report.newSourceBuildId,testedBuildId:report.testedBuildId,sceneStopLiveVerified:true,baselineComplete:false,securitySettingsChanged:false,targets:[],exportDirectory:exportDir};
async function put(relative,next){
 const path=vault+'/'+relative,entry={path,writeVerified:false};result.targets.push(entry);
 try{
  const old=await readFile(path,'utf8').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  if(old!==next){
   if(await stat(path).catch(()=>null)){entry.backup=path+'.backup-scene-stop-live-'+Date.now();await copyFile(path,entry.backup);if(sha(await readFile(entry.backup,'utf8'))!==sha(old))throw Error('BACKUP_READBACK_MISMATCH');}
   await writeFile(path,next);
  }
  const actual=await readFile(path,'utf8');entry.expectedSha256=sha(next);entry.actualSha256=sha(actual);entry.writeVerified=actual===next;if(!entry.writeVerified)throw Error('READBACK_MISMATCH');
 }catch(e){entry.error=e.code||e.message;}
}
await put('06_Musik/Bitwig API MCP Handover.md',handover);
const statusPath='99_System/Agent_Status/AGENT_STATUS.md',old=await readFile(vault+'/'+statusPath,'utf8'),start='<!-- bitwig-api-mcp:start -->',end='<!-- bitwig-api-mcp:end -->',first=old.indexOf(start),last=first<0?-1:old.indexOf(end,first);
if(first>=0&&last<0)throw Error('STATUS_MARKER_INVALID');
const replacement=start+'\n'+section+'\n'+end;
await put(statusPath,first<0?old+'\n\n'+replacement+'\n':old.slice(0,first)+replacement+old.slice(last+end.length));
for(const[dir,file,type]of[['Agent_Memory','Bitwig API MCP - Readback.md','agent-memory'],['Decisions','2026-10-04 Bitwig API MCP - Native HTTP.md','decision'],['Changelog','2026-10-04 Bitwig API MCP.md','changelog']])await put('99_System/'+dir+'/'+file,`---\ntype: ${type}\nproject: Bitwig API MCP\nstatus: active\nupdated: 2026-10-04\nevidence_class: runtime_verified_scoped_and_new_local_fix\ntested_build: ${report.testedBuildId}\nsource_build: ${report.newSourceBuildId}\nscene_stop_live_verified: true\nbaseline_complete: false\ntags: [bitwig, mcp, java]\n---\n\n${section}`);
result.allWritesVerified=result.targets.length===5&&result.targets.every(t=>t.writeVerified);
await writeFile('docs/SECOND_BRAIN_SCENE_STOP_LIVE_EXPORT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(!result.allWritesVerified)process.exitCode=1;
