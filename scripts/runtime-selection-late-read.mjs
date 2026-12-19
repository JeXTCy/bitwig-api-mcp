import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {equivalentContent} from '../src/tracks.mjs';
const file=new URL('../logs/selection-move-guard-journal.json',import.meta.url);
const j=JSON.parse(await readFile(file,'utf8')),s=j.stages['selection-note-crud-and-context-guard'];
const client=new Client({name:'late-selection-getter-only',version:'0.1.0'});
try {
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});const d=r.structuredContent||JSON.parse(r.content[0].text);if(!d.success)throw new Error(d.error?.code||d.state);return d;};
 const read=async path=>(await call('bitwig_api_read',{path})).value;
 if(j.lateSelectionRead)throw new Error('Später Read bereits begonnen; nicht überschreiben.');
 if(await read('application.projectName')!=='New 1'||await read('transport.isPlaying')!==false)throw new Error('PROJECT_SCOPE_CHANGED');
 const r=j.lateSelectionRead={startedAt:new Date().toISOString(),retryDispatched:false,notes:[]};
 await writeFile(file,JSON.stringify(j,null,2)+'\n');
 const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());r.buildId=health.state.buildId;
 r.owner=await read('launcherSelection.track.channelId');r.sceneIndex=await read('launcherSelection.slot.sceneIndex');
 if(r.owner!==j.owned.Kick||r.sceneIndex!==2)throw new Error('Später Auswahl-Read passt nicht zur eigenen Ziel-ID.');
 for(let channel=0;channel<16;channel++){
  const n=await call('bitwig_get_notes',{cursor:'selection',channel});
  if(n.data.context!==s.afterDelete.binding.context)throw new Error('STALE_TARGET');
  r.notes.push(...n.data.notes);
 }
 r.loopLength=await read('launcherSelection.getLoopLength');r.loopStart=await read('launcherSelection.getLoopStart');
 r.context=s.afterDelete.binding.context;
 r.verified=health.buildMatches&&health.bitwigConnected&&health.state.buildId===s.buildId&&equivalentContent(r.notes,s.before.notes)&&r.loopLength===s.before.loopLength&&r.loopStart===s.before.loopStart;
 r.completedAt=new Date().toISOString();
 s.completed=false;s.terminalError='READBACK_MISMATCH';
 await writeFile(file,JSON.stringify(j,null,2)+'\n');
 console.log(JSON.stringify({lateReadVerified:r.verified,retryDispatched:false,originalBindFailed:true,notes:r.notes.length,scene:r.sceneIndex}));
 if(!r.verified)process.exitCode=1;
}finally{await client.close();}
