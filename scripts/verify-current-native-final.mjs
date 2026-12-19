import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),live=await json(join(root,'docs/CURRENT_RELEASE_LIVE_ACCEPTANCE.json')),doc=await json(join(root,'docs/CURRENT_NATIVE_ACCEPTANCE_DOCUMENTATION.json')),audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json'));
for(const p of [live,doc])assert.equal(p.buildId,release.buildId);
assert.equal(doc.status,'CURRENT_NATIVE_HANDOVER_AND_BOTH_VAULT_TARGETS_VERIFIED');assert.equal(doc.vaultWritten,true);
for(const e of doc.backupEntries)assert.equal(sha(await readFile(e.backup)),e.sha256);
for(const e of [...doc.currentArtifacts,...doc.nativeArtifacts,...live.evidence])assert.equal(sha(await readFile(e.path)),e.sha256,e.path);
for(const v of [doc.currentVault,doc.newVault])assert.equal(sha(await readFile(v.target)),v.wantedSha256);
assert.equal(sha(await readFile(doc.currentVault.backup)),doc.currentVault.beforeSha256);
for(const e of doc.nativeArtifacts){const text=await readFile(e.path,'utf8');for(const name of ['Project','Date','Goal','Starting State','Work Performed','Changed Files','Tools Used','Commands','Tests Performed','Verified Working','Not Verified','Problems','Failed Attempts','Technical Discoveries','Limitations','TODO','Recommended Next Steps'])assert.ok(text.includes('# '+name+'\n'));}
assert.equal(sha(await readFile(release.archive)),release.archiveSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const smoke=await json(live.smokeReportPath);assert.equal(smoke.status,'WRITE_READBACK_RESTORE_PASS');assert.equal(smoke.stages.length,11);assert.ok(smoke.stages.every(s=>s.status==='PASS'));assert.equal(smoke.writeRequests,1);assert.equal(smoke.restoreRequests,1);assert.equal(smoke.restoration,'ORIGINAL_VALUE_INDEPENDENTLY_VERIFIED');assert.equal(smoke.quietHealthReadback.mutations,0);
const tests=await readFile(join(root,'logs/quiet-health-tests.log'),'utf8');assert.ok(tests.includes('tests 12')&&tests.includes('pass 12')&&tests.includes('fail 0'));
assert.equal(live.checks.finalPositionRestored,false);assert.equal(live.checks.absoluteNoteTimesVerified,false);assert.equal(live.checks.ownTracksRemoved,true);assert.equal(live.checks.originalMixerAndArmRestored,true);assert.equal(live.fullGoalComplete,false);
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.sections.find(s=>s.number===41).completion,'PROVEN_WITHIN_CURRENT_NATIVE_SMOKE_SCOPE');assert.equal(audit.sections.find(s=>s.number===48).completion,'NOT_PROVEN');
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));for(const e of evidence.values()){assert.equal(e.exists,true);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash,e.path);}
const client=new Client({name:'current-native-proof-readback',version:'1'}),headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const get=async p=>{const r=await fetch(new URL(p,release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const h=await get('/health');assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,live.extensionInstanceId);
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});assert.equal(r.structuredContent?.success,true);assert.equal(r.isError,false);return r.structuredContent;};
let position,playing,tracks;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}));
 assert.equal((await call('bitwig_api_read',{path:'application.projectName'})).value,live.project);
 assert.equal((await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'})).value,live.projectRoot);
 position=await call('bitwig_api_read',{path:'transport.playPosition'});playing=await call('bitwig_api_read',{path:'transport.isPlaying'});assert.equal(playing.value,false);
 tracks=await call('bitwig_list_tracks');
 const journal=await json(join(root,'logs/acceptance-current-a2d0.json'));assert.ok(journal.owned.every(o=>!tracks.tracks.some(t=>t.id===o.id)));
 const props=['id','name','type','volume','pan','mute','solo','arm'],simple=t=>Object.fromEntries(props.map(p=>[p,t[p]]));assert.deepEqual(tracks.tracks.map(simple),journal.baseline.tracks.map(simple));assert.deepEqual(simple(tracks.master),simple(journal.baseline.master));
}finally{await client.close();}
const report={timestamp:new Date().toISOString(),status:'CURRENT_NATIVE_PARTIAL_ACCEPTANCE_FINAL_READBACK_PASS',buildId:release.buildId,extensionInstanceId:live.extensionInstanceId,loadedBuildVerified:true,archiveAndSourceHashVerified:true,actualNativeParameterReadbacksVerified:true,localNoteRasterVerified:true,measuredGridSpacingVerifiedWithinResolution:true,exactAbsoluteNoteTimesVerified:false,smokeStages:11,helperTests:12,ownTracksAbsent:true,originalMixerArmMasterRestored:true,currentTransportStopped:true,currentTransportPosition:position.value,baselinePosition:0,positionRestored:position.value===0,bothVaultTargetsHashVerified:true,backupsVerified:true,auditEvidenceFiles:evidence.size,fullGoalSections:51,fullGoalItems:729,fullGoalComplete:false,verificationWrites:0,scope:'Actual current native root/build/project/track/transport readback plus original actual acceptance/smoke/document evidence. Position baseline and full goal are explicitly not confirmed.'};
await writeFile(join(root,'docs/CURRENT_NATIVE_ACCEPTANCE_FINAL_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
