import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const c=await json('docs/BB38_LOOP_MIXER_TRANSPORT_CURRENT_CHECKPOINT_20261016.json');
const path='docs/NATIVE_BB38_LOOP_MIXER_G2_PLAY_RANGE_GROUP_20261016.json',bytes=await readFile(path),r=JSON.parse(bytes);
const index=r.actions.length-1,a=r.actions[index],native=a.result.receipts[0].result;
assert.equal(r.unknown,true);assert.equal(r.extensionInstanceId,c.extensionInstanceId);
assert.equal(r.pendingIndependentWriteCheck,'bitwig_clip_play_range');assert.equal(index,527);
assert.equal(a.args.request.changes.playStop,5);assert.equal(native.actual,4);
assert.equal(native.executed,true);assert.equal(native.verified,false);assert.equal(native.getterPasses,0);
assert.equal(native.nativeCallEvidence.entered,1);assert.equal(native.nativeCallEvidence.returned,1);
assert.equal(a.result.executionUnknown,false);assert.equal(r.session.ownSessionTerminated,false);
assert.equal(a.result.error.code,'READBACK_MISMATCH');assert.equal(r.confirmedSemanticWriteRequests,5);
const files=[];
for(const f of [{path:c.savedFile.path,sha256:c.savedFile.sha256},{path:c.savedFile.postCopy,sha256:c.savedFile.sha256},{path:c.previousSavedFile.postCopy,sha256:c.previousSavedFile.sha256},c.originalSavedBackup]){
  const b=await readFile(f.path);assert.equal(sha(b),f.sha256);files.push({...f,bytes:b.length});
}
const protection=await json('docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json');
for(const f of protection.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const install=await json('docs/BB38_INSTALLED_HASH_READBACK_20261016.json');
for(const p of [install.target,install.source])assert.equal(sha(await readFile(p)),install.archiveSha256);
const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
assert.equal(h.state.extensionInstanceId,c.extensionInstanceId);assert.equal(h.nativeSafety.quarantined,true);assert.equal(h.pendingCommands,0);
const bridge=await readFile(c.bridgeLog.path);
const docs=[];for(const name of ['Clip.html','SettableDoubleValue.html','SettableBeatTimeValue.html','SettableRangedValue.html']){
  const p='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/'+name;
  docs.push({path:p,sha256:sha(await readFile(p))});
}
const stop={timestamp:new Date().toISOString(),status:'BB38_CLIP_PLAY_STOP_SETTER_KNOWN_RETURN_UNCONFIRMED_TARGET_SCOPE_HELD',buildId:c.buildId,extensionInstanceId:c.extensionInstanceId,expectedScope:c.expectedScope,sourceReceipt:{path,sha256:sha(bytes)},stoppedActionIndex:index,stoppedAction:a,currentScopeHeld:true,nativeSetterExecutionKnown:true,nativeExecutionUnknown:false,targetStateVerified:false,toolActionsThisGroup:r.actions.length,semanticWriteAttemptsThisGroup:r.writesStarted,confirmedSemanticWriteRequestsThisGroup:r.confirmedSemanticWriteRequests,dryRunsThisGroup:r.dryRuns,subsequentNativeActions:0,automaticRetry:false,automaticRollback:false,sessionDelete:false,agentSaveCloseAfterStop:false,projectModifiedAfterStop:'UNKNOWN_NOT_READ',humanResolutionAuthorization:null,files,protectedNew1:true,protectedFilesVerified:protection.protectedFiles.length,installedArchiveSha256:install.archiveSha256,passiveHealth:{connected:h.bitwigConnected,pendingCommands:h.pendingCommands,state:{buildId:h.state.buildId,extensionInstanceId:h.state.extensionInstanceId,projectName:h.state.projectName},nativeSafety:h.nativeSafety},bridgeLog:{path:c.bridgeLog.path,snapshotSha256:sha(bridge),bytes:bridge.length,lines:bridge.toString('utf8').trim().split('\n').length,stillOpenForAppend:true},officialLocalApiEvidence:docs,diagnosis:{actualCause:'UNKNOWN',publicApi:'Clip.getPlayStop returns a SettableBeatTimeValue documented as clip duration; SettableDoubleValue.set call entered and returned but requested5/current4 not confirmed.',takeoverCluster:'Distinct from ranged accent: this receipt names SettableDoubleValue.set. Do not infer RangedValue takeover cause or substitute setImmediately for this type.',loopEnabledAtPreflight:true,loopLengthAtPreflight:4,loopInteraction:'UNPROVEN; no further native probe in held scope.'},fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/BB38_PLAY_STOP_HOLD_20261016.json',JSON.stringify(stop,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:stop.status,actions:r.actions.length,writeAttempts:r.writesStarted,confirmedWrites:r.confirmedSemanticWriteRequests,dryRuns:r.dryRuns,filesUnchanged:true,subsequentNativeActions:0,quarantined:true}));
