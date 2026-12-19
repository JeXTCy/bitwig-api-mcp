import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('../logs/cursor-navigation-journal.json',import.meta.url),j=JSON.parse(await readFile(file,'utf8')),client=new Client({name:'owned-cursor-navigation-probe',version:'0.1.0'});
const save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});return r.structuredContent||JSON.parse(r.content[0].text);};
 const read=async path=>{const r=await call('bitwig_api_read',{path});if(!r.success)throw new Error(r.error?.code);return r;};
 const owner=j.owned.Bass,move=j.stages['navigation-move-probe'];if(!move?.result?.verified||!owner||j.before.tracks.some(t=>t.id===owner))throw new Error('Eigener bereits ausgeführter Move fehlt.');
 const label=process.argv[2]||'inspect',method=process.argv[3];j.navigationProbes??={};if(j.navigationProbes[label])throw new Error('Probe bereits begonnen.');
 const state=async()=>{const paths=['application.projectName','cursorTrack.channelId','clip.track.channelId','clip.clipLauncherSlot.sceneIndex','clip.isPinned','clip.exists','clip.hasNext','clip.hasPrevious','cursorTrack.clips.5.sceneIndex','cursorTrack.clips.5.hasContent','cursorTrack.clips.5.isSelected'];const out={};for(const p of paths)out[p]=await read(p);return out;};
 const s=j.navigationProbes[label]={startedAt:new Date().toISOString(),before:await state()};await save();
 const values=s.before;if(values['application.projectName'].value!=='New 1'||values['cursorTrack.channelId'].value!==owner||values['clip.track.channelId'].value!==owner||values['cursorTrack.clips.5.sceneIndex'].value!==5||values['cursorTrack.clips.5.hasContent'].value!==true||values['clip.isPinned'].value!==false)throw new Error('Navigation außerhalb eigener Zielbindung verweigert.');
 if(method){if(!['selectNext','selectPrevious','selectFirst','selectLast'].includes(method))throw new Error('Ungültige Navigationsmethode.');s.request={path:'clip',method,confirm:true,preconditions:['application.projectName','cursorTrack.channelId','clip.track.channelId','clip.clipLauncherSlot.sceneIndex','clip.isPinned','cursorTrack.clips.5.sceneIndex','cursorTrack.clips.5.hasContent'].map(path=>({path,value:values[path].value,context:values[path].context}))};await save();s.result=await call('bitwig_api_invoke',s.request);await save();await new Promise(r=>setTimeout(r,500));}
 s.after=await state();s.completedAt=new Date().toISOString();await save();console.log(JSON.stringify({label,method,result:s.result,before:Object.fromEntries(Object.entries(s.before).map(([p,r])=>[p,r.value])),after:Object.fromEntries(Object.entries(s.after).map(([p,r])=>[p,r.value]))}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await client.close();}
