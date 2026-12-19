// Diagnostic-only derivative. Frozen candidate and installed extension stay intact.
import assert from 'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';import{resolve}from'node:path';
const source='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp';
const destination='drafts/opencode-observation-diagnostics-20261020';await mkdir(destination);
const hash=s=>createHash('sha256').update(s).digest('hex');const files=[];
for(const name of ['Graph.java','Extension.java']){
 const original=await readFile(resolve(source,name),'utf8');let staged=original;
 if(name==='Graph.java'){
  const anchor='    boolean eventObservationGap;';assert.equal(original.split(anchor).length,2);
  staged=staged.replace(anchor,anchor+`\n    // Diagnostic counters only: existing 2048-path bound and gap guard retained.\n    long droppedChangeNotifications;int changedPendingHighWater;\n    Map<String,Object> observationQueueStatus(){\n        return Map.of("pending",changed.size(),"capacity",2048,\n            "pendingHighWater",Math.max(changedPendingHighWater,changed.size()),\n            "droppedChangeNotifications",droppedChangeNotifications,\n            "eventObservationGap",eventObservationGap,\n            "coverage","Graph.bump outbound path queue only; no full callback or delivery coverage");\n    }`);
  const old='if(changed.contains(path)||changed.size()<2048)changed.add(path);else eventObservationGap=true;';
  assert.equal(staged.split(old).length,2);
  staged=staged.replace(old,'if(changed.contains(path)||changed.size()<2048)changed.add(path);else {eventObservationGap=true;if(droppedChangeNotifications<Long.MAX_VALUE)droppedChangeNotifications++;}changedPendingHighWater=Math.max(changedPendingHighWater,changed.size());');
 }else{
  const anchor='state.put("clipPlaybackGuardVersion",ClipPlayRangeBindings.VERSION);';assert.equal(staged.split(anchor).length,2);
  staged=staged.replace(anchor,'state.put("observationQueue",graph.observationQueueStatus());\n                '+anchor);
 }
 const path=resolve(destination,name);await writeFile(path,staged,{flag:'wx'});files.push({name,path,originalSha256:hash(original),stagedSha256:hash(staged)});
}
await writeFile(resolve(destination,'MANIFEST.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'DIAGNOSTIC_SOURCES_PREPARED_NOT_INSTALLED',
 nativeCalls:0,installedExtensionChanged:false,frozenCandidateChanged:false,guardCapacity:2048,gapResetBehaviorChanged:false,files},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'DIAGNOSTIC_ONLY_DERIVATIVE_STAGED',files:files.length,installed:false}));
