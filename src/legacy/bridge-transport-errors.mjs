import {DomainError} from './core.mjs';

// Only owned Bridge lifecycle sites select these reasons. Never use an
// arbitrary transport exception's code/message as protocol response data.
const definitions=new Map([
 ['connection_replaced',['EXTENSION_NOT_CONNECTED','Alte Verbindung ersetzt; dispatchte Ausführung bleibt ungeklärt.']],
 ['socket_closed',['EXTENSION_NOT_CONNECTED','Verbindung zur Extension unterbrochen; ausgeführte Änderungen müssen neu gelesen werden.']],
 ['host_closed',['EXTENSION_NOT_CONNECTED','Bridge geschlossen; dispatchte Ausführung bleibt ungeklärt.']],
 ['state_scope_changed',['EXTENSION_SCOPE_CHANGED','Extension- oder Projektbindung während eines dispatchten Auftrags geändert; Wirkung unbekannt. Nicht wiederholen.']],
 ['response_scope_stale',['EXTENSION_SCOPE_CHANGED','Antwortbindung veraltet; Wirkung unbekannt.']],
 ['receipt_scope_stale',['EXTENSION_SCOPE_CHANGED','Receipt empfangen, aber seine Verbindung oder Instanz vor Verwendung entwertet; keine Folgeaktion.',{receiptReceived:true,receiptScopeStale:true}]],
 ['request_timeout',['TIMEOUT','Bitwig hat nicht rechtzeitig geantwortet; tatsächlicher Zustand unbekannt.']]
]);
const owned=new WeakSet();
export function bridgeTransportFailure(reason){
 const definition=definitions.get(reason);
 if(!definition)throw new TypeError('Unbekannter interner Brückenfehlergrund.');
 const error=new DomainError(definition[0],definition[1],{...definition[2]});
 // Existing owned postchecks may add structured navigation diagnostics.
 // The emitted code/message must retain their original, declared identity.
 Object.defineProperties(error,{code:{writable:false,configurable:false},message:{writable:false,configurable:false}});
 owned.add(error);return error;
}
export const isBridgeTransportFailure=error=>owned.has(error);
