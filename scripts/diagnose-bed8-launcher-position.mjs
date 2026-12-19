import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {resolve,join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),journal=JSON.parse(await readFile(join(root,'logs/acceptance-current-bed8-20261007.json'),'utf8'));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},client=new Client({name:'bed8-launcher-position-diagnosis',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{requestInit:{headers}}),receipts=[];
const health=await fetch('http://127.0.0.1:8875/health',{headers}).then(r=>r.json());assert.equal(health.state.extensionInstanceId,journal.extensionInstanceId);assert.equal(health.state.buildId,journal.buildId);assert.equal(health.state.projectName,journal.project);
try{await client.connect(transport);
 for(const path of ['project.getRootTrackGroup.channelId','transport.isPlaying','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']){
 const result=(await client.callTool({name:'bitwig_api_read',arguments:{path}})).structuredContent;receipts.push({path,result});
 }
 const inspect=(await client.callTool({name:'bitwig_api_inspect',arguments:{path:'transport'}})).structuredContent;
 receipts.push({path:'transport',inspect});
}finally{try{if(transport.sessionId)await transport.terminateSession();}finally{await client.close();}}
assert.equal(receipts[0].result.value,journal.projectRootId);
const report={timestamp:new Date().toISOString(),buildId:journal.buildId,extensionInstanceId:journal.extensionInstanceId,projectRootId:journal.projectRootId,receipts,dawMutations:0,fullGoalComplete:false};
await writeFile(join(root,'docs/BED8_LAUNCHER_POSITION_DIAGNOSIS.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(receipts.filter(r=>r.result).map(r=>({path:r.path,success:r.result.success,value:r.result.value,error:r.result.error?.code}))));
