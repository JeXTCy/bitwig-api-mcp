import net from 'node:net';
import tls from 'node:tls';
import dgram from 'node:dgram';
import {syncBuiltinESMExports} from 'node:module';
// No external systems: only fake browser/audio/MIDI and injected fake fetches.
const forbidden=()=>{throw Error('REFERENCE_BROWSER_EXTERNAL_NETWORK_FORBIDDEN');};
net.Socket.prototype.connect=forbidden;
net.Server.prototype.listen=forbidden;
tls.connect=forbidden;
dgram.createSocket=forbidden;
globalThis.fetch=forbidden;
syncBuiltinESMExports();
// Node 26 can expose an undefined localStorage; the reference setup has a fallback.
if (!globalThis.localStorage) {
  const entries = new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return entries.size;},clear(){entries.clear();},
    getItem(key){return entries.get(String(key))??null;},
    setItem(key,value){entries.set(String(key),String(value));},
    removeItem(key){entries.delete(String(key));},
    key(index){return [...entries.keys()][index]??null;},
  }});
}
