import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile} from 'node:fs/promises';
const client=new Client({name:'post-start-readonly-scope',version:'1'});
if(process.argv.slice(2).some(a=>a!=='--tracked'))throw Error('Nur optional --tracked ist erlaubt; ausschließlich lesende Scope-Prüfung.');
const output=process.argv.includes('--tracked')?'docs/OWN_TRACKED_HTTP_SCOPE_READ.json':'docs/POST_START_SCOPE_READ.json';
const values={};
try {
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 for(const path of ['project.getRootTrackGroup.channelId','application.projectName','transport.isPlaying','scenes.itemCount','scenes.scrollPosition','tracks.itemCount']){
  const response=await client.callTool({name:'bitwig_api_read',arguments:{path}}),r=response.structuredContent;
  if(!r||r.success!==true||r.verified!==true)throw Error('SCOPE_READ_UNVERIFIED');values[path]=r.value;
 }
 const response=await client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}}),rootAgain=response.structuredContent;
 if(rootAgain?.verified!==true||rootAgain.value!==values['project.getRootTrackGroup.channelId'])throw Error('ROOT_CHANGED_DURING_READ');
 const report={timestamp:new Date().toISOString(),status:'POST_START_SCOPE_READ_PASS',values,stableRoot:true,matchesHistoricalRoot:rootAgain.value==='97cbe6b3-7f31-464f-baff-41aff5d07eca',mutatingRequestsIssued:0};
 await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await client.close();}
