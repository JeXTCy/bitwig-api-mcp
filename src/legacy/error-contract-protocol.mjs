import express from 'express';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {getRequestListener} from '@hono/node-server';
import {localhostHostValidation} from '@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js';
import {CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {errorResult,requestedTarget,safeAuditEntry,sanitized} from './error-contract-errors.mjs';

const scopes=new AsyncLocalStorage(),requestScope=Symbol('protocolScope'),own=(o,k)=>o!=null&&Object.hasOwn(o,k);
const requestKey=id=>JSON.stringify(id);
function stateFor(root,id){
 if(!root)return null;
 if(id!==undefined&&root.messages.has(requestKey(id)))return root.messages.get(requestKey(id));
 if(root.messages.size===1)return root.messages.values().next().value;
 return root;
}
function prepareMessages(root,body){
 root.body=body;
 for(const message of Array.isArray(body)?body:[body])if(message&&typeof message==='object'&&own(message,'id')){
  const key=requestKey(message.id);if(!root.messages.has(key))root.messages.set(key,{requestId:randomUUID(),entered:false,receipt:null,target:requestedTarget(message.params?.arguments)});
 }
}
function rootState(audit){return {requestId:randomUUID(),startedAt:Date.now(),phase:'host',entered:false,receipt:null,target:null,messages:new Map(),audit};}
export function protocolScope(req,_res,next){if(scopes.getStore())return next();const root=rootState();req[requestScope]=root;root.phase='routes';prepareMessages(root,req.body);return scopes.run(root,next);}
export const requestLifecycle={
 requestId(id){return stateFor(scopes.getStore(),id)?.requestId;},
 entered(id){const root=scopes.getStore(),s=stateFor(root,id);if(s)s.entered=true;if(root)root.entered=true;},
 completed(id,result){const s=stateFor(scopes.getStore(),id);if(!s)return;
  const keys=['executed','executionUnknown','executionUncertain','guardExecutionUnknown','getterExecutionUnknown','writesUncertainUntilReload','clipSettingsWritesUncertain','noAutomaticRetry','previous','actual','requested','target','state','error','dispatchReceipt','completedTrackIds'];
  s.receipt=sanitized(Object.fromEntries(keys.filter(k=>own(result,k)).map(k=>[k,result[k]])));s.effectVerified=result?.verified===true;
  for(const key of ['bindingContextReadEvidence','getterReadEvidence'])if(typeof result[key]?.executionUnknown==='boolean')s.receipt[key]={executionUnknown:result[key].executionUnknown};
 }
};
const messages={
 HOST_NOT_ALLOWED:['Der Host-Header ist für diesen lokalen Server nicht zugelassen.','Den lokalen Endpoint mit einem zugelassenen localhost-Host verwenden.'],
 ORIGIN_NOT_ALLOWED:['Die Herkunft dieser HTTP-Anfrage ist nicht zugelassen.','Den lokalen Endpoint aus einer zugelassenen Herkunft verwenden.'],
 AUTH_REQUIRED:['Für diesen Endpoint fehlt eine gültige lokale Autorisierung.','Die konfigurierte Autorisierung im Client prüfen; Zugangsdaten nicht in Meldungen oder Logs kopieren.'],
 HTTP_BODY_TOO_LARGE:['Der HTTP-Anfragekörper überschreitet die begrenzte Größe.','Eine kleinere Anfrage senden; diese Anfrage wurde vor dem Handler abgewiesen.'],
 INVALID_JSON:['Der Anfragekörper enthält kein gültiges JSON.','Ein gültiges JSON-Dokument mit passendem Content-Type senden.'],
 MCP_PARSE_ERROR:['Die MCP-Nachricht konnte nicht gelesen werden.','JSON-RPC-Format und Nachrichtenstruktur prüfen.'],
 INVALID_MCP_REQUEST:['Die Anfrage entspricht nicht dem MCP-Nachrichtenformat.','Das veröffentlichte MCP-Format und die aktuelle Sitzung prüfen.'],
 MCP_METHOD_NOT_FOUND:['Diese MCP-Protokollmethode ist nicht verfügbar.','Die angebotenen Fähigkeiten und die aktuelle Tool-Liste prüfen.'],
 INVALID_MCP_PARAMS:['Die MCP-Protokollparameter sind ungültig.','Die Parameter anhand des veröffentlichten Schemas prüfen.'],
 MCP_INTERNAL_ERROR:['Die MCP-Protokollantwort konnte nicht abgeschlossen werden.','Lokale Diagnose und Ausführungsnachweis prüfen; den tatsächlichen Zielzustand unabhängig lesen.'],
 MCP_ACCEPT_REQUIRED:['Der Client bietet die erforderlichen MCP-Antwortformate nicht an.','Die vom Streamable-HTTP-Transport verlangten Accept-Formate verwenden.'],
 MCP_CONTENT_TYPE_REQUIRED:['Der MCP-Anfragekörper hat keinen unterstützten Content-Type.','Für MCP-POST application/json verwenden.'],
 MCP_RESPONSE_TOO_LARGE:['Die MCP-Antwort überschreitet die begrenzte Größe.','Zielzustand unabhängig lesen und kleinere Abfragen verwenden; eine mögliche Mutation nicht erneut ausführen.'],
 MCP_PROTOCOL_ERROR:['Der MCP-Transport hat diese Anfrage abgewiesen.','HTTP-Status, Sitzung, Nachrichtenformat und angebotene Fähigkeiten prüfen.'],
 HTTP_INTERNAL_ERROR:['Die HTTP-Anfrage konnte nicht abgeschlossen werden.','Lokale Diagnose prüfen; eine mögliche Ausführung unabhängig klären.']
};
messages.TASK_AUGMENTATION_UNSUPPORTED=['Task-Augmentierung wird für diese Tools nicht angeboten.','Das Tool ohne task-Augmentierung aufrufen. Die gesamte HTTP-Anfrage wurde vor den Handlern abgewiesen.'];
messages.REQUEST_CANCELLED=['Die MCP-Anfrage wurde abgebrochen.','Den Ausführungsnachweis unabhängig prüfen; Abbruch nach Handler-Eintritt hebt eine Wirkung nicht auf.'];
messages.BATCH_RESPONSE_CLOSED=['Die gemeinsame HTTP-Antwort wurde wegen des Abbruchs eines Batch-Mitglieds geschlossen.','Andere Batch-Mitglieder können noch ausgeführt werden. Ihre Ausführungsnachweise unabhängig lesen und keine Mutation erneut senden.'];
function codeFor(root,response,status){
 if(root?.phase==='host')return 'HOST_NOT_ALLOWED';
 const data=response?.error?.data;if(typeof data?.error?.code==='string')return data.error.code;
 if(typeof response?.error?.code==='string')return response.error.code;
 if(status===406)return 'MCP_ACCEPT_REQUIRED';if(status===415)return 'MCP_CONTENT_TYPE_REQUIRED';
 const source=(Array.isArray(root?.body)?root.body:[root?.body]).find(m=>m&&requestKey(m.id)===requestKey(response?.id));
 if(response?.error?.code===-32603&&stateFor(root,response?.id)?.entered===false&&source?.method==='tools/call'&&!CallToolRequestSchema.safeParse(source).success)return 'INVALID_MCP_PARAMS';
 return ({'-32700':'MCP_PARSE_ERROR','-32600':'INVALID_MCP_REQUEST','-32601':'MCP_METHOD_NOT_FOUND','-32602':'INVALID_MCP_PARAMS','-32603':'MCP_INTERNAL_ERROR'})[response?.error?.code]||'MCP_PROTOCOL_ERROR';
}
async function normalized(root,body,status,explicitCode){
 const id=own(body,'id')?body.id:root?.body&&!Array.isArray(root.body)&&own(root.body,'id')?root.body.id:null;
 const s=stateFor(root,id),code=explicitCode||codeFor(root,body,status),description=messages[code]||['Die Anfrage wurde abgewiesen.','Fehlercode, Sitzung und aktuellen Zielzustand prüfen.'];
 const before=s?s.entered!==true&&s.responseInterrupted!==true:false;
 const receipt=s?.receipt||{};
 const data=errorResult({...receipt,success:false,verified:false,error:{...(receipt.error||{}),code,message:description[0],solution:description[1]}},{requestId:s?.requestId||randomUUID(),target:s?.target,beforeDispatch:before});
 if(s?.receipt){data.targetEffectVerified=s.effectVerified===true;data.nativeOutcomeCode=s.receipt.error?.code??null;}
 try{await root?.audit?.(safeAuditEntry('mcp_protocol',data,Date.now()-(root.startedAt||Date.now())));}catch{data.auditError='AUDIT_WRITE_FAILED';}
 return {jsonrpc:'2.0',id,error:{code:Number.isInteger(body?.error?.code)?body.error.code:-32000,message:description[0],data}};
}
export async function protocolHttpError(req,res,status,code,message){
 const root=scopes.getStore();const body={jsonrpc:'2.0',id:own(req.body,'id')?req.body.id:null,error:{code:-32000,data:{error:{code}}}};
 const result=await normalized(root,body,status,code);if(message&&!messages[code])result.error.message=result.error.data.error.message=message;
 return res.status(status).json(result);
}
export async function endCancelledResponse(res,cancelledId){
 const root=res.req?.[requestScope];
 if(!root){res.status(499).end();return;}
 const ids=(Array.isArray(root.body)?root.body:[root.body]).filter(m=>own(m,'id')).map(m=>m.id);
 const errors=[];
 for(const id of ids){const cancelled=requestKey(id)===requestKey(cancelledId),s=stateFor(root,id);
  // Closing the batch response does not cancel its other SDK handlers. Until
  // their receipt is complete even a queued member must remain UNKNOWN.
  if(!cancelled&&s&&!s.receipt)s.responseInterrupted=true;
  errors.push(await normalized(root,{id,error:{code:-32000}},499,cancelled?'REQUEST_CANCELLED':'BATCH_RESPONSE_CLOSED'));
 }
 if(!res.writableEnded&&!res.headersSent)res.status(499).json(Array.isArray(root.body)?errors:errors[0]);
}
export function createContractApp({port,token,audit=()=>{}}={}){
 const app=express();
 app.use((req,res,next)=>{
  const root=rootState(audit),original=res.json.bind(res);
  req[requestScope]=root;
  // Express/official Host middleware uses this public response method.
  res.json=body=>{if(res.statusCode<400||body?.error?.data?.requestId||Array.isArray(body)&&body.length>0&&body.every(item=>item?.error?.data?.requestId))return original(body);
   void normalized(root,body,res.statusCode).then(result=>{if(!res.headersSent&&!res.destroyed)original(result);}).catch(()=>{if(!res.headersSent)res.status(500).end();});return res;};
  scopes.run(root,next);
 });
 app.use(localhostHostValidation());
 app.use((req,res,next)=>{
  const root=scopes.getStore();root.phase='origin';const origin=req.headers.origin;
  if(origin&&origin!==`http://127.0.0.1:${port}`&&origin!==`http://localhost:${port}`){void protocolHttpError(req,res,403,'ORIGIN_NOT_ALLOWED');return;}
  root.phase='auth';if(token){const supplied=Buffer.from(req.headers.authorization||''),expected=Buffer.from('Bearer '+token);if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){void protocolHttpError(req,res,401,'AUTH_REQUIRED');return;}}
  root.phase='parse';next();
 });
 app.use(express.json({limit:'1mb',strict:false}));
 app.use((req,_res,next)=>{const root=scopes.getStore();root.phase='routes';prepareMessages(root,req.body);next();});
 return app;
}
export function mountProtocolErrorHandler(app){
 app.use((error,req,res,_next)=>{const code=error?.type==='entity.too.large'?'HTTP_BODY_TOO_LARGE':error?.type==='entity.parse.failed'?'INVALID_JSON':'HTTP_INTERNAL_ERROR';void protocolHttpError(req,res,code==='HTTP_BODY_TOO_LARGE'?413:code==='INVALID_JSON'?400:500,code);});
}
export async function normalizeProtocolResponse(response,root=scopes.getStore()){
 if(!response.headers.get('content-type')?.includes('application/json'))return response;
 const reader=response.body?.getReader();if(!reader)return response;
 const chunks=[];let bytes=0;
 while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;
  if(bytes>8*1024*1024){await reader.cancel();const ids=root?.body?(Array.isArray(root.body)?root.body:[root.body]).filter(m=>own(m,'id')).map(m=>m.id):[];const errors=await Promise.all((ids.length?ids:[null]).map(id=>normalized(root,{id,error:{code:-32603}},500,'MCP_RESPONSE_TOO_LARGE')));return new Response(JSON.stringify(Array.isArray(root?.body)?errors:errors[0]),{status:500,headers:{'content-type':'application/json'}});}
  chunks.push(Buffer.from(chunk.value));
 }
 const text=Buffer.concat(chunks).toString('utf8');let value;try{value=JSON.parse(text);}catch{return responseWith(response,text);}
 if(Array.isArray(value)){value=await Promise.all(value.map(item=>item?.jsonrpc==='2.0'&&item.error?normalized(root,item,response.status):item));}
 else if(value?.jsonrpc==='2.0'&&value.error)value=await normalized(root,value,response.status);
 else return responseWith(response,text);
 return responseWith(response,JSON.stringify(value));
}
function responseWith(response,text){const headers=new Headers(response.headers);headers.delete('content-length');return new Response(text,{status:response.status,statusText:response.statusText,headers});}
export async function serveMcpRequest(transport,req,res){
 const run=async()=>{const listener=getRequestListener(async webRequest=>normalizeProtocolResponse(await transport.handleRequest(webRequest,{authInfo:req.auth,parsedBody:req.body})),{overrideGlobalObjects:false});await listener(req,res);};
 if(scopes.getStore())return run();
 const root=rootState();root.phase='routes';prepareMessages(root,req.body);return scopes.run(root,run);
}
