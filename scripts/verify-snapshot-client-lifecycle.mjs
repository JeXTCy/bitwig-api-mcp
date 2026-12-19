import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const release=JSON.parse(await readFile(new URL('../docs/CURRENT_RELEASE.json',import.meta.url),'utf8'));
const start=Date.now(),checks=[];
for(let i=0;i<10;i++){
 const client=new Client({name:'own-short-lived-session-lifecycle',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint));
 try{await client.connect(transport);assert.ok(transport.sessionId);const tools=await client.listTools();assert.equal(tools.tools.length,72);
  await transport.terminateSession();assert.equal(transport.sessionId,undefined);checks.push({iteration:i+1,toolsListed:72,ownSessionTerminated:true});
 }finally{await client.close();}
}
const report={timestamp:new Date().toISOString(),status:'SNAPSHOT_CURRENT_OWN_CLIENT_SESSION_LIFECYCLE_PASS',buildId:release.buildId,sequentialOwnSessions:10,maxOwnSessionsAtOnce:1,ownSessionDeletes:10,checks,elapsedMs:Date.now()-start,sessionCredentialsRecorded:false,foreignSessionsClosed:0,serverRestarted:false,dawCommandsIssued:0,fullGoalComplete:false,scope:'Ten real SDK sessions at the existing bounded production server; each session terminated through its own public transport before client close. No session enumeration, foreign-session deletion, limit change or DAW call.'};
await writeFile(new URL('../docs/SNAPSHOT_CLIENT_LIFECYCLE_VERIFICATION.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,sequentialOwnSessions:10,ownSessionDeletes:10,foreignSessionsClosed:0,dawCommandsIssued:0}));
