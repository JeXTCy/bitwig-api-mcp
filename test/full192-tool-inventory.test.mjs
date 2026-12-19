import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createReadStream, existsSync, readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {toolTestMap} from './full192-tool-test-map.mjs';
import {toolEvidenceMap} from './full192-tool-evidence-map.mjs';
import {definitions} from '../src/server.mjs';

const source=readFileSync(new URL('../src/server.mjs',import.meta.url),'utf8');
const inventory=readFileSync(new URL('../docs/FULL192_TOOL_COVERAGE_20261102.md',import.meta.url),'utf8');
const start='<!-- full192-tool-matrix:start -->',end='<!-- full192-tool-matrix:end -->';
const section=inventory.split(start)[1]?.split(end)[0];
const sourceNames=[...source.matchAll(/^\s*define\('([^']+)'/gm)].map(match=>match[1]);
const toolTests=toolTestMap;
const registeredHandlerCall=/(?:\.handler\s*\(|\.callTool\s*\(|\bcallTool\s*\(|\bhandler\s*\(\s*['"`]bitwig_[a-z0-9_]+['"`]\s*\)|\bhandler\s*\(\s*\{\s*params\s*:)/;
const mappedTestFiles=[...new Set([...toolTests.values()].flatMap(value=>value.split(';').map(reference=>reference.trim()).filter(reference=>reference.startsWith('HANDLER:')||reference.startsWith('DISPATCH:')).map(reference=>reference.slice(reference.indexOf(':')+1))))];
const standaloneApi25TestSources=new Set(['checks/full192-inspect-receipt-production-20261102/InspectApplicationReceiptProductionTest.java']);
const nodeHandlerInvocations=new Map();
const sdkCallInvocations=new Map();
const sdkCallResults=new Map();
const originalCallTool=Client.prototype.callTool;
const pinnedAudioProbeSha256='51e0780cd881f83749b029ed716cbb841c2eac6289f418050f2f2961b158896b';
const pinnedAudioFfmpegSha256='05f4251bce9293c2ab492cb17ca7724a0ffd0d06c881ba2ee83b82a89c2fc740';
async function sha256File(path){const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);return hash.digest('hex');}
async function preparePinnedAudioTestTools(){
 const probe=process.env.FULL192_AUDIO_HTTP_FFPROBE,ffmpeg=process.env.FULL192_AUDIO_HTTP_FFMPEG;
 if(probe&&ffmpeg)return;
 if(probe||ffmpeg)throw new Error('Full192 audio parser test requires both FULL192_AUDIO_HTTP_FFPROBE and FULL192_AUDIO_HTTP_FFMPEG.');
 const localAppData=process.env.LOCALAPPDATA;
 if(!localAppData)throw new Error('Full192 tool inventory requires the pinned local FFmpeg 9.0 parser paths on Windows.');
 const bin=join(localAppData,'Microsoft','WinGet','Packages','Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe','ffmpeg-9.0-full_build','bin');
 const probePath=join(bin,'ffprobe.exe'),ffmpegPath=join(bin,'ffmpeg.exe');
 for(const [path,expected] of [[probePath,pinnedAudioProbeSha256],[ffmpegPath,pinnedAudioFfmpegSha256]]){
  if(!existsSync(path))throw new Error(`Pinned Full192 audio test tool is missing: ${path}`);
  if(await sha256File(path)!==expected)throw new Error(`Pinned Full192 audio test tool hash mismatch: ${path}`);
 }
 process.env.FULL192_AUDIO_HTTP_FFPROBE=probePath;
 process.env.FULL192_AUDIO_HTTP_FFMPEG=ffmpegPath;
 after(()=>{delete process.env.FULL192_AUDIO_HTTP_FFPROBE;delete process.env.FULL192_AUDIO_HTTP_FFMPEG;});
}
await preparePinnedAudioTestTools();
Client.prototype.callTool=function(input,...rest){
 const name=typeof input?.name==='string'?input.name:null;
 if(name){sdkCallInvocations.set(name,(sdkCallInvocations.get(name)||0)+1);if(!sdkCallResults.has(name))sdkCallResults.set(name,{protocolResponses:0,nonErrorResponses:0,successFlagReceipts:0,rejected:0});}
 return Promise.resolve(originalCallTool.call(this,input,...rest)).then(response=>{
  if(name&&response&&typeof response==='object'&&Array.isArray(response.content)&&(!Object.hasOwn(response,'isError')||typeof response.isError==='boolean')){
   const result=sdkCallResults.get(name);
   result.protocolResponses++;
   if(response.isError!==true){
    result.nonErrorResponses++;
     // This records a fixture receipt shape only, not the tool effect or Bitwig state.
    if(response.structuredContent?.success===true)result.successFlagReceipts++;
   }
  }
  return response;
 },error=>{
  if(name)sdkCallResults.get(name).rejected++;
  throw error;
 });
};
after(()=>{Client.prototype.callTool=originalCallTool;});
for(const definition of definitions){
 const registeredHandler=definition.handler;
 definition.handler=function(...args){
  nodeHandlerInvocations.set(definition.name,(nodeHandlerInvocations.get(definition.name)||0)+1);
  return registeredHandler.apply(this,args);
 };
}
await Promise.all(mappedTestFiles.map(testFile=>import(new URL('../'+testFile,import.meta.url))));
const rows=(section||'').split(/\r?\n/).filter(line=>line.startsWith('| ')&&!line.startsWith('| MCP-Tool')&&!line.startsWith('| --- ')).map(line=>{
 const cells=line.split('|').slice(1,-1).map(cell=>cell.trim());
 return {name:cells[0],assessment:cells[1],catalog:cells[2],offline:cells[3],native:cells[4]};
});
const allowed=new Set(['NATIVE_PASS','PASS_PARTIAL','FAILED','BLOCKED','API_LIMITATION','NOT_TESTED']);

test('Full192 offline evidence map matches all source tools without asserting functional or native success',()=>{
 assert.ok(section,'Current Full192 matrix markers are present.');
 assert.equal(sourceNames.length,192,'Source exposes 192 define() entries.');
 assert.equal(new Set(sourceNames).size,192,'Source tool names are unique.');
 assert.equal(rows.length,192,'Coverage matrix contains 192 tool rows.');
 assert.equal(new Set(rows.map(row=>row.name)).size,192,'Coverage matrix names are unique.');
 assert.deepEqual([...rows.map(row=>row.name)].sort(),[...sourceNames].sort(),'Coverage matrix exactly matches source tool names.');
 assert.deepEqual([...toolTests.keys()].sort(),[...sourceNames].sort(),'Offline test map covers exactly the source tool names.');
 assert.deepEqual([...toolEvidenceMap.keys()].sort(),[...sourceNames].sort(),'Offline evidence classification covers exactly the source tool names.');
 for(const row of rows){
  assert.ok(allowed.has(row.assessment),`${row.name} has a recognized assessment status.`);
  assert.ok(allowed.has(row.native),`${row.name} has a recognized native status.`);
  if(row.assessment==='NATIVE_PASS')assert.equal(row.native,'NATIVE_PASS',`${row.name} cannot be assessed as NATIVE_PASS without a NATIVE_PASS native status.`);
  assert.equal(row.catalog,'SCHEMA_PRESENT',`${row.name} appears in the offline catalog.`);
  const expected=toolTests.get(row.name)??'NOT_MAPPED';
  assert.notEqual(expected,'NOT_MAPPED',row.name+' has an explicit tool-specific offline test assignment.');
  assert.equal(row.offline,expected,row.name+' maps only to a reviewed tool-specific offline test.');
  const evidence=toolEvidenceMap.get(row.name);
  assert.ok(evidence,`${row.name} has an offline evidence classification.`);
  assert.ok(evidence.evidenceKinds.length>0,`${row.name} has at least one classified test layer.`);
  assert.equal(evidence.nativeBitwigVerified,false,`${row.name} offline evidence never claims native Bitwig verification.`);
  assert.deepEqual(evidence.references,expected.split(';').map(reference=>reference.trim()),`${row.name} classification retains its exact test references.`);
  for(const kind of evidence.evidenceKinds)assert.ok(['API25_PROXY','NODE_HANDLER','MCP_DISPATCH'].includes(kind),`${row.name} uses a recognized test-evidence layer.`);
  assert.ok(Array.isArray(evidence.syntheticOnlyFixtureReferences),`${row.name} reports explicit synthetic-only fixture references separately.`);
  for(const reference of evidence.syntheticOnlyFixtureReferences){
   assert.ok(evidence.references.includes(reference),`${row.name} synthetic-only evidence points to one of its mapped test files.`);
   const file=reference.slice(reference.indexOf(':')+1);
   assert.match(readFileSync(new URL('../'+file,import.meta.url),'utf8'),/\bsyntheticOnly\s*:\s*true\b/,`${row.name} synthetic-only evidence points to an explicit fixture flag.`);
  }
  if(row.offline!=='NOT_MAPPED'){
  for(const reference of row.offline.split(';').map(value=>value.trim())){
    const split=reference.indexOf(':');
    const kind=reference.slice(0,split),testFile=reference.slice(split+1);
    assert.ok(['HANDLER','DISPATCH','API25'].includes(kind),row.name+' has a recognized offline test type.');
    const testPath=new URL('../'+testFile,import.meta.url);
    assert.ok(existsSync(testPath),row.name+' points to an existing test file.');
    const testSource=readFileSync(testPath,'utf8');
    if(kind==='API25'){
     assert.ok((testFile.startsWith('extension/src/test/java/')||standaloneApi25TestSources.has(testFile))&&testFile.endsWith('.java'),row.name+' points to an API-25 Java test source.');
     assert.match(testSource,/class\s+(?:LauncherFileImport(?:Positive)?SafetyTest|MidiNoteLifecycleSafetyTest|GrooveProfileSafetyTest|TransportAutomationPositiveSafetyTest|TraversalTest|DeviceParentNavigationPositiveSafetyTest|SiblingCommitChainPositiveSafetyTest|InspectApplicationReceiptProductionTest|TimeSignatureStatePositiveSafetyTest|ApplicationPanelLayoutInvokePositiveSafetyTest|MidiBindingsPositiveSafetyTest|CueStructurePositiveSafetyTest|CueLaunchPositiveSafetyTest|TransportPreferencesPositiveSafetyTest|TransportPreferencesRecordingApi25ProxyTest|PerformanceMixStateApi25ProxyTest|TrackMonitoringApi25ProxyTest|WorkspaceUiPositiveSafetyTest|TransportControlTest|ProjectMixSafetyTest|ProjectMixPositiveApi25ProxyTest|SendValueStateSafetyTest|MasterRecordingSafetyTest|PunchRecordingRegionSafetyTest|ParameterAutomationSafetyTest|NoteInputConfigurationPositiveSafetyTest|SessionSnapshotApi25ProxyTest|WriteNotesApi25ProxyTest|NoteEditApi25ProxyTest|NoteDeleteApi25ProxyTest|DevicePresetsApi25ProxyTest|CursorDeviceControlsApi25ProxyTest|NoteInputTranslationApi25ProxyTest|ConfigureSendApi25ProxyTest|CreateTrackApi25ProxyTest|SendValueApi25ProxyTest|TrackPropertyApi25ProxyTest|SetDirectParameterApi25ProxyTest|CancelBrowserApi25ProxyTest|SetArrangerLoopApi25ProxyTest|ActionsApi25ProxyTest|ClipPlaybackSettingApi25ProxyTest|SendBankStateApi25ProxyTest|SelectNoteApi25ProxyTest|GetClipPlaybackSettingsApi25ProxyTest|ClipPlayheadApi25ProxyTest|LauncherActivityApi25ProxyTest|LauncherDefaultsApi25ProxyTest|CreateSceneApi25ProxyTest|CreateNoteClipApi25ProxyTest)\b/,row.name+' maps to a reviewed API-25 proxy test class.');
     continue;
    }
    assert.ok(testFile.startsWith('test/')&&testFile.endsWith('.test.mjs'),row.name+' points to a Node test module.');
    assert.ok(testSource.includes(row.name),row.name+' appears explicitly in its mapped test file.');
    assert.ok(testSource.includes('test(')||testSource.includes('test ('),row.name+' maps to a registered test case.');
    assert.match(testSource,registeredHandlerCall,row.name+' mapped test file invokes a registered handler or MCP tool.');
   }
   assert.ok((nodeHandlerInvocations.get(row.name)||0)>0,row.name+' registered Node handler is invoked by the mapped offline regression suite; this is offline evidence only.');
   assert.ok((sdkCallInvocations.get(row.name)||0)>0,row.name+' has a runtime MCP tools/call invocation in the mapped offline regression suite; this does not verify Bitwig state.');
   const results=sdkCallResults.get(row.name);
   assert.ok((results?.protocolResponses||0)>0,row.name+' yields a protocol-shaped MCP response in the mapped offline test.');
   assert.ok((results?.nonErrorResponses||0)>0,row.name+' yields a non-error response in the mapped offline test; this is not target-state evidence.');
   assert.ok((results?.successFlagReceipts||0)>0,row.name+' has a success=true receipt in the mapped offline fixture; this checks receipt shape only, not tool behavior or Bitwig success.');
  }
 }
 assert.equal(toolTests.size,192,'The reviewed explicit mapping currently covers all 192 tools.');
 const byName=new Map(rows.map(row=>[row.name,row]));
 assert.equal(byName.get('bitwig_list_tracks').assessment,'PASS_PARTIAL');
 assert.equal(byName.get('bitwig_list_tracks').native,'PASS_PARTIAL');
 assert.equal(byName.get('bitwig_create_track').assessment,'BLOCKED');
 assert.equal(byName.get('bitwig_create_track').native,'BLOCKED');
 assert.equal(byName.get('bitwig_set_absolute_midi_note').assessment,'API_LIMITATION');
 assert.equal(byName.get('bitwig_set_absolute_midi_note').native,'NOT_TESTED');
});
