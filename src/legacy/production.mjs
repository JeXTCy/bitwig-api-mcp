import {z} from 'zod';
import {batchScope,executeBatch} from './batch.mjs';
import {DomainError} from './core.mjs';
import {productionClip,expandProductionPattern,validateProductionNoteLayout} from './production-patterns.mjs';
import {launcherFileSchema,inspectLauncherFile} from './launcher-file.mjs';
import {extname} from 'node:path';
import {inspectDeviceSourceFile} from './device-insertion.mjs';
import {sortMarkerRows} from './cue-marker-workflow.mjs';

const normalized=z.number().finite().min(0).max(1),label=z.string().min(1).max(256);
export const insertionSource=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('bitwig'),id:z.string().uuid()}).strict(),
 z.object({kind:z.literal('vst3'),id:z.string().regex(/^[a-fA-F0-9]{32}$/)}).strict(),
 z.object({kind:z.literal('vst2'),id:z.number().int().min(-2147483648).max(2147483647)}).strict(),
 z.object({kind:z.literal('clap'),id:z.string().min(1).max(512).regex(/^[^\0\r\n]+$/)}).strict(),
 z.object({kind:z.literal('file'),path:z.string().min(1).max(1024),expectedSha256:z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict()
]);
const section=z.object({key:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/),name:label,lengthBeats:z.number().int().min(1).max(32)}).strict();
const fileClip=z.object({section:z.string().min(1).max(32),source:launcherFileSchema.source,expectedClipName:label,lengthMode:z.literal('source')}).strict();
const clip=z.union([productionClip,fileClip]);
const device=z.object({source:insertionSource,expectedName:label,parameters:z.array(z.object({name:label,value:normalized}).strict()).max(128).default([])}).strict();
const send=z.object({index:z.number().int().min(0).max(7),expectedName:label,value:normalized,sendMode:z.enum(['AUTO','PRE','POST']).optional(),enabled:z.boolean().optional()}).strict();
const track=z.object({name:label,type:z.enum(['instrument','audio','effect','hybrid']).default('instrument'),mute:z.boolean().default(true),volume:normalized.optional(),pan:normalized.optional(),color:z.array(normalized).length(4).optional(),colorTolerance:z.number().finite().min(0).max(0.01).default(1e-6),devices:z.array(device).max(16).default([]),clips:z.array(clip).max(32).default([]),sends:z.array(send).max(8).default([])}).strict();
const group=z.object({name:label,tracks:z.array(label).min(1).max(16),mute:z.boolean().default(true),volume:normalized.optional(),pan:normalized.optional(),color:z.array(normalized).length(4).optional(),colorTolerance:z.number().finite().min(0).max(.01).default(1e-6)}).strict();
const markerBeat=z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER);
const cueMarkers=z.object({expectedCapacity:z.number().int().min(1).max(256),expectedCurrent:z.array(z.object({name:z.string().max(4096),positionBeats:markerBeat}).strict()).max(256),entries:z.array(z.object({name:label,positionBeats:markerBeat}).strict()).min(1).max(16),acknowledgeTransportPositionChanges:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),acknowledgeUnverifiedMarkerIdentity:z.literal(true)}).strict();
export const productionSchema={executionId:z.string().uuid().optional(),expectedScope:batchScope,expectedSceneCount:z.number().int().min(0).max(2147483600),sections:z.array(section).min(1).max(32),tracks:z.array(track).min(1).max(16),groups:z.array(group).max(16).default([]),tempoBpm:z.number().finite().min(20).max(666).optional(),timeSignature:z.tuple([z.number().int().min(1).max(32),z.number().int().refine(n=>[1,2,4,8,16,32].includes(n))]).optional(),cueMarkers:cueMarkers.optional(),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const ref=(step,path)=>({$ref:{step,path}});
// Schema examples only. These identifiers are placeholders, not discovered devices.
const exampleScope={project:'OWN_TEST_PROJECT',projectRootId:'DISCOVER_ROOT_ID',buildId:'0'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
export const productionExamples=[
 ['bitwig_build_production',{expectedScope:exampleScope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Own MIDI'}],cueMarkers:{expectedCapacity:16,expectedCurrent:[],entries:[{name:'Intro',positionBeats:0},{name:'Drop',positionBeats:48}],acknowledgeTransportPositionChanges:true,acknowledgeNoAutomaticRollback:true,acknowledgeUnverifiedMarkerIdentity:true},confirm:true,dryRun:true}],
 ['bitwig_build_production',{expectedScope:exampleScope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Audio',type:'audio',clips:[{section:'intro',source:{path:'C:/OWN_TEST_FILES/loop.wav',sha256:'0'.repeat(64)},expectedClipName:'loop',lengthMode:'source'}]},{name:'MIDI',clips:[{section:'intro',source:{path:'C:/OWN_TEST_FILES/line.mid',sha256:'0'.repeat(64)},expectedClipName:'line',lengthMode:'source'}]}],confirm:true,dryRun:true}],
 ['bitwig_import_launcher_file',{expectedScope:exampleScope,trackId:'DISCOVER_TRACK_ID',expectedTrackName:'Import',sceneIndex:0,source:{path:'C:/OWN_TEST_FILES/line.mid',sha256:'0'.repeat(64)},expectedClipName:'line',disarmTarget:true,confirm:true,dryRun:true}],
 ['bitwig_group_tracks',{expectedScope:exampleScope,expectedTrackCount:2,tracks:[{id:'DISCOVER_TRACK_ID_1',expectedName:'Kick'},{id:'DISCOVER_TRACK_ID_2',expectedName:'Bass'}],expectedParentTrackId:null,name:'Rhythm',confirm:true,dryRun:true}],
 ['bitwig_build_production',{expectedScope:exampleScope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Kick'},{name:'Bass'}],groups:[{name:'Rhythm',tracks:['Kick','Bass']}],confirm:true,dryRun:true}],
 ['bitwig_export_note_window',{expectedScope:exampleScope,cursor:'selection',context:'REPLACE_WITH_FRESH_BOUND_CLIP_CONTEXT',stepSizeBeats:.25,acknowledgeRelativeGrid:true,render:'basic_notes_without_expressions_or_playback_conditions',confirm:true,dryRun:true}],
 ['bitwig_import_launcher_file',{expectedScope:exampleScope,trackId:'DISCOVER_TRACK_ID',expectedTrackName:'Import',sceneIndex:0,source:{path:'C:\\OWN_TEST_FILES\\single-track.mid',sha256:'0'.repeat(64)},expectedClipName:'single-track',confirm:true,dryRun:true}],
 ...[
  {action:'read',cursor:'track',context:'REPLACE_WITH_FRESH_BOUND_CLIP_CONTEXT'},
  {action:'update',cursor:'selection',context:'REPLACE_WITH_FRESH_BOUND_CLIP_CONTEXT',expectedCurrent:{playStart:0,playStop:8,loopStart:0,loopLength:8,loopEnabled:true},changes:{loopLength:16},confirm:true,dryRun:true},
  {action:'update',cursor:'track',context:'REPLACE_WITH_FRESH_BOUND_CLIP_CONTEXT',expectedCurrent:{playStart:0,playStop:8,loopStart:0,loopLength:8,loopEnabled:true},changes:{loopLength:4,loopEnabled:true},confirm:true,dryRun:true}
 ].map(request=>['bitwig_clip_play_range',{expectedScope:exampleScope,request}]),
 ['bitwig_find_device_files',{query:'FM-4',match:'contains',offset:0,limit:16}],
 ...[
  {kind:'repeat',notes:[{step:0,pitch:60,velocity:90,duration:0.25},{step:2,pitch:64,velocity:90,duration:0.25}],repetitions:4,intervalSteps:8},
  {kind:'rhythm',periodSteps:16,repetitions:2,lanes:[{pitch:36,steps:[0,4,8,12]},{pitch:42,steps:[2,6,10,14],velocity:70}]},
  {kind:'chords',chords:[{step:0,pitches:[60,64,67],duration:4,velocity:90},{step:16,pitches:[57,60,64],duration:4,velocity:85}]}
 ].map(pattern=>['bitwig_build_production',{expectedScope:exampleScope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Pattern',clips:[{section:'intro',pattern}]}],confirm:true,dryRun:true}]),
 ['bitwig_batch_status',{executionId:'00000000-0000-4000-8000-000000000001',expectedScope:exampleScope}],
 ['bitwig_batch',{expectedScope:exampleScope,steps:[{id:'read',tool:'bitwig_api_read',arguments:{path:'transport.isPlaying'}}],confirm:true,dryRun:true}],
 ['bitwig_build_production',{expectedScope:exampleScope,expectedSceneCount:0,sections:[{key:'intro',name:'Intro',lengthBeats:8}],tracks:[{name:'Kick',clips:[{section:'intro',notes:[{step:0,pitch:36,velocity:100,duration:0.25}]}]}],confirm:true,dryRun:true}],
 ['bitwig_insert_device',{track:{id:'DISCOVER_TRACK_ID'},source:{kind:'bitwig',id:'00000000-0000-4000-8000-000000000001'},expectedDeviceName:'REPLACE_WITH_OBSERVED_DEVICE_NAME',confirm:true,dryRun:true}]
];
export function compileProduction(a){
 // Expand all declarative input before constructing any native batch. Do not
 // modify the caller's request or introduce a second note-writing path.
 let patternCount=0,expandedCount=0;
 a={...a,tracks:a.tracks.map(t=>({...t,clips:t.clips.map(c=>{
  if(c.source!==undefined){if(c.notes!==undefined||c.pattern!==undefined||c.lengthMode!=='source')throw new DomainError('INVALID_ARGUMENTS','Dateiclip verlangt source und lengthMode=source ohne notes/pattern.');return c;}
  if(c.pattern===undefined){expandedCount+=c.notes.length;if(expandedCount>8192)throw new DomainError('BATCH_TOO_COMPLEX','Produktionsauftrag ist auf8192 Noten begrenzt.');return c;}
  if(c.notes!==undefined)throw new DomainError('INVALID_ARGUMENTS','Clip verlangt entweder notes oder pattern.');
  patternCount++;const notes=expandProductionPattern(c.pattern);expandedCount+=notes.length;
  if(expandedCount>8192)throw new DomainError('BATCH_TOO_COMPLEX','Produktionsauftrag ist auf8192 Noten begrenzt.');
  return {section:c.section,notes};
 })}))};
 const keys=a.sections.map(s=>s.key);if(new Set(keys).size!==keys.length)throw new DomainError('INVALID_ARGUMENTS','Abschnittsschlüssel müssen eindeutig sein.');
 if(new Set(a.tracks.map(t=>t.name)).size!==a.tracks.length)throw new DomainError('INVALID_ARGUMENTS','Neue Tracknamen müssen eindeutig sein.');
 const groups=a.groups??[],grouped=new Set(),names=new Set(a.tracks.map(t=>t.name));
 for(const g of groups){
  if(names.has(g.name))throw new DomainError('INVALID_ARGUMENTS','Gruppen- und Tracknamen müssen eindeutig sein.');names.add(g.name);
  for(const name of g.tracks){const member=a.tracks.find(t=>t.name===name);if(!member||member.type==='effect'||grouped.has(name))throw new DomainError('INVALID_ARGUMENTS','Gruppe benötigt eindeutige neu deklarierte Nicht-FX-Tracks; keine verschachtelten oder mehrfachen Gruppenmitglieder.');grouped.add(name);}
 }
 let noteCount=0,fileClipCount=0;
 for(const t of a.tracks){
  if(new Set((t.sends??[]).map(s=>s.index)).size!==(t.sends??[]).length)throw new DomainError('INVALID_ARGUMENTS','Pro Track und Send-Index genau ein Zielwert.');
  if(new Set(t.clips.map(c=>c.section)).size!==t.clips.length)throw new DomainError('INVALID_ARGUMENTS','Pro Track/Abschnitt genau ein Clip.');
  for(const c of t.clips){
   const section=a.sections.find(s=>s.key===c.section);if(!section)throw new DomainError('INVALID_ARGUMENTS','Pattern nennt unbekannten Abschnitt.');
   if(c.source!==undefined){
    const extension=extname(c.source.path).toLowerCase(),audio=extension==='.wav',midi=['.mid','.midi'].includes(extension);
    if(!audio&&!midi||audio&&!['audio','hybrid'].includes(t.type)||midi&&!['instrument','hybrid'].includes(t.type))throw new DomainError('INVALID_ARGUMENTS','WAV-Dateiclips benötigen Audio/Hybrid, SMF0-Dateiclips Instrument/Hybrid; kein MIDI auf Audio/FX.');
    fileClipCount++;continue;
   }
   if(['audio','effect'].includes(t.type))throw new DomainError('INVALID_ARGUMENTS','MIDI-Patterns benötigen Instrument- oder Hybrid-Tracks.');
   validateProductionNoteLayout(c.notes);
   // The existing init cursor uses 0.25 beats and 128 steps. We do not
   // manufacture global offsets or silently navigate into unknown windows.
   if(c.notes.some(n=>n.step*0.25+n.duration>section.lengthBeats+1e-9))throw new DomainError('INVALID_ARGUMENTS','Note überschreitet die angeforderte Clip-Länge.');noteCount+=c.notes.length;
  }
 }
 if(noteCount>8192)throw new DomainError('BATCH_TOO_COMPLEX','Produktionsauftrag ist auf8192 Noten begrenzt.');
 const markerPlan=a.cueMarkers;
 if(markerPlan){
  if(markerPlan.expectedCurrent.length+markerPlan.entries.length>markerPlan.expectedCapacity)throw new DomainError('INVALID_ARGUMENTS','Neue Marker überschreiten die ausdrücklich erwartete vollständige Bankkapazität.');
  const existing=new Set(markerPlan.expectedCurrent.map(m=>JSON.stringify([m.name,m.positionBeats]))),positions=new Set(markerPlan.expectedCurrent.map(m=>m.positionBeats));
  if(existing.size!==markerPlan.expectedCurrent.length)throw new DomainError('INVALID_ARGUMENTS','Erwartete Markerzeilen sind nicht eindeutig.');
  for(const m of markerPlan.entries){if(positions.has(m.positionBeats))throw new DomainError('INVALID_ARGUMENTS','Neue Markerposition ist bereits belegt oder doppelt angefordert.');positions.add(m.positionBeats);}
 }
 const steps=[],add=(id,tool,args,expect=[])=>steps.push({id,tool,arguments:args,expect});
 const markerExpect=rows=>[{path:'/actual/project',value:a.expectedScope.project},{path:'/actual/projectRootId',value:a.expectedScope.projectRootId},{path:'/actual/complete',value:true},{path:'/actual/offset',value:0},{path:'/actual/capacity',value:markerPlan.expectedCapacity},{path:'/actual/totalCount',value:rows.length},{path:'/markerRowsVerified',value:true},{path:'/markerRows',value:sortMarkerRows(rows)}];
 if(markerPlan)add('markersBefore','bitwig_cue_markers',{request:{action:'window'}},markerExpect(markerPlan.expectedCurrent));
 if(a.tempoBpm!==undefined)add('tempo','bitwig_transport',{action:'tempo',value:`${a.tempoBpm} BPM`});
 if(a.timeSignature)add('meter','bitwig_transport',{action:'timeSignature',value:a.timeSignature.join('/')});
 a.sections.forEach((s,i)=>{
  const id=`section${i}`;add(id,'bitwig_create_scene',{expectedCount:a.expectedSceneCount+i,confirm:true});
  add(id+'name','bitwig_control_scene',{sceneIndex:ref(id,'/scene/sceneIndex'),expectedCount:a.expectedSceneCount+i+1,expectedName:ref(id,'/scene/name'),action:'rename',newName:s.name,confirm:true});
 });
 a.tracks.forEach((t,i)=>{
  const id=`track${i}`,target={id:ref(id,'/track/id')};add(id,'bitwig_create_track',{type:t.type,name:t.name,confirm:true});
  // Mute before inserting devices. Audible production is an explicit choice.
  add(id+'mute','bitwig_set_track_property',{track:target,property:'mute',value:true});
  for(const property of ['volume','pan','color'])if(t[property]!==undefined)add(id+property,'bitwig_set_track_property',{track:target,property,value:t[property],...(property==='color'?{tolerance:t.colorTolerance??1e-6}:{})});
  t.devices.forEach((d,j)=>{
   const deviceId=id+'device'+j;add(deviceId,'bitwig_insert_device',{track:target,source:d.source,expectedDeviceName:d.expectedName,confirm:true});
   d.parameters.forEach((p,k)=>add(deviceId+'param'+k,'bitwig_set_parameter',{track:target,device:{id:ref(deviceId,'/device/id')},parameter:{name:p.name},value:p.value}));
  });
  t.clips.forEach((c,j)=>{
   const ci=id+'clip'+j,sectionIndex=keys.indexOf(c.section),sceneIndex=ref('section'+sectionIndex,'/scene/sceneIndex');
   if(c.source!==undefined){
    add(ci+'import','bitwig_import_launcher_file',{expectedScope:a.expectedScope,trackId:ref(id,'/track/id'),expectedTrackName:t.name,sceneIndex,source:c.source,expectedClipName:c.expectedClipName,disarmTarget:true,confirm:true});return;
   }
   add(ci,'bitwig_create_note_clip',{track:target,sceneIndex,lengthBeats:a.sections[sectionIndex].lengthBeats,confirm:true});
   add(ci+'grid','bitwig_get_notes',{cursor:'selection',cells:[{step:0,pitch:0}]},[
    {path:'/data/context',value:ref(ci,'/clipContext')},{path:'/data/grid/stepBeatsRequested',value:0.25},
    {path:'/data/grid/canScrollStepsBackwards',value:false},{path:'/data/grid/canScrollKeysDown',value:false},
    {path:'/data/grid/navigationExecutionUnknown',value:false},{path:'/data/grid/windowSteps',value:128},{path:'/data/grid/windowKeys',value:128}
   ]);
   add(ci+'notes','bitwig_set_notes',{cursor:'selection',context:ref(ci+'grid','/data/context'),confirm:true,notes:c.notes});
  });
 });
 // Group only identities created by this plan. Resolve the fresh count after
 // each preceding group; no global index or caller-supplied synthetic ID.
 groups.forEach((g,i)=>{
  const id=`group${i}`,inventory=id+'inventory';add(inventory,'bitwig_list_tracks',{});
  add(id,'bitwig_group_tracks',{expectedScope:a.expectedScope,expectedTrackCount:ref(inventory,'/count'),expectedParentTrackId:null,name:g.name,mute:true,colorTolerance:g.colorTolerance??1e-6,
   tracks:g.tracks.map(name=>({id:ref('track'+a.tracks.findIndex(t=>t.name===name),'/track/id'),expectedName:name})),
   ...Object.fromEntries(['volume','pan','color'].filter(k=>g[k]!==undefined).map(k=>[k,g[k]])),confirm:true});
 });
 // Resolve channels after all returns/tracks exist; creation can change bank
 // indices. The native bank read checks each freshly resolved channel ID.
 a.tracks.forEach((t,i)=>{
  const id=`track${i}`,sends=t.sends??[];
  if(!sends.length)return;
  const bank=id+'sendbank';add(bank,'bitwig_get_send_bank',{request:{track:{id:ref(id,'/track/id')}}},[
   {path:'/data/channelId',value:ref(id,'/track/id')},{path:'/data/offset',value:0},
   ...sends.flatMap(s=>[{path:`/data/items/${s.index}/index`,value:s.index},{path:`/data/items/${s.index}/exists`,value:true},{path:`/data/items/${s.index}/name`,value:s.expectedName}])
  ]);
  sends.forEach((s,j)=>{
   const getter=id+'send'+j+'get';add(getter,'bitwig_get_ranged_value',{path:ref(bank,`/data/items/${s.index}/handle`)},[
    {path:'/projectRootId',value:a.expectedScope.projectRootId},{path:'/target',value:ref(bank,`/data/items/${s.index}/handle`)}
   ]);
   add(id+'send'+j,'bitwig_set_send_value',{request:{path:ref(bank,'/data/path'),expectedChannelId:ref(id,'/track/id'),
    expectedProjectRootId:a.expectedScope.projectRootId,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,
    sendIndex:s.index,expectedSendName:s.expectedName,context:ref(getter,'/context'),expectedCurrent:ref(getter,'/data/normalized'),value:s.value,confirm:true}});
   if(s.sendMode!==undefined||s.enabled!==undefined){
    const controls=id+'send'+j+'controls',controlTarget={path:ref(bank,'/data/path'),expectedChannelId:ref(id,'/track/id'),sendIndex:s.index,expectedSendName:s.expectedName};
    add(controls+'read','bitwig_configure_send',{expectedScope:a.expectedScope,request:{action:'read',...controlTarget}});
    add(controls,'bitwig_configure_send',{expectedScope:a.expectedScope,request:{action:'update',...controlTarget,expectedCurrent:ref(controls+'read','/values'),changes:{...(s.sendMode!==undefined?{sendMode:s.sendMode}:{}),...(s.enabled!==undefined?{enabled:s.enabled}:{})},confirm:true}});
   }
  });
 });
 // Creation and editor/device navigation can auto-arm a new channel. Finish
 // every such navigation before disarming only the IDs created by this plan.
 // A failed disarm stops the batch before any explicitly requested unmute.
 a.tracks.forEach((t,i)=>add(`track${i}disarm`,'bitwig_set_track_property',{track:{id:ref(`track${i}`,'/track/id')},property:'arm',value:false}));
 groups.forEach((g,i)=>add(`group${i}disarm`,'bitwig_set_track_property',{track:{id:ref(`group${i}`,'/group/id')},property:'arm',value:false}));
 if(markerPlan){
  const rows=[...markerPlan.expectedCurrent];
  markerPlan.entries.forEach((marker,i)=>{
   const id='marker'+i;
   add(id+'position','bitwig_transport',{action:'position',value:marker.positionBeats});
   add(id+'transport','bitwig_nudge_transport',{request:{action:'state'}},[{path:'/actual/transport.playPosition',value:marker.positionBeats},{path:'/actual/transport.getPosition',value:marker.positionBeats}]);
   add(id+'window','bitwig_cue_markers',{request:{action:'window'}},markerExpect(rows));
   rows.push(marker);
   add(id,'bitwig_create_cue_marker',{expectedScope:a.expectedScope,markerContext:ref(id+'window','/actual/context'),transportContext:ref(id+'transport','/actual/context'),expectedPositionBeats:marker.positionBeats,name:marker.name,confirm:true,acknowledgeNoAutomaticRollback:true,acknowledgeUnverifiedMarkerIdentity:true},[
    {path:'/markerRowsVerified',value:true},{path:'/markerRows',value:sortMarkerRows(rows)},{path:'/marker/name',value:marker.name},{path:'/marker/positionBeats',value:marker.positionBeats}
   ]);
  });
 }
 a.tracks.forEach((t,i)=>{if(!t.mute)add(`track${i}unmute`,'bitwig_set_track_property',{track:{id:ref(`track${i}`,'/track/id')},property:'mute',value:false});});
 groups.forEach((g,i)=>{if(!g.mute)add(`group${i}unmute`,'bitwig_set_track_property',{track:{id:ref(`group${i}`,'/group/id')},property:'mute',value:false});});
 if(steps.length>512)throw new DomainError('BATCH_TOO_COMPLEX','Produktionsauftrag überschreitet512 Teiloperationen.');
 return {steps,noteCount,patternCount,...(fileClipCount?{fileClipCount}:{}),...(markerPlan?{cueMarkerCount:markerPlan.entries.length,requestedFinalTransportPositionBeats:markerPlan.entries.at(-1).positionBeats}:{}),coverage:{tracks:a.tracks.length,groups:groups.length,sections:a.sections.length,clips:a.tracks.reduce((n,t)=>n+t.clips.length,0),devices:a.tracks.reduce((n,t)=>n+t.devices.length,0),sends:a.tracks.reduce((n,t)=>n+(t.sends??[]).length,0),...(markerPlan?{cueMarkers:markerPlan.entries.length}:{})}};
}
export async function buildProduction(service,args,definitions,options){
 let compiled;try{compiled=compileProduction(args);}catch(e){return {success:false,verified:false,executed:false,executionUnknown:false,error:{code:e.code||'INVALID_ARGUMENTS',message:e.code?e.message:'Produktionsplan ungültig.'}};}
 // Validate every distinct source before executeBatch can create a scene or
 // channel. The import handler checks it again immediately before insertFile;
 // the preflight does not promise that Bitwig consumed these exact bytes.
 const filePreflight=[],deviceFilePreflight=[];
 if(!args.dryRun){try{const seen=new Set();for(const track of args.tracks)for(const device of track.devices??[]){if(device.source.kind!=='file')continue;const key=device.source.path+'\0'+(device.source.expectedSha256??'');if(seen.has(key))continue;seen.add(key);deviceFilePreflight.push(await inspectDeviceSourceFile(device.source,options));}}catch(e){return{success:false,verified:false,executed:false,executionUnknown:false,error:{code:e.code||'DEVICE_FILE_UNREADABLE',message:e.code?e.message:'Gerätequelldateien konnten nicht geprüft werden.'},deviceFilePreflightPerformed:true,deviceFilePreflight,productionMutationsDispatched:false};}}
 if(compiled.fileClipCount&&!args.dryRun){
  try{const seen=new Set();for(const track of args.tracks)for(const c of track.clips){if(!c.source)continue;if(options?.signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Produktionsauftrag vor Dateiimport abgebrochen.');const key=c.source.path+'\0'+c.source.sha256;if(seen.has(key))continue;seen.add(key);filePreflight.push(await inspectLauncherFile(c.source));}if(options?.signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Produktionsauftrag nach Dateiprüfung abgebrochen.');}
  catch(e){return {success:false,verified:false,executed:false,executionUnknown:false,error:{code:e.code||'IMPORT_FILE_UNREADABLE',message:e.code?e.message:'Produktionsquellen konnten nicht geprüft werden.'},filePreflightPerformed:true,filePreflight,productionMutationsDispatched:false};}
 }
 const guards=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'].map(path=>({path,value:false}));
 const result=await executeBatch(service,{expectedScope:args.expectedScope,steps:compiled.steps,confirm:true,dryRun:args.dryRun},definitions,{...options,guards});
 return {...result,productionScope:'new_tracks_and_launcher_sections',coverage:compiled.coverage,noteCount:compiled.noteCount,patternCount:compiled.patternCount,...(compiled.cueMarkerCount?{cueMarkerCount:compiled.cueMarkerCount,cueMarkerMetadataVerified:result.verified===true,requestedFinalTransportPositionBeats:compiled.requestedFinalTransportPositionBeats,transportRestoredAutomatically:false,persistentMarkerIdentityVerified:false}:{}),...(deviceFilePreflight.length?{deviceFilePreflightPerformed:true,deviceFilePreflight,deviceSourceBytesConsumedByBitwigVerified:false}:{}),...(compiled.fileClipCount?{fileClipCount:compiled.fileClipCount,filePreflightPerformed:!args.dryRun,filePreflight,importedFileContentVerified:false,importedFileLengthsVerified:false}:{}),grid:{stepSizeBeatsRequested:0.25,stepSizeObserved:false,steps:128,pitchCoordinates:'current_cursor_window',absoluteCoordinatesVerified:false},routingDestinationIdentityVerified:false,arrangerTimelineVerified:false,automationPointsVerified:false,audioVerified:false,persistenceVerified:false};
}
