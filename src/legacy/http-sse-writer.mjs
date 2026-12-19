/** Ordered, bounded SSE output. A false write means accepted bytes need drain. */
export function createSseWriter(res,{maxPendingBytes=65536,onClose=()=>{}}={}){
 if(!Number.isInteger(maxPendingBytes)||maxPendingBytes<1024)throw Error('Ungültige Ereignisstream-Puffergrenze.');
 let closed=false,blocked=false,queuedBytes=0;const queue=[];
 const finish=(reason,destroy=false)=>{
  if(closed)return;closed=true;queue.length=0;queuedBytes=0;
  res.removeListener('drain',drain);res.removeListener('close',gone);res.removeListener('error',failed);
  onClose(reason);if(destroy)res.destroy();else if(!res.destroyed&&!res.writableEnded)res.end();
 };
 const send=frame=>{try{blocked=!res.write(frame);return true;}catch{finish('WRITE_ERROR',true);return false;}};
 const drain=()=>{blocked=false;while(!closed&&!blocked&&queue.length){const frame=queue.shift();queuedBytes-=Buffer.byteLength(frame);send(frame);}};
 const gone=()=>finish('DISCONNECTED');const failed=()=>finish('WRITE_ERROR',true);
 res.on('drain',drain);res.once('close',gone);res.once('error',failed);
 return {write(frame){
  if(closed)return false;if(res.destroyed||res.writableEnded){finish('DISCONNECTED');return false;}
  const bytes=Buffer.byteLength(frame);
  if(queuedBytes+res.writableLength+bytes>maxPendingBytes){finish('BUFFER_LIMIT');return false;}
  if(blocked){queue.push(frame);queuedBytes+=bytes;return true;}return send(frame);
 },close(){finish('SERVER_CLOSED');},get status(){return {closed,blocked,queuedBytes,pendingBytes:queuedBytes+res.writableLength,maxPendingBytes};}};
}
