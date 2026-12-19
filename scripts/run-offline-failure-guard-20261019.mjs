// Explicit plan file entry; no arbitrary shell/command argument forwarding.
import {readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {canonicalLocalFile} from '../release-candidates/note-preflight-evidence-20261010/src/local-file-evidence.mjs';
import {preserveOfflineFailure,runGuardedOfflineRepeat} from './offline-failure-evidence-20261019.mjs';
try{
 if(process.argv.length!==4||!['--capture','--repeat'].includes(process.argv[2]))throw Error('OFFLINE_EVIDENCE_CLI_ARGUMENTS_INVALID');
 const root=resolve(import.meta.dirname,'..'),file=resolve(process.argv[3]),r=relative(root,file);if(!r||r==='..'||r.startsWith('..'+sep)||isAbsolute(r))throw Error('OFFLINE_EVIDENCE_PLAN_OUTSIDE_PROJECT');
 await canonicalLocalFile(file);const plan=JSON.parse(await readFile(file,'utf8'));
 const result=await(process.argv[2]==='--capture'?preserveOfflineFailure(plan):runGuardedOfflineRepeat(plan));console.log(JSON.stringify(result));
 process.exitCode=process.argv[2]==='--repeat'?(result.summaryVerified?result.exitCode??2:2):result.captureComplete===false?2:0;
}catch(error){const value=error.code??error.message;const code=typeof value==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(value)?value:'OFFLINE_EVIDENCE_STOPPED';console.error(JSON.stringify({status:'OFFLINE_REPEAT_STOPPED',code,nativeScopeReleaseGranted:false}));process.exitCode=2;}
