import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createMcp,createService,definitions} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {installErrorContract} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-adapter.mjs';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';

// This is a host/filesystem runtime survey. It never starts the production
// native host, calls Bridge.connect(), or supplies a fake Bitwig connection.
const dev=resolve('release-candidates/note-preflight-evidence-20261010');
const require=createRequire(join(dev,'package.json'));
const express=require('express');
const sdk=rel=>import(pathToFileURL(join(dev,'node_modules/@modelcontextprotocol/sdk/dist/esm',rel)));
const [{Client},{StreamableHTTPClientTransport},{createMcpExpressApp}]=await Promise.all([
 sdk('client/index.js'),sdk('client/streamableHttp.js'),sdk('server/express.js')
]);
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const followup=process.argv[2]==='--reviewed-driver-followup';
assert.ok(process.argv.length===2||followup&&process.argv.length===3,'EXACT_REVIEWED_MODE_REQUIRED');
const reportPath='docs/G8_OWNED_HOST_FILES_RUNTIME'+(followup?'_CORRECTED':'')+'_20261018.json';
const root=resolve('logs/host-files-owned-20261018');
const allowed=new Set(['bitwig_find_audio_files','bitwig_inspect_audio_file','bitwig_analyze_audio_file','bitwig_inspect_midi_file','bitwig_find_preset_files','bitwig_search_tools']);
const report={startedAt:new Date().toISOString(),status:'RUNNING',userDecision:'KEEP_OPEN_OFFLINE_ONLY',
 verificationLayer:'ACTUAL_HOST_FILESYSTEM_AND_OWNED_PROCESS_RUNTIME_OVER_PRODUCTION_SDK_HTTP',
 fixtureScope:'SELF_GENERATED_WORKSPACE_FILES_ONLY',root,actions:[],cases:[],
 nativeBitwigVerified:false,bitwigConnected:false,fullGoalComplete:false,secondBrainSynced:false,
 new1Actions:0,bitwigRestarts:0,extensionChanges:0,nativeCalls:0};
// Exclusive artifacts: a failed run is evidence, never silently overwritten.
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
if(!followup)await mkdir(root);
const save=()=>writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
let endpoint,server,client,transport,bridge,bridgeCalls=0,connectCalls=0;
const audit=[];
let expectedOwnedFiles=[];
function disconnected(){assert.equal(bridge.closed,true);assert.equal(bridge.connected,false);assert.equal(bridge.connectionGeneration,0);assert.equal(bridge.socket,null);assert.equal(bridge.connection,null);assert.equal(bridge.pending.size,0);assert.equal(bridgeCalls,0);assert.equal(connectCalls,0);}
async function call(label,name,args,validate){
 assert.ok(allowed.has(name));disconnected();
 const action={index:report.actions.length,label,name,args};report.actions.push(action);await save();
 const reply=await client.callTool({name,arguments:args},undefined,{timeout:60000});
 action.result=reply.structuredContent;action.isError=reply.isError===true;
 assert.ok(action.result,'Actual structured result required');
 assert.notEqual(action.result.executionUnknown,true);
 if('dawCallsIssued' in action.result)assert.equal(action.result.dawCallsIssued,0);
 disconnected();validate(action.result);
 report.cases.push({label,name,status:'PASS_HOST_RUNTIME_PARTIAL',expectedFailure:action.result.success===false,errorCode:action.result.error?.code??null,actionIndex:action.index});
 await save();console.log(JSON.stringify({label,status:report.cases.at(-1).status}));return action.result;
}
const success=r=>{assert.equal(r.success,true);assert.equal(r.verified,true);};
const failure=code=>r=>{assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.error.code,code);};
try{
 const pre=await json('docs/BINDING_CLUSTER_PREBUILD_VERIFIED_20261018.json');
 report.candidateBuildId=pre.expectedBuildId;
 for(const f of pre.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
 report.productSourceFilesVerifiedBefore=pre.sourceTree.length;
 const audio=join(root,'audio'),presets=join(root,'presets');
 if(!followup){await mkdir(audio);await mkdir(presets);await mkdir(join(audio,'.git'));}
 const files=new Map();
 const frames=48000,sampleRate=48000,amplitude=.25,frequency=1000;
 const pcm=Buffer.alloc(frames*2);let squares=0,peak=0;
 for(let n=0;n<frames;n++){const value=Math.round(Math.sin(2*Math.PI*frequency*n/sampleRate)*amplitude*32767);pcm.writeInt16LE(value,n*2);squares+=(value/32768)**2;peak=Math.max(peak,Math.abs(value/32768));}
 const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(sampleRate,24);header.writeUInt32LE(sampleRate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);
 const wav=Buffer.concat([header,pcm]);
 const wavPath=join(audio,'owned-sine-1000.wav');files.set(wavPath,wav);
 files.set(join(audio,'owned-second.wav'),wav);
 files.set(join(audio,'.git','excluded.wav'),wav);
 // Hand-encoded SMF0: note60 ticks0..240 velocity100; note64 ticks480..960 velocity80.
 const events=Buffer.from([0,0x90,60,100,0x81,0x70,0x80,60,0,0x81,0x70,0x90,64,80,0x83,0x60,0x80,64,0,0,0xff,0x2f,0]);
 const mh=Buffer.alloc(22);mh.write('MThd');mh.writeUInt32BE(6,4);mh.writeUInt16BE(0,8);mh.writeUInt16BE(1,10);mh.writeUInt16BE(480,12);mh.write('MTrk',14);mh.writeUInt32BE(events.length,18);
 const midiPath=join(root,'owned-two-notes.mid');files.set(midiPath,Buffer.concat([mh,events]));
 const invalidMidiPath=join(root,'owned-invalid.mid');files.set(invalidMidiPath,Buffer.from('NOT_A_STANDARD_MIDI_FILE'));
 // Deliberately NOT a valid Bitwig preset. This checks the documented namespace
 // and byte-hash contract and its explicit formatValidityVerified=false boundary.
 const presetPath=join(presets,'owned-namespace-only.bwpreset');files.set(presetPath,Buffer.from('OWNED_NAMESPACE_CANDIDATE_NOT_A_VALID_PRESET\n'));
 const audioConfig=await json(join(dev,'docs/AUDIO_LIBRARY_PATHS.json'));
 const backend=await json(join(dev,'docs/AUDIO_ANALYSIS_BACKEND.json'));
 const audioMetadataFile=join(root,'audio-libraries.json'),presetMetadataFile=join(root,'preset-libraries.json'),backendFile=join(root,'analysis-backend.json');
 files.set(audioMetadataFile,Buffer.from(JSON.stringify({version:1,roots:[{id:'owned',path:audio},{id:'missing',path:join(root,'intentionally-missing')}],probe:audioConfig.probe},null,2)+'\n'));
 files.set(presetMetadataFile,Buffer.from(JSON.stringify({roots:[{id:'owned',path:presets},{id:'missing',path:join(root,'intentionally-missing-presets')}]},null,2)+'\n'));
 files.set(backendFile,Buffer.from(JSON.stringify(backend,null,2)+'\n'));
 if(followup){
  const prior=await json('docs/G8_OWNED_HOST_FILES_RUNTIME_20261018.json');
  assert.equal(prior.actions.length,0);assert.equal(prior.bridge.callAttempts,0);assert.equal(prior.bridge.connectAttempts,0);
  assert.equal(prior.ownHttpServerClosed,true);assert.equal(prior.status,'FAILED_PRESERVED_NO_RETRY');
  for(const [p,b] of files){assert.equal(sha(await readFile(p)),sha(b),p);assert.equal(prior.ownedFiles.find(f=>f.path===p)?.sha256,sha(b));}
  report.precedingDriverFailure={report:'docs/G8_OWNED_HOST_FILES_RUNTIME_20261018.json',reason:'Driver assumed additionalProperties=false for every tool. Actual verified search_tools discovery schema omits that property. No tool was called; all files unchanged. Compare actual published schema instead.',nativeCalls:0,toolCalls:0,ownedFixtureReusedWithoutWrites:true};
 }else for(const [p,b] of files)await writeFile(p,b,{flag:'wx'});
 expectedOwnedFiles=[...files].map(([path,b])=>({path,sha256:sha(b),bytes:b.length}));
 report.ownedFiles=expectedOwnedFiles;
 report.independentExpectations={sampleRate,frames,channels:1,pcmBits:16,frequency,amplitude,rmsDbfs:20*Math.log10(Math.sqrt(squares/frames)),samplePeakDbfs:20*Math.log10(peak),midi:{format:0,ppq:480,tracks:1,eventCount:5,notes:[{channel:0,pitch:60,startTick:0,endTick:240,durationTicks:240,velocity:100,releaseVelocity:0},{channel:0,pitch:64,startTick:480,endTick:960,durationTicks:480,velocity:80,releaseVelocity:0}]},presetFormatValid:false};
 class OfflineBridge extends Bridge{connect(){connectCalls++;return super.connect();}async call(q){bridgeCalls++;return super.call(q);}}
 bridge=new OfflineBridge();bridge.close();disconnected();
 const service=createService(bridge,{audioLibraryMetadataFile:audioMetadataFile,presetLibraryMetadataFile:presetMetadataFile,audioAnalysisBackendFile:backendFile,pluginSearchMetadataFile:join(root,'unused-plugin-metadata.json')});
 const app=createMcpExpressApp({host:'127.0.0.1'});app.use(express.json({limit:'1mb'}));
 app.use('/mcp',(req,res,next)=>{const messages=Array.isArray(req.body)?req.body:[req.body];if(messages.some(m=>m?.method==='tools/call'&&!allowed.has(m.params?.name)))return res.status(403).json({error:'OWNED_FILE_TOOL_ALLOWLIST_ONLY'});next();});
 endpoint=mountMcpSessions(app,()=>installErrorContract(createMcp(service),definitions,service,{audit:async entry=>audit.push(entry)}));
 server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 report.http={host:'127.0.0.1',port:server.address().port,stateful:true,productionSessionAndErrorContract:true};
 client=new Client({name:'owned-host-files-runtime',version:'20261018'});transport=new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${server.address().port}/mcp`));await client.connect(transport);
 const tools=(await client.listTools()).tools;assert.equal(tools.length,191);
 const verified=await json('docs/BINDING_CLUSTER_FINAL_OFFLINE_VERIFIED_20261018.json');assert.equal(sha(JSON.stringify(tools)),verified.toolContractsSha256);
 report.toolContractsSha256=verified.toolContractsSha256;report.discoveredTools=tools.length;
 for(const name of allowed){const t=tools.find(t=>t.name===name);assert.ok(t);assert.equal(t.annotations.readOnlyHint,true);assert.equal(t.annotations.destructiveHint,false);assert.deepEqual(t.inputSchema,pre.tools.find(t=>t.name===name).inputSchema);}
 let r=await call('audio_page_1','bitwig_find_audio_files',{libraryId:'owned',format:'wav',limit:1},r=>{success(r);assert.equal(r.total,2);assert.equal(r.items.length,1);assert.equal(r.nextOffset,1);assert.equal(r.allMatchedLocationsReturned,false);assert.ok(r.excluded.some(e=>e.code==='NON_CONTENT_DIRECTORY_EXCLUDED'));assert.equal(r.libraries.find(l=>l.id==='missing').state,'MISSING');});
 await call('audio_page_2','bitwig_find_audio_files',{libraryId:'owned',format:'wav',offset:1,limit:1},r=>{success(r);assert.equal(r.total,2);assert.equal(r.nextOffset,null);assert.equal(r.items.length,1);});
 r=await call('audio_exact_case_insensitive','bitwig_find_audio_files',{libraryId:'owned',query:'OWNED-SINE-1000',match:'exact',format:'wav'},r=>{success(r);assert.equal(r.total,1);assert.equal(r.items[0].path,wavPath);assert.equal(r.items[0].audioFormatVerified,false);});
 const args={libraryId:'owned',path:wavPath,expectedLocationFingerprint:r.items[0].locationFingerprint};
 await call('audio_no_matches','bitwig_find_audio_files',{libraryId:'owned',query:'absent'},r=>{success(r);assert.equal(r.total,0);});
 await call('audio_missing_root','bitwig_find_audio_files',{libraryId:'missing'},failure('AUDIO_LIBRARY_UNAVAILABLE'));
 await call('audio_unknown_library','bitwig_find_audio_files',{libraryId:'unknown'},failure('AUDIO_LIBRARY_NOT_FOUND'));
 await call('audio_root_injection','bitwig_find_audio_files',{libraryId:'owned',root:'C:/'},failure('INVALID_ARGUMENTS'));
 const inspected=await call('audio_real_ffprobe','bitwig_inspect_audio_file',args,r=>{success(r);assert.equal(r.file.sha256,sha(wav));assert.equal(r.file.bytes,wav.length);assert.equal(r.file.stableByteReadVerified,true);assert.equal(r.metadata.format,'wav');assert.equal(r.metadata.audioStreams[0].sampleRate,sampleRate);assert.equal(r.metadata.audioStreams[0].channels,1);assert.equal(r.metadata.audioStreams[0].bitsPerSample,16);assert.equal(r.metadata.rawTagsExposed,false);assert.equal(r.parserInputSnapshotBound,false);assert.equal(r.probe.closed,true);assert.equal(r.probe.exitCode,0);});
 await call('audio_stale_fingerprint','bitwig_inspect_audio_file',{...args,expectedLocationFingerprint:'0'.repeat(64)},failure('AUDIO_LOCATION_CHANGED'));
 await call('audio_outside_owned_root','bitwig_inspect_audio_file',{...args,path:midiPath},failure('AUDIO_PATH_OUTSIDE_LIBRARY'));
 const analysisArgs={...args,expectedSha256:inspected.file.sha256};
 await call('audio_real_ffmpeg_pcm_math','bitwig_analyze_audio_file',analysisArgs,r=>{success(r);const e=report.independentExpectations;assert.equal(r.measurements.decodedSampleFrames,frames);assert.ok(Math.abs(r.measurements.rmsDbfs-e.rmsDbfs)<.002);assert.ok(Math.abs(r.measurements.samplePeakDbfs-e.samplePeakDbfs)<.002);assert.equal(r.analysis.closed,true);assert.equal(r.analysis.exitCode,0);assert.equal(r.parserInputSnapshotBound,false);assert.equal(r.measurements.normalizationAppliedToSource,false);assert.equal(r.measurements.rawProcessOutputExposed,false);});
 await call('analysis_wrong_hash','bitwig_analyze_audio_file',{...analysisArgs,expectedSha256:'0'.repeat(64)},failure('LOCAL_FILE_HASH_MISMATCH'));
 await call('analysis_stale_fingerprint','bitwig_analyze_audio_file',{...analysisArgs,expectedLocationFingerprint:'0'.repeat(64)},failure('AUDIO_LOCATION_CHANGED'));
 await call('analysis_filter_injection','bitwig_analyze_audio_file',{...analysisArgs,filter:'volume=2'},failure('INVALID_ARGUMENTS'));
 await call('analysis_program_injection','bitwig_analyze_audio_file',{...analysisArgs,program:'not-allowed'},failure('INVALID_ARGUMENTS'));
 await call('midi_hand_encoded_note_pairs','bitwig_inspect_midi_file',{filePath:midiPath},r=>{success(r);assert.equal(r.file.sha256,sha(files.get(midiPath)));assert.equal(r.file.stableByteReadVerified,true);assert.equal(r.decoded.header.format,0);assert.equal(r.decoded.header.ticksPerBeat,480);assert.equal(r.decoded.eventCount,5);assert.equal(r.decoded.noteStarts,2);assert.deepEqual(r.decoded.tracks[0].notes,report.independentExpectations.midi.notes);assert.deepEqual(r.decoded.tracks[0].anomalies,[]);assert.equal(r.decoded.rawMetadataExposed,false);assert.equal(r.nativeBitwigVerified,false);});
 await call('midi_invalid_structure','bitwig_inspect_midi_file',{filePath:invalidMidiPath},failure('INVALID_MIDI_FILE'));
 await call('midi_wrong_extension','bitwig_inspect_midi_file',{filePath:wavPath},failure('INVALID_MIDI_PATH'));
 await call('midi_relative_path','bitwig_inspect_midi_file',{filePath:'owned-two-notes.mid'},failure('INVALID_MIDI_PATH'));
 await call('midi_extra_property','bitwig_inspect_midi_file',{filePath:midiPath,confirm:true},failure('INVALID_ARGUMENTS'));
 await call('preset_namespace_not_validity','bitwig_find_preset_files',{libraryId:'owned',query:'OWNED-NAMESPACE-ONLY',match:'exact'},r=>{success(r);assert.equal(r.total,1);assert.equal(r.files[0].path,presetPath);assert.equal(r.files[0].sha256,sha(files.get(presetPath)));assert.equal(r.files[0].formatValidityVerified,false);assert.equal(r.files[0].sourceBytesConsumedByBitwigVerified,false);assert.equal(r.nativePresetLoadVerified,false);});
 await call('preset_empty_page','bitwig_find_preset_files',{libraryId:'owned',offset:1},r=>{success(r);assert.equal(r.total,1);assert.deepEqual(r.files,[]);});
 await call('preset_missing_root','bitwig_find_preset_files',{libraryId:'missing'},failure('PRESET_LIBRARY_UNAVAILABLE'));
 await call('preset_root_injection','bitwig_find_preset_files',{libraryId:'owned',root:'C:/'},failure('INVALID_ARGUMENTS'));
 await call('registry_exact_tool_query','bitwig_search_tools',{query:'bitwig_inspect_midi_file',readOnly:true},r=>{success(r);assert.equal(r.total,1);assert.equal(r.tools[0].name,'bitwig_inspect_midi_file');assert.equal(r.dawConnectionVerified,false);assert.equal(r.toolRuntimeBehaviorVerified,false);assert.deepEqual(r.tools[0].inputSchema,tools.find(t=>t.name===r.tools[0].name).inputSchema);});
 await call('registry_page','bitwig_search_tools',{query:'',offset:0,limit:3},r=>{success(r);assert.equal(r.total,191);assert.equal(r.returned,3);assert.equal(r.nextOffset,3);});
 await call('registry_no_matches','bitwig_search_tools',{query:'owned_nonexistent_tool_20261018'},r=>{success(r);assert.equal(r.total,0);assert.deepEqual(r.tools,[]);});
 for(const f of expectedOwnedFiles){const s=await lstat(f.path);assert.equal(s.size,f.bytes);assert.equal(sha(await readFile(f.path)),f.sha256);}
 report.ownedFilesUnchangedAfter=true;
 for(const f of pre.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
 report.productSourceFilesVerifiedAfter=pre.sourceTree.length;
 report.status='PASS_HOST_RUNTIME_PARTIAL_NO_NATIVE_BITWIG_CLAIM';
}catch(error){report.status='FAILED_PRESERVED_NO_RETRY';report.failure={name:error.name,message:String(error.message).slice(0,800)};process.exitCode=1;}
finally{
 if(transport?.sessionId){try{await transport.terminateSession();report.ownSessionTerminated=true;}catch{report.ownSessionTerminated=false;}}
 await client?.close();await endpoint?.close();
 if(server)await new Promise(resolve=>server.close(resolve));
 report.ownHttpServerClosed=!!server&&!server.listening;
 if(bridge)disconnected();
 report.bridge={closed:bridge?.closed??null,connected:bridge?.connected??false,callAttempts:bridgeCalls,connectAttempts:connectCalls,pending:bridge?.pending.size??0};
 report.audit=audit;report.finishedAt=new Date().toISOString();
 report.passedCases=report.cases.length;report.toolCount=new Set(report.cases.map(c=>c.name)).size;
 report.artifactsRetained=true;
 await save();console.log(JSON.stringify({status:report.status,cases:report.passedCases,tools:report.toolCount,bridge:report.bridge,error:report.failure??null}));
}
