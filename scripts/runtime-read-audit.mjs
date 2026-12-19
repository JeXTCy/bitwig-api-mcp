import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const endpoint=process.env.BITWIG_MCP_URL||'http://127.0.0.1:8875/mcp';
const client=new Client({name:'bitwig-runtime-read-audit',version:'0.1.0'}),checks=[];
async function call(name,args={}){
  const response=await client.callTool({name,arguments:args});const result=response.structuredContent||JSON.parse(response.content[0].text);
  checks.push({tool:name,success:result.success===true,verified:result.verified===true,error:result.error?.code||(!result.success?result.state:undefined)});
  return result;
}
try{
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint),process.env.BITWIG_MCP_TOKEN?{requestInit:{headers:{Authorization:`Bearer ${process.env.BITWIG_MCP_TOKEN}`}}}:undefined));
  const capabilities=await call('bitwig_get_capabilities',{limit:1});
  const runtime=capabilities.runtime;
  const tracks=await call('bitwig_list_tracks');
  await call('bitwig_get_track_selection');
  await call('bitwig_get_scene_selection');
  await call('bitwig_get_scene_playback');
  await call('bitwig_transport',{action:'get'});
  const scenes=await call('bitwig_list_scenes',{offset:0,limit:32});
  if(tracks.success&&tracks.tracks.length){
    const track={id:tracks.tracks[0].id};
    const state=await call('bitwig_get_track',{track});
    await call('bitwig_list_clips',{track,offset:0,limit:32});
    await call('bitwig_get_track_meters',{track});
    if(state.success){await call('bitwig_api_read',{path:`${state.track.handle}.volume`});await call('bitwig_api_query',{path:`${state.track.handle}.volume`,method:'get'});}
  }
  const control=await call('bitwig_api_read',{path:'userControls.0.exists'});
  const unavailable=[];
  if(control.success&&control.value){await call('bitwig_api_read',{path:'userControls.0'});await call('bitwig_api_query',{path:'userControls.0',method:'get'});}else unavailable.push({path:'userControls.0',reason:control.success?'TARGET_ABSENT':'EXISTENCE_NOT_VERIFIED',valueReadVerified:false});
  const health=await fetch(new URL('/health',endpoint),process.env.BITWIG_MCP_TOKEN?{headers:{Authorization:`Bearer ${process.env.BITWIG_MCP_TOKEN}`}}:undefined).then(r=>r.json()),runtimeReady=health.bitwigConnected&&health.buildMatches&&Array.isArray(runtime?.data?.warnings)&&runtime.data.warnings.length===0;
  const report={timestamp:new Date().toISOString(),endpoint,currentBuildId:health.state?.buildId,currentBuildMatches:health.buildMatches,status:checks.every(c=>c.success)&&runtimeReady?'LIVE_READ_AUDIT_PASS':'LIVE_READ_AUDIT_INCOMPLETE',bitwigConnected:capabilities.bitwigConnected,trackCount:tracks.count,bankItemCount:tracks.bankItemCount,sceneCount:scenes.totalItems,runtime,checks,unavailable,note:'Lesende MCP-Aufrufe mit interner Cursor-/Banknavigation. Keine Projektinhalte gespeichert oder verändert; erfolgreiche Teilchecks beweisen keine vollständige API-Abdeckung. Nicht vorhandene User Controls haben keinen verifizierten Werte-Read.'};
  await writeFile(resolve(import.meta.dirname,'../docs/RUNTIME_READ_AUDIT.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));if(report.status!=='LIVE_READ_AUDIT_PASS')process.exitCode=1;
}catch(error){console.error(JSON.stringify({success:false,error:error.code||error.message}));process.exitCode=1;}finally{await client.close();}
