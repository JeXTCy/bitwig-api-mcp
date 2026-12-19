import {readFile,writeFile,stat,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const currentPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',c=await json(currentPath);
assert.equal(c.status,'STATUS_WIRE_HELD_TEST_AUTHORIZED_CLOSED_NEW1_OPEN');
const logPath='C:/Users/JeXTCy-Razer/AppData/Local/Bitwig Studio/BitwigStudio.log',log=await readFile(logPath),logStat=await stat(logPath),lines=log.toString('utf8').split(/\r?\n/);
// Keep only known diagnostic categories and timestamps; do not copy unrelated application/user data.
const parsed=lines.flatMap((line,index)=>{const m=line.match(/^\[(2026-10-16 \d\d:\d\d:\d\d\.\d+) ([^\]]+)\] (.*)$/);return m?[{line:index+1,localTime:m[1],category:m[2],text:m[3]}]:[];});
const near=parsed.filter(r=>r.localTime>='2026-10-16 16:36:00'&&r.localTime<='2026-10-16 16:39:00');
const projectOpen=parsed.filter(r=>r.text==='Projekt MCP TEST Context Regression 20261016 öffnen…: ').map(r=>({line:r.line,localTime:r.localTime,kind:'owned_test_open_notification'}));
const clockEvents=parsed.filter(r=>r.localTime>='2026-10-16 16:30:00'&&r.text==='Clocks drifted apart and have been resynced').map(r=>({line:r.line,localTime:r.localTime,kind:'platform_clock_resync'}));
const extPath='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java',ext=await readFile(extPath),extLines=ext.toString('utf8').split(/\r?\n/),idLine=extLines.findIndex(l=>l.includes('final String extensionInstanceId=UUID.randomUUID().toString();'))+1;
assert.ok(idLine>0);
const crashPath='C:/Users/JeXTCy-Razer/AppData/Local/Bitwig Studio/engine-crash-report',crashFiles=[];
for(const name of await readdir(crashPath)){const s=await stat(crashPath+'/'+name);if(s.isFile())crashFiles.push({name,bytes:s.size,lastWriteUtc:s.mtime.toISOString()});}
const reportPath='docs/STATUS_WIRE_RECORDED_DISCONNECT_LOG_DIAGNOSIS_20261016.json';
const report={timestamp:new Date().toISOString(),status:'OFFLINE_RECORDED_DISCONNECT_CAUSE_STILL_UNKNOWN',terminalReadUtc:'2026-10-16T14:37:08.176Z',correspondingBerlinLocalTime:'2026-10-16 16:37:08.176',logSnapshot:{path:logPath,sha256:sha(log),bytes:log.length,lastWriteUtc:logStat.mtime.toISOString(),firstTimestamp:parsed[0]?.localTime,lastTimestamp:parsed.at(-1)?.localTime,entriesInTerminalWindow:near.length,terminalWindowLocal:['2026-10-16 16:36:00','2026-10-16 16:39:00'],ownedProjectOpenNotifications:projectOpen,platformClockResyncEvents:clockEvents},sourceEvidence:{path:extPath,sha256:sha(ext),instanceIdInitializerLine:idLine,instanceIdFinalRandomPerExtensionObject:true,meaning:'Changed UUID establishes a different Extension object, rather than only a TCP reconnect. The object reconstruction trigger is not established.'},existingEngineCrashArtifacts:crashFiles,limitations:['Application log contains no entry in the examined terminal window; absence does not exclude a buffered or unlogged controller lifecycle failure.','Clock resync messages are observations only, not proof of causation.','Existing engine-crash-report artifacts precede this regression; no current engine crash is inferred.','No exception, timeout root cause, user action, file watcher reload, or host lifecycle trigger has been independently established.'],nativeCallsAdded:0,sourceChanged:false,buildPerformed:false,extensionChanged:false,bitwigRestarted:false,unknownPreserved:true,new1Untouched:true};
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const note=`\n\nOffline-Nachprüfung lokaler Logs: **${reportPath}**. Im Anwendungslog keine Einträge im lokalen Abbruchfenster16:36–16:39; Uhr-Resync-Meldungen vor/nachher sind kein Kausalnachweis. UUID wird als finales Feld pro Extensionobjekt erzeugt: Instanzwechsel belegt ein anderes Objekt, aber nicht dessen Auslöser. Vorhandene Engine-Crash-Belege sind älter. Ursache bleibt UNKNOWN; keine spekulative Produktänderung, kein Build oder nativer Wiederholungsversuch.\n`;
for(const d of c.documents){const b=await readFile(d.path);assert.equal(sha(b),d.sha256,d.path);const text=b.toString('utf8'),marker='<!-- status-wire-cluster-current:end -->';assert.ok(text.includes(marker));await writeFile(d.path,text.replace(marker,note+marker));d.sha256=sha(await readFile(d.path));}
c.offlineDisconnectDiagnosis=reportPath;c.timestamp=new Date().toISOString();c.handoverSha256=sha(await readFile(c.handover));await writeFile(currentPath,JSON.stringify(c,null,2)+'\n');
for(const d of c.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);
assert.equal(sha(await readFile('docs/STATUS_WIRE_RESUMED_BRIDGE_20261016.ndjson')),(await json('docs/STATUS_WIRE_NATIVE_DISCONNECT_HOLD_20261016.json')).bridgeSha256);
console.log(JSON.stringify({status:report.status,entriesInTerminalWindow:near.length,documentsVerified:c.documents.length,nativeCallsAdded:0,sourceChanged:false,new1Untouched:true}));
