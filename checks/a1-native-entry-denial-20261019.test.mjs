// Real CLI negative gates against the still-pending plan. No permission granted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const run=promisify(execFile),root=resolve(import.meta.dirname,'..'),path=resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'),bytes=await readFile(path),plan=JSON.parse(bytes),sha=createHash('sha256').update(bytes).digest('hex');
const target='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';
const installedHash=async()=>createHash('sha256').update(await readFile(target)).digest('hex');
async function absent(path){await assert.rejects(access(resolve(root,path)),e=>e.code==='ENOENT');}
for(const [file,args,forbidden]of[
 ['scripts/run-a1-native-test-host-20261019.mjs',['--start',sha],plan.run.bridgeJournal],
 ['scripts/run-a1-g0-20261019.mjs',['--collect',sha,'a'.repeat(64)],plan.run.g0Journal],
 ['scripts/run-a1-marker-20261019.mjs',['--run'],plan.run.directory+'/marker-attempt.jsonl'],
 ['scripts/run-a1-save-20261019.mjs',['--run','20000000-0000-4000-8000-000000000001'],plan.run.directory+'/save-attempt.jsonl']
])test('actual '+file+' rejects before creating its native attempt journal',async()=>{
 assert.equal(plan.executable,false);await absent(forbidden);let error;
 try{await run(process.execPath,[resolve(root,file),...args],{cwd:root,windowsHide:true,timeout:10000,maxBuffer:1024*1024});}catch(e){error=e;}
 assert.ok(error);assert.equal(error.code,1);assert.match(error.stderr,/A1_EXPLICIT_NATIVE_DECISION_MISSING/);assert.equal(error.stdout.includes('A1_OWN_HOST_G0_PENDING'),false);await absent(forbidden);
});
test('actual PowerShell installer readiness gate leaves installed bytes and install journal unchanged',async()=>{
 const before=await installedHash();await absent('docs/A1_NATIVE_INSTALL_ATTEMPT_20261019.jsonl');let error;
 try{await run('C:/Users/JeXTCy-Razer/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe',['-NoProfile','-NonInteractive','-File',resolve(root,'scripts/install-a1-native-candidate-20261019.ps1'),'-Install','-PlanSha256',sha],{cwd:root,windowsHide:true,timeout:15000,maxBuffer:1024*1024});}catch(e){error=e;}
 assert.ok(error);assert.equal(error.code,1);assert.match(error.stderr,/A1_NATIVE_READINESS_REJECTED_NO_INSTALL/);assert.equal(await installedHash(),before);assert.equal(before,'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');await absent('docs/A1_NATIVE_INSTALL_ATTEMPT_20261019.jsonl');
});
