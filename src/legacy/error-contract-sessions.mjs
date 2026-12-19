import {randomUUID} from 'node:crypto';
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {InitializeRequestSchema,CancelledNotificationSchema,CallToolRequestSchema,JSONRPCRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {serveMcpRequest,protocolHttpError,protocolScope,endCancelledResponse} from './error-contract-protocol.mjs';

// Mounted after the application's existing host/origin/auth/size middleware.
// Session IDs remain transport credentials; never return them in status/audit.
export function mountMcpSessions(app,createMcp,{maxSessions=8,idleMs=300000}={}){
 if(!Number.isInteger(maxSessions)||maxSessions<1||maxSessions>64||!Number.isInteger(idleMs)||idleMs<1000)throw Error('Ungültige MCP-Sitzungsgrenze.');
 const sessions=new Map(),entries=new Set();let closed=false;
 const forget=entry=>{entries.delete(entry);if(entry.id)sessions.delete(entry.id);};
 const closeEntry=async entry=>{forget(entry);await entry.mcp.close();};
 const httpError=(res,status,code,message)=>protocolHttpError(res.req,res,status,code,message);
 const sweep=async(now=Date.now())=>{await Promise.all([...entries].filter(e=>e.activePosts===0&&now-e.touched>=idleMs).map(closeEntry));};
 const timer=setInterval(()=>{void sweep().catch(()=>{});},Math.min(idleMs,30000));timer.unref();
 app.use('/mcp',protocolScope);
 app.all('/mcp',async(req,res)=>{
  if(closed){httpError(res,503,'MCP_SERVER_CLOSED','Der MCP-Endpunkt wurde geschlossen.');return;}
  if(!['POST','GET','DELETE'].includes(req.method)){res.setHeader('Allow','POST, GET, DELETE');httpError(res,405,'MCP_METHOD_NOT_ALLOWED','Diese HTTP-Methode wird am MCP-Endpunkt nicht unterstützt.');return;}
  const id=req.headers['mcp-session-id'];let entry;
  if(id!==undefined){
   if(typeof id!=='string'||!sessions.has(id)){httpError(res,404,'MCP_SESSION_NOT_FOUND','Die MCP-Sitzung ist nicht vorhanden. Neu initialisieren.');return;}
   entry=sessions.get(id);
  }else{
   if(req.method!=='POST'||req.body?.method!=='initialize'){httpError(res,400,'MCP_SESSION_REQUIRED','Eine initialisierte MCP-Sitzung ist erforderlich.');return;}
   if(!InitializeRequestSchema.safeParse(req.body).success){httpError(res,400,'INVALID_ARGUMENTS','Die Initialisierungsanfrage entspricht nicht dem MCP-Schema.');return;}
   if(entries.size>=maxSessions){httpError(res,503,'MCP_SESSION_LIMIT','Die begrenzte Anzahl aktiver MCP-Sitzungen ist erreicht.');return;}
   let mcp;try{mcp=createMcp();}catch{httpError(res,500,'MCP_INITIALIZATION_FAILED','Die MCP-Sitzung konnte nicht gestartet werden.');return;}
   entry={id:null,mcp,transport:null,touched:Date.now(),activePosts:0,requests:new Map()};entries.add(entry);
   entry.transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:()=>randomUUID(),enableJsonResponse:true,onsessioninitialized:sessionId=>{entry.id=sessionId;sessions.set(sessionId,entry);},onsessionclosed:()=>forget(entry)});
   entry.transport.onclose=()=>forget(entry);
   try{await entry.mcp.connect(entry.transport);}catch{forget(entry);httpError(res,500,'MCP_INITIALIZATION_FAILED','Die MCP-Sitzung konnte nicht gestartet werden.');return;}
  }
  const body=req.body,messages=req.method==='POST'?(Array.isArray(body)?body:[body]):[],requests=messages.filter(m=>JSONRPCRequestSchema.safeParse(m).success),keys=requests.map(m=>JSON.stringify(m.id));
  if(new Set(keys).size!==keys.length||keys.some(key=>entry.requests.has(key))){await httpError(res,409,'MCP_REQUEST_ID_IN_USE','Diese Request-ID ist innerhalb der Anfrage doppelt oder in der Sitzung noch aktiv.');return;}
  if(entry.requests.size+keys.length>64){await httpError(res,429,'BACKPRESSURE','Zu viele aktive HTTP-Anfragen in dieser MCP-Sitzung.');return;}
  if(requests.some(m=>CallToolRequestSchema.safeParse(m).success&&m.params.task)){await httpError(res,400,'TASK_AUGMENTATION_UNSUPPORTED');return;}
  entry.touched=Date.now();if(req.method==='POST')entry.activePosts++;
  for(const key of keys)entry.requests.set(key,res);
  res.once('close',()=>{if(req.method==='POST')entry.activePosts--;for(const key of keys)if(entry.requests.get(key)===res)entry.requests.delete(key);entry.touched=Date.now();});
  try{
   await serveMcpRequest(entry.transport,req,res);
   for(const message of messages){const cancelled=CancelledNotificationSchema.safeParse(message);
   if(cancelled.success){
    // The same SDK instance has processed its public cancellation notification.
    // Release the original HTTP response; dispatch evidence remains in audit.
    const original=entry.requests.get(JSON.stringify(cancelled.data.params.requestId));if(original&&!original.writableEnded)await endCancelledResponse(original,cancelled.data.params.requestId);
   }
   }
   if(!entry.id)await closeEntry(entry);
  }catch{
   if(!res.headersSent)await httpError(res,500,'MCP_TRANSPORT_FAILED','Die MCP-Transportantwort konnte nicht abgeschlossen werden.');
   if(!entry.id)await closeEntry(entry).catch(()=>{});
  }
 });
 return {get status(){return {activeSessions:entries.size,activePosts:[...entries].reduce((n,e)=>n+e.activePosts,0)};},sweep,async close(){closed=true;clearInterval(timer);await Promise.all([...entries].map(closeEntry));}};
}
