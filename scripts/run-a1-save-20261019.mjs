import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {a1NativeSession} from './a1-native-session-20261019.mjs';
assert.equal(process.argv.length,4);assert.equal(process.argv[2],'--run');assert.match(process.argv[3],/^[a-f0-9-]{36}$/);
const s=await a1NativeSession({journal:'save-attempt.jsonl',allowedTools:['bitwig_api_read','bitwig_observe_assigned_project_save'],maxWrites:1});
try{
 await s.connect();assert.equal(s.admission.expectedAction?.id,'Save');await s.guards();
 const result=s.verified(await s.call('bitwig_observe_assigned_project_save',{admissionId:process.argv[3],expectedScope:s.scope,expectedAction:s.admission.expectedAction,confirm:true,acknowledgeNoAutomaticRetry:true},true));
 assert.equal(result.mcpSaveVerified,false);assert.equal(result.state,'SAVE_FLAG_AND_WITNESSED_FILE_CHANGE_OBSERVED');
 const report={status:'A1_SAVE_FLAG_AND_FILE_BYTES_OBSERVED_NATIVE',expectedScope:s.scope,result,semanticWrites:1,mcpSaveVerified:false,reopenVerified:false};
 await writeFile(resolve(import.meta.dirname,'..',s.plan.run.directory,'save-observation.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});await s.complete(report);console.log(JSON.stringify(report));
}catch(error){await s.record({type:'local_or_native_failure',kind:error?.constructor?.name,evidence:s.failureEvidence(error)});await s.hold();process.exitCode=1;}
