// One-shot actual HTTP G0 entry; requires explicit A1 permission and fresh UI/OS facts.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {assertA1NativeReady} from './a1-native-readiness-20261019.mjs';
import {readA1BoundFile,checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
import {checkControlledG0OpenWitness,runControlledG0Session} from './a1-g0-session-runner-20261019.mjs';
import {createControlledG0McpAdapter} from './a1-g0-mcp-adapter-20261019.mjs';
import {createControlledG0Journal} from './a1-g0-attempt-journal-20261019.mjs';
import {verifyControlledG0Journal} from './a1-g0-journal-readback-20261019.mjs';
const root=resolve(import.meta.dirname,'..');assert.equal(process.argv.length,5);assert.equal(process.argv[2],'--collect');
const plan=JSON.parse(await readA1BoundFile('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json',process.argv[3]));
const checkpoint=JSON.parse(await readFile(resolve(root,'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'),'utf8'));assertA1NativeReady(plan,checkpoint);await checkA1PreparedFiles(plan);
const context=JSON.parse(await readA1BoundFile(plan.run.g0ContextFile,process.argv[4]));checkControlledG0OpenWitness(plan,context.witness,context.host);
const age=Date.now()-Date.parse(context.os?.observedAt);assert.ok(age>=0&&age<=20000&&context.os.identityAndListenerVerified===true&&context.os.hostPid===context.host.pid&&context.os.planSha256===process.argv[3]&&context.os.noNativeRequestSent===true,'A1_FRESH_OWN_OS_RECEIPT_REQUIRED');
const adapter=await createControlledG0McpAdapter({plan,fetchImpl:globalThis.fetch,token:process.env.BITWIG_MCP_TOKEN||undefined});
const result=await runControlledG0Session({plan,witness:context.witness,host:context.host,adapters:adapter,
 reserveJournal:metadata=>createControlledG0Journal(resolve(root,plan.run.directory),metadata),
 verifyJournal:()=>verifyControlledG0Journal(resolve(root,plan.run.directory),plan),
 verifyFilesAfter:async()=>{await readA1BoundFile(plan.target.file,plan.target.sha256);return true;}});
await writeFile(resolve(root,plan.run.g0ResultFile),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result));
if(result.held)process.exitCode=1;else await adapter.closeLocal();
