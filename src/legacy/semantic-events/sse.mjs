import {EVENT_NAMES,EventProjector} from './projector.mjs';
import {createSseWriter} from '../http-sse-writer.mjs';

/** Additional HTTP SSE endpoint; mount after host/origin/auth middleware. */
export function mountSemanticEvents(app,{projector=new EventProjector(),maxClients=8,maxPendingBytes=65536}={}){
 if(!Number.isInteger(maxClients)||maxClients<1||maxClients>64||!Number.isInteger(maxPendingBytes)||maxPendingBytes<1024)throw Error('Ungültige Ereignisstream-Grenze.');
 const clients=new Map();let closed=false,dropped=0;
 const write=(res,event)=>{
  clients.get(res)?.writer.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
 };
 const broadcast=events=>{for(const event of events)for(const[res,{filter}]of clients)if(event.event==='stream.gap'||!filter||filter.has(event.event))write(res,event);return events;};
 app.get('/events/semantic',(req,res)=>{
  if(closed){res.status(503).json({error:{code:'EVENT_STREAM_CLOSED',message:'Der Ereignisstream wurde geschlossen.'}});return;}
  let filter=null;
  if(req.query.events!==undefined){
   if(typeof req.query.events!=='string'||req.query.events.length>1024){res.status(400).json({error:{code:'INVALID_EVENT_FILTER',message:'Eine kommagetrennte Liste bekannter Ereignisnamen verwenden.'}});return;}
   const names=req.query.events.split(',');if(!names.length||names.some(name=>!EVENT_NAMES.includes(name))){res.status(400).json({error:{code:'INVALID_EVENT_FILTER',message:'Der Filter enthält keinen gültigen bekannten Ereignisnamen.'}});return;}
   filter=new Set(names);
  }
  if(clients.size>=maxClients){res.status(503).json({error:{code:'EVENT_SUBSCRIBER_LIMIT',message:'Die begrenzte Anzahl von Ereignisabonnenten ist erreicht.'}});return;}
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});
  const writer=createSseWriter(res,{maxPendingBytes,onClose:reason=>{clients.delete(res);if(reason==='BUFFER_LIMIT')dropped++;}});clients.set(res,{filter,writer});
  write(res,{event:'stream.ready',data:{baselineRequired:true,resumeSupported:false,currentSequence:projector.status.sequence,supportedEvents:filter?[...filter]:EVENT_NAMES,coalesced:true,atomic:false}});
 });
 const timer=setInterval(()=>{for(const {writer} of clients.values())writer.write(': heartbeat\n\n');},15000);timer.unref();
 return {publish:message=>broadcast(projector.ingest(message)),inventory:data=>broadcast(projector.ingestInventory(data)),reset:reason=>broadcast([projector.reset(reason)]),get status(){return {subscribers:clients.size,droppedSubscribers:dropped,...projector.status};},close(){closed=true;clearInterval(timer);for(const {writer} of clients.values())writer.close();clients.clear();}};
}
