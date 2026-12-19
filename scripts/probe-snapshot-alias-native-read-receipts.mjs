import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const release=JSON.parse(await readFile('docs/CURRENT_RELEASE.json'));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)}).then(r=>r.json());
const before=await health();assert.equal(before.state.buildId,release.buildId);assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);
const client=new Client({name:'native-snapshot-absence-diagnosis',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),owned=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),buildId:release.buildId,extensionInstanceId:before.state.extensionInstanceId,dawMutations:0,passes:[],status:'PROBE_STARTED',fullGoalComplete:false};
try{
 try{
  await client.connect(transport);
  for(let i=0;i<2;i++){
   const pass=[];
   for(const path of ['tracks.0.sends.1.exists','tracks.0.sendBank.1.exists','tracks.0.clips.0.exists','tracks.0.clips.0.hasContent']){
    const r=(await owned.client.callTool({name:'bitwig_api_read',arguments:{path}})).structuredContent;
    const e={path,success:r.success,verified:r.verified,executed:r.executed,value:typeof r.value==='boolean'?r.value:null,observedRevision:r.observedRevision,errorCode:r.error?.code};pass.push(e);
   }
   assert.equal(pass[0].verified,true);assert.equal(pass[0].value,false);assert.equal(pass[1].errorCode,'HANDLE_NOT_FOUND');assert.equal(pass[1].executed,false);assert.equal(pass[2].verified,true);assert.equal(pass[2].value,true);assert.equal(pass[3].verified,true);assert.equal(pass[3].value,false);report.passes.push(pass);
  }
 }finally{Object.assign(report,await owned.close());}
 const after=await health();assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);assert.equal(after.state.buildId,release.buildId);assert.equal(after.bitwigConnected,true);assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);report.status='ABSENCE_METADATA_ALIAS_GAP_AND_EXISTING_EMPTY_SLOT_CONFIRMED';
}catch(error){report.status='ABSENCE_PROBE_FAILED';report.failureCode=error.code||error.name;throw error;}
finally{await writeFile('docs/SNAPSHOT_ALIAS_NATIVE_READ_RECEIPTS.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
console.log(JSON.stringify({status:report.status,passes:2,dawMutations:0,ownSessionTerminated:report.ownSessionTerminated}));
