import {readFile,writeFile} from 'node:fs/promises';
const source=await readFile('scripts/native-g5-send-guard-cursor-parameter-read-wave-20261015.mjs','utf8');
const oldLine=source.split('\n').find(l=>l.startsWith('const json='));
const header="const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex'),proof=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json'),p=await json('docs/B89_GROUP_SURVEY_SCOPE_PREPARATION_20261016.json'),baseline=await json('docs/NATIVE_B89_GROUP_SURVEY_BASELINE_20261016.json'),binding={buildId:p.buildId,extensionInstanceId:baseline.extensionInstanceId,actualFile:p.file,expectedProject:p.expectedProject},install={installedHashVerified:true,target:p.installedPath};assert.equal(baseline.unknown,false);assert.ok(baseline.finishedAt);assert.equal(baseline.freshNativePatternsVerified,true);";
let s=source.replace(oldLine,header).replaceAll('NATIVE_G5_SEND_GUARD_CURSOR_PARAMETER_READ_WAVE_20261015','NATIVE_B89_G4_SYNTH_EQ_READ_SURVEY_20261016');
const anchor=' r.secondaryArmAfterReads=await read(\'tracks.3.arm\');';
if(!s.includes(anchor))throw Error('Read-driver insertion anchor missing');
const extra=`
 // Existing EQ+ bank remote controls are independent of the blocked device-type enumeration.
 r.eqRemoteHandles=await sample('bitwig_api_list_handles',{prefix:'devices.1.remote'},'Existing EQ+ remote handles only; no factory, enum lookup or navigation');
 assert.equal(await read('cursorTrack.channelId'),r.sourceTrackId);
 assert.equal(await read('devices.1.exists'),true);assert.equal(await read('devices.1.name'),'EQ+');assert.equal(await read('devices.1.position'),1);
 r.eqRemotePageIndex=await read('devices.1.remote.selectedPageIndex');r.eqParameters=[];
 for(let i=0;i<8;i++){
  const parameter='devices.1.remote.'+i;
  if(!r.eqRemoteHandles.data.includes(parameter+'.name')||!r.eqRemoteHandles.data.includes(parameter+'.value')){r.cases.push({group:'G4',status:'BLOCKED_PREREQUISITE',reason:'EQ remote parameter '+i+' not init-bound'});continue;}
  const exists=await read(parameter+'.exists'),name=await read(parameter+'.name');
  if(!exists||!name){r.eqParameters.push({index:i,exists,name});continue;}
  const ranged=await sample('bitwig_get_ranged_value',{path:parameter+'.value'},'Existing EQ+ remote '+i+' actual public normalized/raw/display getters; no Hz/dB mapping or audio proof');
  const automation=await sample('bitwig_get_parameter_automation',{path:parameter},'Existing EQ+ remote '+i+' automation flags only; no points or lane edit');
  r.eqParameters.push({index:i,name,exists,ranged,automation});
 }
 assert.equal(await read('devices.1.name'),'EQ+');assert.equal(await read('devices.1.position'),1);assert.equal(await read('devices.1.remote.selectedPageIndex'),r.eqRemotePageIndex);
 r.status='G4_EXISTING_SYNTH_AND_EQ_REMOTE_GETTERS_READ_SURVEY_CAPTURED';
`;
s=s.replace(anchor,extra+anchor).replace("r.status='NEW_SEND_GUARD_BUILD_CURSOR_PARAMETER_READ_WAVE_KNOWN_RESULTS_CAPTURED'","r.status='G4_EXISTING_SYNTH_AND_EQ_REMOTE_GETTERS_READ_SURVEY_CAPTURED'");
await writeFile('scripts/native-b89-g4-synth-eq-read-survey-20261016.mjs',s,{flag:'wx'});
console.log('NEW_G4_READ_DRIVER_PREPARED_NO_NATIVE_CALLS');
