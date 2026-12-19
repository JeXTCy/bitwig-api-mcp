import {readFile,writeFile,rename,unlink,open} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {browserBudgetStage} from './browser-budget-native-driver.mjs';
import {requireNativeCandidate,requireBrowserAcceptance} from './browser-budget-verification-core.mjs';

const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const journalPath=join(root,'logs/acceptance-browser-budget-79be29.json'),lockPath=journalPath+'.lock',proofPath=join(root,'docs/BROWSER_BUDGET_NATIVE_READBACK.json');
const stage=process.argv[2];let owned,lock,journal,lifecycle;
try{
 const release=await json(join(root,'docs/CURRENT_RELEASE.json')),candidate=await json(join(root,'docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'));
 assert.equal(release.buildId,candidate.buildId,'Kandidat noch nicht ausgewählt; keine native Änderung');assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);
 const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
 const {createQuietHealthReader}=await import(pathToFileURL(join(candidate.directory,'scripts/quiet-health.mjs')));
 const health=createQuietHealthReader({read:async()=>{const r=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();}}).health;
 requireNativeCandidate(release,candidate,await health());
 // An exclusive on-disk lock survives a process crash. Never remove an old
 // lock automatically: it might represent another live writer.
 lock=await open(lockPath,'wx');await lock.writeFile(JSON.stringify({pid:process.pid,stage,timestamp:new Date().toISOString()})+'\n');await lock.sync();
 journal=await json(journalPath).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
 if(stage==='init')assert.equal(journal,null,'Vorhandenes Journal nicht überschreiben');
 const client=new Client({name:'browser-budget-owned-native-stage',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
 const {ownedSession}=await import(pathToFileURL(join(candidate.directory,'scripts/owned-session.mjs')));owned=ownedSession(client,transport);
 const persist=async value=>{
  journal=value;const temporary=journalPath+'.'+randomUUID()+'.tmp',handle=await open(temporary,'wx');
  try{await handle.writeFile(JSON.stringify(value,null,2)+'\n');await handle.sync();}finally{await handle.close();}
  await rename(temporary,journalPath);
 };
 let result;
 try{await client.connect(transport);result=await browserBudgetStage({stage,journal,release,candidate,health,persist,call:async(name,args={})=>{const r=await owned.client.callTool({name,arguments:args});assert.ok(r.structuredContent,'Strukturierte Antwort fehlt');return r.structuredContent;}});}finally{
  try{lifecycle=await owned.close();}catch{
   if(journal){journal.sessions.push({stage,ownSessionTerminated:false,unresolvedRequests:null,closeOutcomeUnknown:true});await persist(journal);}throw Error('SESSION_CLOSE_UNKNOWN');
  }
  if(journal){journal.sessions.push({stage,...lifecycle});await persist(journal);}
 }
 assert.equal(lifecycle.unresolvedRequests,0);assert.equal(lifecycle.ownSessionTerminated,true);
 if(stage==='finish'){
  const after=await health();requireNativeCandidate(release,candidate,after);assert.equal(after.state.extensionInstanceId,journal.extensionInstanceId);assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);
  assert.ok(journal.sessions.every(s=>s.ownSessionTerminated===true&&s.unresolvedRequests===0),'Offene frühere Sitzung: kein PASS-Beleg');
  const proof={...journal,timestamp:new Date().toISOString(),status:'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS',journalPath,journalSha256:sha(await readFile(journalPath)),driverSha256:sha(await readFile(join(root,'scripts/browser-budget-native-driver.mjs'))),cliSha256:sha(await readFile(new URL(import.meta.url))),sessionLifecycle:lifecycle,fullGoalComplete:false,atomic:false,resultSetIdentityVerified:false,scope:'Native Budget-Unterbrechung und Fortsetzung bis zu1024 Namen, zwei getrennte Namensrücklesungen, eigener leerer Track entfernt und Mixer/Auswahl/Transportbaseline bestätigt. Keine globale Katalogidentität, Arranger-Inhaltsinventur oder akustische Abnahme. Auswahlbeobachtung zeitlich; primärer Track im Controller bewacht, kein atomarer Ausschluss paralleler Editor-/Mixer-Auswahländerungen.'};
  requireBrowserAcceptance(proof,candidate.buildId,after.state.extensionInstanceId);await writeFile(proofPath,JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
 }
 console.log(JSON.stringify({stage,phase:result?.phase??journal?.phase,buildId:candidate.buildId,ownSessionTerminated:lifecycle.ownSessionTerminated,nativePassReportWritten:stage==='finish',fullGoalComplete:false}));
}catch{
 // Do not print raw SDK errors, headers, credentials or arbitrary DAW data.
 console.error('Browserabnahme abgewiesen oder unvollständig. Journal und Build-/Instanzbindung prüfen; unbekannte Änderungen nicht wiederholen.');process.exitCode=1;
}finally{if(lock){await lock.close();await unlink(lockPath);}}
