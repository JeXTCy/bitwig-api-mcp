import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),reportPath=join(root,'docs/DISCOVERY_PATTERNS_HTTP_ACCEPTANCE_20261011.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
const importCommon=path=>import(pathToFileURL(join(common,path)));
const [{Client},{StreamableHTTPClientTransport},{Bridge},{startServer,definitions},{ownedSession},{z},{productionSchema,compileProduction}]=await Promise.all([
 importCommon('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),importCommon('node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js'),importCommon('src/bridge.mjs'),importCommon('src/server.mjs'),importCommon('scripts/owned-session.mjs'),importCommon('node_modules/zod/index.js'),importCommon('src/production.mjs')
]);
const freePort=()=>new Promise((done,fail)=>{const s=createServer();s.once('error',fail);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(e=>e?fail(e):done(p));});});
const port=await freePort();assert.ok(![8875,8876].includes(port));
const bridge=new Bridge(0);let nativeCallAttempts=0;const call=bridge.call.bind(bridge);bridge.call=(...args)=>{nativeCallAttempts++;return call(...args);};
const runtime=await startServer({port,bridge,token:undefined}),client=new Client({name:'local-discovery-patterns-acceptance',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)),owned=ownedSession(client,transport);
const report={schemaVersion:1,timestamp:new Date().toISOString(),status:'RUNNING',developmentOnly:true,installedReleaseChanged:false,nativeAccepted:false,fullGoalComplete:false};
let lifecycle;
try{
 await client.connect(transport);assert.equal(bridge.connected,false);report.tools=(await client.listTools()).tools.length;report.resources=(await client.listResources()).resources.length;assert.equal(report.tools,81);assert.equal(report.tools,definitions.length);assert.equal(report.resources,2);
 const files=[];let offset=0;
 do{const response=await owned.client.callTool({name:'bitwig_find_device_files',arguments:{offset,limit:64}}),r=response.structuredContent;assert.equal(r.success,true);assert.equal(r.verified,true);assert.equal(r.executed,false);assert.equal(r.dawCallsIssued,0);files.push(...r.files);offset=r.nextOffset;}while(offset!==null);
 const metadata=JSON.parse(await readFile(join(common,'docs/DEVICE_FILE_CATALOG.json'),'utf8')),diskNames=(await readdir(metadata.directory,{withFileTypes:true})).filter(e=>e.isFile()&&/\.(bwdevice|bwpreset)$/i.test(e.name));
 assert.equal(files.length,diskNames.length);
 for(const f of files){assert.equal(f.nativeInsertionVerified,false);assert.equal(f.expectedDeviceNameVerified,false);const bytes=await readFile(f.path);assert.equal(bytes.length,f.bytes);assert.equal(sha(bytes),f.sha256);assert.deepEqual(f.source,{kind:'file',path:f.path});}
 report.filesIndependentlyRead=files.length;report.catalogContentDigest=sha(JSON.stringify(files));report.fileVerificationScope='fresh_local_file_presence_and_sha256_only';report.fileNativeInsertionVerified=false;
 const scope={project:'OWN_TEST_PROJECT',projectRootId:'DISCOVER_ROOT_ID',buildId:'0'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
 const patterns=[{kind:'repeat',notes:[{step:0,pitch:60,velocity:90,duration:0.25},{step:2,pitch:64,velocity:85,duration:0.25}],intervalSteps:8,repetitions:4},{kind:'rhythm',periodSteps:16,repetitions:2,lanes:[{pitch:36,steps:[0,4,8,12]},{pitch:42,steps:[2,6,10,14],velocity:70}]},{kind:'chords',chords:[{step:0,pitches:[60,64,67],duration:4,velocity:90},{step:16,pitches:[57,60,64],duration:4,velocity:85}]}];
 report.patternPlans=[];
 for(const pattern of patterns){
  const args={expectedScope:scope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Pattern',clips:[{section:'intro',pattern}]}],confirm:true,dryRun:true};
  const r=(await owned.client.callTool({name:'bitwig_build_production',arguments:args})).structuredContent;assert.equal(r.success,true);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.patternCount,1);assert.equal(r.plan.at(-1).id,'track0disarm');assert.equal(r.grid.absoluteCoordinatesVerified,false);
  const compiled=compileProduction(z.object(productionSchema).strict().parse(args)),notes=compiled.steps.find(s=>s.tool==='bitwig_set_notes').arguments.notes;assert.equal(r.noteCount,notes.length);
  report.patternPlans.push({kind:pattern.kind,noteCount:r.noteCount,stepsPlanned:r.stepsPlanned,noteDigest:sha(JSON.stringify(notes)),patternCount:r.patternCount,finalNewTrackDisarmPresent:true,verified:r.verified,executed:r.executed,absoluteCoordinatesVerified:false});
 }
 assert.deepEqual(report.patternPlans.map(p=>p.noteCount),[8,16,6]);
 const rejected=(await owned.client.callTool({name:'bitwig_find_device_files',arguments:{directory:'C:/Other'}})).structuredContent;assert.equal(rejected.error.code,'INVALID_ARGUMENTS');assert.equal(rejected.executed,false);report.arbitraryDirectoryRejectedBeforeHandler=true;
 assert.equal(nativeCallAttempts,0);report.nativeCallAttempts=0;report.bitwigConnected=bridge.connected;report.status='LOCAL_HTTP_DISCOVERY_AND_PATTERN_DRY_PLANS_VERIFIED_NATIVE_PENDING';
}finally{try{lifecycle=await owned.close();report.ownSession=lifecycle;}finally{await runtime.close();}}
assert.equal(lifecycle.ownSessionTerminated,true);assert.equal(lifecycle.unresolvedRequests,0);
await new Promise((done,fail)=>{const s=createServer();s.once('error',fail);s.listen(port,'127.0.0.1',()=>s.close(e=>e?fail(e):done()));});report.isolatedListenerReleased=true;
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,tools:report.tools,files:report.filesIndependentlyRead,patternNoteCounts:report.patternPlans.map(p=>p.noteCount),nativeCallAttempts,ownSession:lifecycle}));
