import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createSmokeClient} from '../scripts/smoke-client-adapter.mjs';
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(resolve(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const {ownedSession}=await import(pathToFileURL(resolve(release.releaseDirectory,'scripts/owned-session.mjs')));
test('SDK discovery keeps its receiver and writes use only tracked callTool',async()=>{
 let rawCalls=0,trackedCalls=0;const sdk={marker:42,listTools(args){assert.equal(this.marker,42);assert.deepEqual(args,{cursor:'fixture'});return {tools:[{name:'fixture'}]};},callTool(){rawCalls++;throw Error('unguarded call');}};
 const adapter=createSmokeClient(sdk,{client:{callTool:async args=>{trackedCalls++;assert.equal(args.name,'fixture');return {structuredContent:{executed:false,success:true}};}}});
 assert.equal((await adapter.listTools({cursor:'fixture'})).tools.length,1);assert.equal((await adapter.callTool({name:'fixture'})).structuredContent.success,true);assert.equal(rawCalls,0);assert.equal(trackedCalls,1);
});
test('unknown mutation outcome still prevents automatic own session DELETE',async()=>{
 let deleted=0,closed=0;const sdk={listTools(){return {tools:[]};},callTool:async()=>({structuredContent:{executed:null,executionUnknown:true}}),close:async()=>{closed++;}},transport={sessionId:'own-fixture',terminateSession:async()=>{deleted++;}};
 const owned=ownedSession(sdk,transport),adapter=createSmokeClient(sdk,owned);await adapter.listTools();await adapter.callTool({name:'fixture'});const result=await owned.close();assert.equal(result.unresolvedRequests,1);assert.equal(result.ownSessionTerminated,false);assert.equal(deleted,0);assert.equal(closed,1);
});
