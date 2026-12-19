import assert from'node:assert/strict';import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';import{resolve}from'node:path';
const parent='drafts/opencode-observation-diagnostics-20261020',out='drafts/opencode-gap-dispatch-20261020';
const hash=b=>createHash('sha256').update(b).digest('hex');await mkdir(out);
const files=[];
for(const name of ['Graph.java','Extension.java']){
 const previous=await readFile(resolve(parent,name),'utf8');let next=previous;
 if(name==='Extension.java'){
  const old='if(pending==null) {JsonObject request=network.commands.poll();if(request!=null) execute(request);}';assert.equal(previous.split(old).length,2);
  next=previous.replace(old,'// Leave an undispatched request queued during known event loss. Existing\n            // maintenance below announces/reseeds the gap; pending checks still run\n            // before maintenance and retain their original fail-closed behavior.\n            if(pending==null&&!graph.eventObservationGap) {JsonObject request=network.commands.poll();if(request!=null) execute(request);}');
 }
 const path=resolve(out,name);await writeFile(path,next,{flag:'wx'});files.push({path,name,parentSha256:hash(previous),sha256:hash(next)});
}
await writeFile(resolve(out,'MANIFEST.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'QUEUED_DISPATCH_GAP_FIX_PREPARED_NOT_INSTALLED',
 parentManifest:resolve(parent,'MANIFEST.json'),files,queuedRequestRetry:false,existingGapGuardsChanged:false,capacityChanged:false,
 pendingVerificationOrderingChanged:false,gapResetBehaviorChanged:false,frozenCandidateChanged:false,installed:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'MINIMAL_QUEUED_DISPATCH_GAP_FIX_STAGED',files:files.length,installed:false}));
