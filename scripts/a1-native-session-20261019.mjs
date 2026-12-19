// Actual SDK session, usable only after explicit transition and accepted G0.
import assert from 'node:assert/strict';
import {readFile,open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {assertA1NativeReady} from './a1-native-readiness-20261019.mjs';
import {observeA1ToolReceipt,a1ReceiptEvidence} from './a1-native-tool-receipt-20261019.mjs';
const root=resolve(import.meta.dirname,'..');
export async function a1NativeSession({journal,allowedTools,maxWrites}){
 const plan=JSON.parse(await readFile(resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'),'utf8')),checkpoint=JSON.parse(await readFile(resolve(root,'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'),'utf8'));assertA1NativeReady(plan,checkpoint);
 const admission=JSON.parse(await readFile(resolve(root,plan.run.admissionFile),'utf8')),g0=admission.g0,scope=admission.expectedScope;assert.equal(g0.nativeG0Passed,true);assert.deepEqual(scope,g0.expectedScope);
 const fd=await open(resolve(root,plan.run.directory,journal),'ax');const record=async row=>{await fd.appendFile(JSON.stringify(row)+'\n');await fd.sync();};let held=false,writes=0,requests=0;
 const headers=process.env.BITWIG_MCP_TOKEN?{authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
 const client=new Client({name:'a1-own-native-bounded',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{requestInit:{headers,redirect:'error'},reconnectionOptions:{initialReconnectionDelay:1000,maxReconnectionDelay:1000,reconnectionDelayGrowFactor:1,maxRetries:0}});
 async function health(){const r=await fetch('http://127.0.0.1:8875/health',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});assert.equal(r.ok,true);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.projectName,scope.project);assert.equal(h.state.buildId,scope.buildId);assert.equal(h.state.extensionInstanceId,scope.extensionInstanceId);assert.equal(h.bridgeLifecycle.generation,g0.connectionGeneration);assert.equal(h.bridgeLifecycle.scopeGeneration,g0.scopeGeneration);assert.equal(h.nativeSafety.quarantined,false);assert.equal(h.pendingCommands,0);}
 async function call(tool,args={},write=false){assert.equal(held,false);assert.ok(allowedTools.includes(tool));await health();if(write)assert.ok(++writes<=maxWrites);const ordinal=++requests;await record({type:'request_reserved',ordinal,tool,arguments:args,semanticWrite:write});
  try{return await observeA1ToolReceipt({tool,semanticWrite:write,invoke:()=>client.callTool({name:tool,arguments:args},undefined,{timeout:120000,maxTotalTimeout:120000,resetTimeoutOnProgress:false}),verifyOwnScopeAfter:health,record:row=>record({ordinal,...row})});}
  catch(error){held=true;await record({type:'unconfirmed_call',ordinal,evidence:a1ReceiptEvidence(error)});throw error;}
 }
 const verified=r=>{assert.equal(r.verified,true);return r;};const read=async path=>verified(await call('bitwig_api_read',{path,mode:'normalized'})).value;
 async function guards(){assert.equal(await read('application.projectName'),scope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),scope.projectRootId);for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','application.hasActiveEngine'])assert.equal(await read(p),false);}
 await record({type:'attempt_reserved',scope,allowedTools,maxWrites});
 return{plan,admission,scope,call,verified,read,guards,record,failureEvidence:a1ReceiptEvidence,async connect(){await health();await client.connect(transport,{timeout:10000});await guards();},
  async complete(result){await record({type:'completed',result,requests,writes});await client.close();await fd.close();},async hold(){held=true;await record({type:'held',requests,writes,noAutomaticRetry:true,noAutomaticCleanup:true});await fd.close();}};
}
