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
