import net from 'node:net';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import {bridgeTransportFailure} from './bridge-transport-errors.mjs';
import { eventEnvelopeMatches, eventScope, sameEventScope } from './event-origin.mjs';
import {bridgeGateRejection,recordBridgeSend} from './bridge-dispatch-scope.mjs';

export class Bridge extends EventEmitter {
  constructor(port = 8876) { super(); this.port = port; this.socket = null; this.connection = null; this.connectionGeneration = 0; this.scopeGeneration = 0; this.lifecycleSequence = 0; this.lifecycle = []; this.pending = new Map(); this.state = null; this.lastEvent = null; this.closed = false; this.acceptedScopedEvents = 0; this.rejectedScopeEvents = 0; }
  // Bounded metadata only: never command payloads, project names or exception text.
  recordLifecycle(reason, requestId) {
    this.lifecycle.push({sequence:++this.lifecycleSequence,monotonicMs:performance.now(),generation:this.connectionGeneration,scopeGeneration:this.scopeGeneration,reason,...eventScope(this.state),...(requestId?{requestId}:{})});
    if(this.lifecycle.length>32)this.lifecycle.shift();
  }
  get lifecycleStatus() {return {generation:this.connectionGeneration,scopeGeneration:this.scopeGeneration,sequence:this.lifecycleSequence,connected:this.connected,pending:this.pending.size,events:this.lifecycle.map(e=>({...e})),causeAttribution:'OBSERVED_TRANSPORT_ONLY'};}
  rejectPending(socket, reason) {
    for(const [id,p] of this.pending)if(p.socket===socket){const error=bridgeTransportFailure(reason);clearTimeout(p.timer);this.pending.delete(id);this.recordLifecycle(error.code,id);p.reject(error);}
  }
  get connected() { return !!this.socket && !this.socket.destroyed && this.state !== null && Date.now() - (this.lastEvent || 0) < 5000; }
  get compatible() { return this.connected && (!this.expectedBuildId || this.state.buildId === this.expectedBuildId); }
  connect() {
    if (this.closed || this.connection && !this.connection.destroyed) return;
    clearTimeout(this.retry);
    if(this.connection)this.rejectPending(this.connection,'connection_replaced');
    this.socket=null;this.state=null;this.lastEvent=null;
    const socket = net.createConnection({ host: '127.0.0.1', port: this.port });
    this.connection=socket;const generation=++this.connectionGeneration;this.recordLifecycle('CONNECT_ATTEMPT');
    const current=()=>this.connection===socket&&this.connectionGeneration===generation&&!this.closed;
    socket.setNoDelay(true); let buffer = '';const decoder=new StringDecoder('utf8');
    socket.on('connect', () => { if(!current()){socket.destroy();return;}this.socket = socket;this.recordLifecycle('SOCKET_CONNECTED'); });
    socket.on('data', chunk => {
      if(!current())return;
      buffer += decoder.write(chunk);
      if (buffer.length > 8 * 1024 * 1024) { this.recordLifecycle('FRAME_LIMIT');socket.destroy(); return; }
      let i;
      while ((i = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
        try {
          const msg = JSON.parse(line);
          if (msg.event) {
            if (!eventEnvelopeMatches(msg,this.state) || (msg.event!=='state'&&!this.connected)) { this.rejectedScopeEvents++; continue; }
            if (msg.event === 'state') {
              if(this.state&&(!sameEventScope(this.state,msg.data)||this.state.projectName!==msg.data.projectName)){
                this.scopeGeneration++;
                this.recordLifecycle('STATE_SCOPE_CHANGED');
                this.rejectPending(socket,'state_scope_changed');
              }
              this.state = msg.data; this.lastEvent = Date.now();
            }
            this.acceptedScopedEvents++;
            this.emit('event', msg);
          } else if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id);
            if(p.socket!==socket||p.generation!==generation||!sameEventScope(p.scope,this.state)||p.projectName!==this.state?.projectName){this.rejectPending(socket,'response_scope_stale');continue;}
            clearTimeout(p.timer); this.pending.delete(msg.id);this.recordLifecycle('RECEIPT_RECEIVED',msg.id);p.resolve(msg.result);
          }
        } catch { this.recordLifecycle('FRAME_REJECTED');socket.destroy();return; }
      }
    });
    socket.on('error', () => {if(current())this.recordLifecycle('SOCKET_ERROR');});
    socket.on('close', () => {
      this.rejectPending(socket,'socket_closed');
      if(this.connection!==socket||this.connectionGeneration!==generation)return;
      this.recordLifecycle('SOCKET_CLOSED');this.connection=null;this.socket=null;this.state=null;this.lastEvent=null;
      if (!this.closed) this.retry = setTimeout(() => this.connect(), 1000);
    });
  }
  async call(command) {
    if (!this.connected) throw bridgeGateRejection('EXTENSION_NOT_CONNECTED', 'Neue Java-Extension nicht verbunden. Bitwig API MCP unter Controllers aktivieren.');
    if (!this.compatible) throw bridgeGateRejection('EXTENSION_BUILD_MISMATCH', 'Die geladene Extension entspricht nicht dem aktuellen Build. Aktuelle bwextension kopieren und Controller neu laden.');
    if (this.pending.size >= 64 || this.socket.writableLength > 1024 * 1024) throw bridgeGateRejection('BACKPRESSURE', 'Brückenwarteschlange ist voll.');
    const id = randomUUID();
    const socket=this.socket,generation=this.connectionGeneration,scopeGeneration=this.scopeGeneration,scope=eventScope(this.state),projectName=this.state.projectName;
    const line=JSON.stringify({ ...command, id, deadline: Date.now() + 10000 }) + '\n';
    const result=await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id);this.recordLifecycle('REQUEST_TIMEOUT',id); reject(bridgeTransportFailure('request_timeout')); }, 12000);
      this.pending.set(id, { resolve, reject, timer, socket, generation, scope, projectName });
      // Count before write: even a throwing write does not prove zero delivery.
      recordBridgeSend();
      this.recordLifecycle('REQUEST_DISPATCH',id);
      try{socket.write(line);}catch(error){clearTimeout(timer);this.pending.delete(id);this.recordLifecycle('WRITE_THROW',id);reject(error);}
    });
    if(this.connection!==socket||this.connectionGeneration!==generation||this.scopeGeneration!==scopeGeneration||!sameEventScope(scope,this.state)||projectName!==this.state?.projectName){
      this.recordLifecycle('RECEIPT_SCOPE_STALE',id);
      throw bridgeTransportFailure('receipt_scope_stale');
    }
    return result;
  }
  close() { this.closed = true; clearTimeout(this.retry);this.recordLifecycle('HOST_CLOSE_REQUESTED');this.rejectPending(this.connection,'host_closed');this.connection?.destroy();this.connection=null;this.socket=null;this.state=null;this.lastEvent=null; }
}
