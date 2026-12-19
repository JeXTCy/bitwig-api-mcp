// Separate concrete review + fresh decision are required before every callback.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {root,jsonFile,regularBytes,digest} from '../drafts/launcher-four-note-post-runtime-20261021/execution/files.mjs';
import {checkApproval} from '../drafts/normal-client-capacity-total-deadline-20261021/capacity-plan.mjs';
import {runCapacityAttempt} from '../drafts/normal-client-capacity-total-deadline-20261021/capacity-attempt.mjs';
import {createJournal,readJournal} from '../drafts/normal-client-capacity-total-deadline-20261021/journal.mjs';
import {safeRequestFailure} from '../drafts/normal-client-capacity-total-deadline-20261021/local-request.mjs';
const own=resolve(root,'drafts/normal-client-capacity-total-deadline-20261021'),exec=promisify(execFile);
export async function runAuthorizedCapacity(reviewSha256){
 const reviewPath=resolve(own,'CAPACITY_REVIEW_PLAN.json'),review=await jsonFile(reviewPath);assert.equal(digest(await regularBytes(reviewPath)),reviewSha256,'EXACT_TOTAL_DEADLINE_REVIEW_REQUIRED');let approval;try{approval=await jsonFile(resolve(own,'DIRECT_HUMAN_APPROVAL.json'));}catch(error){if(error.code!=='ENOENT')throw error;}checkApproval({review,reviewSha256,approval});
 const verifyFiles=async()=>{assert.equal(digest(await regularBytes(reviewPath)),reviewSha256);for(const file of review.protectedFiles)assert.equal(digest(await regularBytes(file.path)),file.sha256,'TOTAL_DEADLINE_BOUND_FILE_CHANGED');return true;};await verifyFiles();
 assert.equal(review.runDirectory,resolve(own,'AUTHORIZED_CAPACITY_ATTEMPT'),'NEW_EXACT_ATTEMPT_DIRECTORY_REQUIRED');await mkdir(review.runDirectory);const journalPath=resolve(review.runDirectory,'CAPACITY_PHASES.jsonl'),journal=await createJournal(journalPath);let result;
 const readFreeRamBytes=async()=>{const {stdout}=await exec('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-NonInteractive','-Command','[long](Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory*1024'],{windowsHide:true,timeout:10000,maxBuffer:4096});const value=Number(stdout.trim());assert.ok(Number.isSafeInteger(value)&&value>0);return value;};
 try{result=await runCapacityAttempt({review,reviewSha256,approval,catalog:await jsonFile(resolve(root,'drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json')),directory:resolve(review.runDirectory,'protocol-capture'),record:journal.record,verifyFiles,readFreeRamBytes});}finally{await journal.close();}
 const audit=await readJournal(journalPath);assert.equal(audit.events.at(-1).type,'ended');assert.equal(audit.lastSha256,journal.lastSha256);await verifyFiles();const output=resolve(review.runDirectory,'RAW_CAPACITY_RESULT.json');await writeFile(output,JSON.stringify({...result,timestamp:new Date().toISOString(),reviewSha256,journalAudit:audit},null,2)+'\n',{flag:'wx'});return{status:result.status,resultFile:output};
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){try{assert.equal(process.argv.length,4);assert.equal(process.argv[2],'--run');console.log(JSON.stringify(await runAuthorizedCapacity(process.argv[3])));}catch(error){console.error(JSON.stringify({status:'TOTAL_DEADLINE_CAPACITY_DENIED_OR_HELD',category:safeRequestFailure(error).category,rawErrorOmitted:true,noRetry:true,nativeRequests:0}));process.exitCode=1;}}
