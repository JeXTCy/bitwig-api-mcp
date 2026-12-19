import {writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {EventProjector} from '../drafts/realtime-events/projector.mjs';
const url='http://127.0.0.1:8875',client=new Client({name:'read-only-event-observation',version:'1'}),projector=new EventProjector();
const report={timestamp:new Date().toISOString(),rawSseConnected:false,rawEvents:0,valueEvents:0,scopedEvents:0,projectedNamedEvents:0,fieldSets:{},mutationsIssued:0,newSemanticRuntimeIntegrated:false,newSemanticBitwigVerified:false};
const root=async()=>{const raw=await client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}}),r=raw.structuredContent||JSON.parse(raw.content[0].text);if(!r.success||!r.verified||typeof r.value!=='string')throw Error('Projektwurzel nicht unabhängig lesbar.');return r.value;};
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(url+'/mcp')));report.rootBefore=await root();report.healthBefore=await fetch(url+'/health').then(r=>r.json());
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
 try{
  const response=await fetch(url+'/events',{signal:controller.signal});if(response.status!==200)throw Error('Bestehender SSE-Endpunkt nicht verfügbar.');report.rawSseConnected=true;
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  while(true){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});let end;
   while((end=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const kind=frame.match(/^event: ([a-z._]+)$/m),data=frame.match(/^data: (.+)$/m);if(!kind||!data)continue;
    const payload=JSON.parse(data[1]);report.rawEvents++;report.fieldSets[kind[1]]=Object.keys(payload).sort();if(kind[1].endsWith('.value_changed'))report.valueEvents++;if(payload.scopeVerified===true&&typeof payload.projectRootId==='string')report.scopedEvents++;
    report.projectedNamedEvents+=projector.ingest({event:kind[1],data:payload}).filter(e=>!e.event.startsWith('stream.')).length;
   }
  }
 }catch(error){if(!controller.signal.aborted)throw error;}finally{clearTimeout(timer);controller.abort();}
 report.rootAfter=await root();const healthAfter=await fetch(url+'/health').then(r=>r.json());
 report.loadedBuildId=healthAfter.state?.buildId;report.sameRoot=report.rootBefore===report.rootAfter;report.connectedAfter=healthAfter.bitwigConnected===true;report.pendingAfter=healthAfter.pendingCommands;
 report.status=report.rawSseConnected&&report.rawEvents>0&&report.sameRoot&&report.connectedAfter?'LIVE_RAW_SSE_SAMPLE_PASS':'INCOMPLETE';
 // Do not persist arbitrary DAW values, names, contexts, headers or raw frames.
 report.loadedBuildBefore=report.healthBefore.state?.buildId;delete report.healthBefore;
 report.scope='Four-second read-only sample of existing /events plus independently read project root. Field names/counts only. No new semantic publisher/Java envelope installed; no named event transition or complete section29 acceptance claim.';
 await writeFile('docs/LIVE_RAW_EVENT_SAMPLE.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(report.status==='INCOMPLETE')process.exitCode=1;
}finally{await client.close();}
