import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const dir='checks/bb38-accent-takeover-proposal-20261016';
const base='release-candidates/note-preflight-evidence-20261010/extension/src';
const sha=b=>createHash('sha256').update(b).digest('hex'),files=[];
for(const name of ['PerformanceMixState','TransportPreferences']){
  const path=base+'/main/java/de/jextcy/bitwigmcp/'+name+'.java',original=await readFile(path,'utf8');
  const from='"SettableRangedValue.set(double)",()->v.set((double)desired.get(f))';
  assert.equal(original.split(from).length,2);
  const proposed=original.replace(from,'"SettableRangedValue.setImmediately(double)",()->v.setImmediately((double)desired.get(f))');
  await writeFile(dir+'/'+name+'.java',proposed,{flag:'wx'});
  files.push({original:path,originalSha256:sha(original),proposal:dir+'/'+name+'.java',proposalSha256:sha(proposed)});
}
for(const name of ['PerformanceMixStateTest','TransportPreferencesTest']){
  const path=base+'/test/java/de/jextcy/bitwigmcp/'+name+'.java',original=await readFile(path,'utf8');
  let proposed=original.replace('boolean unknown,silent;','boolean unknown,silent,takeover;int normalCalls,immediateCalls;');
  assert.notEqual(proposed,original);
  const from='if(!silent)change(a[0]);onSet.run();';
  assert.equal(proposed.split(from).length,2);
  proposed=proposed.replace('case "set"->','case "set","setImmediately"->').replace(from,'if(type==SettableRangedValue.class){if(m.getName().equals("set"))normalCalls++;else immediateCalls++;}if(!silent&&!(takeover&&type==SettableRangedValue.class&&m.getName().equals("set")))change(a[0]);onSet.run();');
  await writeFile(dir+'/'+name+'.java',proposed,{flag:'wx'});
  files.push({original:path,originalSha256:sha(original),proposal:dir+'/'+name+'.java',proposalSha256:sha(proposed)});
}
await writeFile(dir+'/cluster-manifest.json',JSON.stringify({timestamp:new Date().toISOString(),status:'RANGED_TAKEOVER_COMMON_CAUSE_OFFLINE_CLUSTER_PREPARED',files,scope:['clip accent','transport crossfade','metronome volume'],actualTakeoverMode:'UNKNOWN',nativeCauseConfirmed:false,productCodeChanged:false,installed:false,fullBuildPerformed:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'RANGED_TAKEOVER_COMMON_CAUSE_OFFLINE_CLUSTER_PREPARED',files:files.length,productCodeChanged:false}));
