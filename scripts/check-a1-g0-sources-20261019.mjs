import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles,readA1BoundFile} from './a1-native-file-checks-20261019.mjs';
import {a1BuildId} from './a1-native-readiness-20261019.mjs';
export async function auditControlledG0McpSources(plan){
 const files=await checkA1PreparedFiles(plan),binding=plan.controlledG0McpAdapterPreparation;
 assert.equal(binding.path,'docs/A1_G0_TOOL_CONTRACTS_20261019.json');
 const data=JSON.parse(await readA1BoundFile(binding.path,binding.sha256));
 assert.equal(data.candidateBuildId,a1BuildId);assert.equal(data.tools.length,192);
 const sdk=JSON.parse(await readFile(resolve(import.meta.dirname,'../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/package.json'),'utf8'));assert.equal(sdk.version,'1.32.0');
 return{...files,status:'A1_CANDIDATE_G0_SOURCE_AND_CONTRACT_BYTES_BOUND',proofSha256:binding.sha256,expectedTools:data.tools,nativePermissionGranted:false};
}
