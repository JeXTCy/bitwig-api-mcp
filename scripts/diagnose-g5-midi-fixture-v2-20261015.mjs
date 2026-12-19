import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {join,relative,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const snapshot=await json('docs/G5_SECOND_BUILD_FAILURE_SNAPSHOT_20261015.json');
assert.equal(snapshot.terminal.exitCode,1);for(const f of snapshot.files)assert.equal(sha(await readFile(f.backup)),f.sha256);
const root=resolve('release-candidates/note-preflight-evidence-20261010');
const runtime=await json(join(snapshot.destination,'docs/midi-file-runtime.json'));
const attempt=await json(join(snapshot.destination,'docs/midi-file-attempt-stateless-selection-dry.json'));
assert.equal(attempt.commands.some(c=>c.op!=='read'&&c.op!=='notes'),false);
const cp=runtime.classpath.split(';').map(p=>p.startsWith(join(root,'build'))?join(snapshot.destination,relative(root,p)):p).join(';');
const destination=resolve('builds/g5-midi-fixture-diagnosis-v2-20261015');await mkdir(destination);
const report={timestamp:new Date().toISOString(),status:'ISOLATED_PRESERVED_MIDI_FIXTURE_DIAGNOSIS_STARTED',sourceSnapshot:'docs/G5_SECOND_BUILD_FAILURE_SNAPSHOT_20261015.json',nativeBitwigConnected:false,productionBridgeInstantiated:false,requestListSha256:sha(Buffer.from(JSON.stringify(attempt.commands))),runs:[],concurrency:4,fullBuilds:0,extensionSwaps:0,bitwigRestarts:0,fullGoalComplete:false};
const reportPath='docs/G5_MIDI_FIXTURE_ISOLATED_DIAGNOSIS_V2_20261015.json';await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
async function run(index){
 const r={index,fixtureIsNewAndIsolated:true,startedAt:new Date().toISOString(),enteredNoteSetterCommands:0,commands:[],stderr:'',stdoutProtocolErrors:[]};report.runs.push(r);
 const child=spawn(runtime.java,['-cp',cp,runtime.mainClass,'--stdio','selection'],{stdio:['pipe','pipe','pipe'],windowsHide:true});
 const lines=createInterface({input:child.stdout}),queue=[],exit=once(child,'exit');let stopped=false;
 child.stderr.on('data',b=>{r.stderr=(r.stderr+b.toString()).slice(-16384);});
 child.on('error',e=>{r.spawnError={code:e.code};for(const q of queue.splice(0))q.reject(e);});
 child.on('exit',(code,signal)=>{stopped=true;r.exitCode=code;r.signal=signal;for(const q of queue.splice(0))q.reject(Error('FIXTURE_EXITED_BEFORE_RESPONSE'));});
 lines.on('line',line=>{const q=queue.shift();if(!q){r.stdoutProtocolErrors.push({kind:'UNREQUESTED_LINE',length:line.length});return;}try{q.resolve(JSON.parse(line));}catch{r.stdoutProtocolErrors.push({kind:'INVALID_JSON_LINE',length:line.length,line:line.slice(0,2000)});q.reject(Error('FIXTURE_JSON_INVALID'));}});
 const send=command=>new Promise((resolve,reject)=>{if(stopped)return reject(Error('FIXTURE_ALREADY_STOPPED'));queue.push({resolve,reject});child.stdin.write(JSON.stringify(command)+'\n');});
 try{const setup=await send({op:'fixtureSetup'});r.extensionInstanceId=setup.expectedScope.extensionInstanceId;
  for(const old of attempt.commands){const command=structuredClone(old);if(command.op==='notes')command.context=setup.context;const a={command};r.commands.push(a);a.response=await send(command);assert.equal(a.response.success,true);assert.equal(a.response.verified,true);assert.notEqual(a.response.executionUnknown,true);assert.notEqual(a.response.executed,null);assert.equal(a.response.fixtureSetStepCalls,0);}
  r.allTwelveReadResponsesVerified=true;
 }catch(e){r.error=e.message;}
 finally{child.stdin.end();await exit;lines.close();r.finishedAt=new Date().toISOString();r.pending=queue.length;await writeFile(join(destination,`run-${index}.json`),JSON.stringify(r,null,2)+'\n',{flag:'wx'});}
}
let next=0;await Promise.all(Array.from({length:4},async()=>{while(next<24){const index=next++;await run(index);}}));
report.runs.sort((a,b)=>a.index-b.index);report.passed=report.runs.filter(r=>r.allTwelveReadResponsesVerified&&r.exitCode===0&&r.pending===0).length;
report.failed=report.runs.length-report.passed;report.finishedAt=new Date().toISOString();report.status=report.failed?'ISOLATED_MIDI_FIXTURE_FAILURE_REPRODUCED':'ORIGINAL_FAILURE_NOT_REPRODUCED_IN_24_ISOLATED_FRESH_FIXTURES';report.originalFailureRootCauseConfirmed=false;
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,runs:report.runs.length,passed:report.passed,failed:report.failed,readCommands:report.runs.reduce((n,r)=>n+r.commands.length,0),stderrRuns:report.runs.filter(r=>r.stderr).map(r=>({index:r.index,exitCode:r.exitCode,stderr:r.stderr})),errors:report.runs.filter(r=>r.error).map(r=>({index:r.index,error:r.error,exitCode:r.exitCode})),nativeBitwigConnected:false}));
if(report.failed)process.exitCode=1;
