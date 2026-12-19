import express from 'express';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {createMcpExpressApp} from '@modelcontextprotocol/sdk/server/express.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createMcp,createService,definitions} from '../src/server.mjs';
import {installErrorContract} from '../drafts/error-contract/adapter.mjs';
const waitFor=async condition=>{const deadline=Date.now()+3000;while(!condition()){if(Date.now()>deadline)throw Error('Diagnosezustand nicht innerhalb der Frist bestätigt.');await new Promise(resolve=>setTimeout(resolve,10));}};
const service=createService({connected:false,state:null,call:async()=>{throw Error('DAW-Aufruf in dieser Diagnose verboten.');}}),audits=[];
let handlerEntries=0,notifications=0,release;
const gate=new Promise(resolve=>{release=resolve;}),source=definitions.find(d=>d.name==='bitwig_api_read');
const defs=definitions.map(d=>d.name!==source.name?d:{...d,handler:async()=>{handlerEntries++;return {success:true,verified:false,executed:false,state:'DIAGNOSTIC_NO_OP'};}});
const app=createMcpExpressApp({host:'127.0.0.1'});app.use(express.json({limit:'1mb'}));
app.post('/mcp',async(req,res)=>{
 if(req.body?.method==='notifications/cancelled')notifications++;
 const mcp=installErrorContract(createMcp(service),defs,service,{audit:entry=>audits.push(entry)}),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
 res.on('close',()=>{void transport.close();void mcp.close();});
 try{await mcp.connect(transport);await transport.handleRequest(req,res,req.body);}catch{if(!res.headersSent)res.status(500).end();}
});
app.all('/mcp',(_req,res)=>res.status(405).end());
const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));}),client=new Client({name:'local-cancellation-diagnostic',version:'1'});
const blocker=service.serial.run(()=>gate),controller=new AbortController();let result;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+server.address().port+'/mcp')));
 const pending=client.callTool({name:source.name,arguments:{path:'transport.isPlaying'}},undefined,{signal:controller.signal}).then(()=>({cancelled:false}),()=>({cancelled:true}));
 await waitFor(()=>service.serial.pending===2);controller.abort();await waitFor(()=>notifications===1);const clientOutcome=await pending;
 release();await blocker;await waitFor(()=>audits.length===1&&service.serial.pending===0);
 result={timestamp:new Date().toISOString(),status:clientOutcome.cancelled&&notifications===1&&handlerEntries===1?'STATELESS_CANCEL_NOTIFICATION_NOT_ROUTED':'INCOMPLETE',clientCancellationObserved:clientOutcome.cancelled,cancelNotificationsReceived:notifications,handlerEntriesAfterNotification:handlerEntries,realBitwigCalls:0,nativeMutations:0,publicSignalGuardOnlyProvenForTransportClosure:true,publishedSourceIntegrated:false,liveBitwigVerified:false,audit:audits[0],scope:'Actual official SDK client/HTTP cancellation notification; original stateless per-request server lifecycle and queued fake no-op handler. No Bitwig connection or mutation. Observed routing limitation, not an API limitation.',adapterSha256:createHash('sha256').update(await readFile('drafts/error-contract/adapter.mjs')).digest('hex')};
 await writeFile('docs/CANCELLATION_NOTIFICATION_DIAGNOSTIC.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(result.status==='INCOMPLETE')process.exitCode=1;
}finally{release();await blocker;await client.close();await new Promise(resolve=>server.close(resolve));}
