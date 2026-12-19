import {registerHooks,createRequire,syncBuiltinESMExports} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import net from 'node:net';
const root=resolve(import.meta.dirname,'../research/beat-twin'),require=createRequire(join(root,'package.json')),wsManifest=require.resolve('ws/package.json'),wsPackage=JSON.parse(readFileSync(wsManifest,'utf8')),wsPath=resolve(dirname(wsManifest),wsPackage.exports['.'].import),loaded=new Set(),ownedPorts=new Map();
const evidence=process.env.BT_REFERENCE_SOURCE_EVIDENCE;
const sources=new Map([
 ['core','packages/core/src/index.ts'],['commands','packages/commands/src/index.ts'],['daw-contract','packages/daw-contract/src/index.ts'],['agent-contract','packages/agent-contract/src/index.ts'],['gateway-core','packages/gateway-core/src/index.ts'],['gateway-http','packages/gateway-http/src/index.ts'],['gateway-http/browser-nanodaw-websocket','packages/gateway-http/src/browser-nanodaw-websocket.js'],['litert-provider','packages/litert-provider/src/index.ts'],['retention','packages/retention/src/index.ts'],['bitwig-adapter','packages/adapters/bitwig/src/index.ts'],['nanodaw-adapter','packages/adapters/nanodaw/src/index.ts'],
].map(([name,path])=>['@beat-twin/'+name,path]));
sources.set('@beat-twin/nanodaw-mcp','packages/mcp/src/index.ts');
sources.set('@beat-twin/audio-tone','packages/audio-tone/src/index.ts');
registerHooks({resolve(specifier,context,next){let file;
 if(sources.has(specifier))file=join(root,sources.get(specifier));
 else if(specifier==='ws')file=wsPath;
 else if(specifier.startsWith('.')&&specifier.endsWith('.js')&&context.parentURL?.startsWith(pathToFileURL(root).href)){const candidate=resolve(dirname(fileURLToPath(context.parentURL)),specifier);if(!existsSync(candidate)&&existsSync(candidate.slice(0,-3)+'.ts'))file=candidate.slice(0,-3)+'.ts';}
 if(file){if(file.startsWith(root)&&!loaded.has(file)){loaded.add(file);if(evidence)appendFileSync(evidence,JSON.stringify({kind:'source-import',path:file.slice(root.length+1).replaceAll('\\','/')})+'\n');}return {url:pathToFileURL(file).href,shortCircuit:true};}return next(specifier,context);
}});
// Read-only test harness boundary: only this process's own loopback listeners.
const originalListen=net.Server.prototype.listen,originalConnect=net.Socket.prototype.connect;
const local=h=>['127.0.0.1','::1','localhost'].includes(h);
net.Server.prototype.listen=function(...args){const first=args[0],port=typeof first==='object'?first.port:first,host=typeof first==='object'?first.host:typeof args[1]==='string'?args[1]:undefined;if(!Number.isInteger(port)||!local(host)||(port!==0&&!ownedPorts.has(port)))throw Error('REFERENCE_NON_OWNED_LISTENER_FORBIDDEN');
 this.once('listening',()=>{const a=this.address();if(a&&typeof a==='object'){ownedPorts.set(a.port,(ownedPorts.get(a.port)??0)+1);if(evidence)appendFileSync(evidence,JSON.stringify({kind:'owned-loopback-listener',port:a.port,host:a.address})+'\n');this.once('close',()=>{const n=(ownedPorts.get(a.port)??1)-1;if(n===0)ownedPorts.delete(a.port);else ownedPorts.set(a.port,n);});}});return originalListen.apply(this,args);};
net.Socket.prototype.connect=function(...args){const first=Array.isArray(args[0])?args[0][0]:args[0],port=typeof first==='object'?Number(first.port):Number(first),host=typeof first==='object'?first.host:typeof args[1]==='string'?args[1]:'localhost';if(!Number.isInteger(port)||!local(host)||!ownedPorts.has(port))throw Error('REFERENCE_NON_OWNED_CONNECTION_FORBIDDEN');return originalConnect.apply(this,args);};
syncBuiltinESMExports();
