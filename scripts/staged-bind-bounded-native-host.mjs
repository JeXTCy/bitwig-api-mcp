import assert from'node:assert/strict';import{readFile,writeFile,readdir}from'node:fs/promises';import{resolve}from'node:path';import{createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),own=resolve(root,'drafts/bounded-observation-queue-review-20261020/native-harness');
const hash=b=>createHash('sha256').update(b).digest('hex'),files=[];
for(const n of (await readdir(own)).filter(n=>n.endsWith('.mjs')).sort()){const path=resolve(own,n);files.push({path,sha256:hash(await readFile(path))});}
for(const n of ['scripts/native-receipt-sink.mjs','scripts/cc53b7-reopen-readonly-policy-20261019.mjs']){const path=resolve(root,n);files.push({path,sha256:hash(await readFile(path))});}
const planBytes=await readFile(resolve(own,'NATIVE_PLAN.json')),plan=JSON.parse(planBytes);assert.equal(plan.nativeActionsAllowed,true);
const binding={timestamp:new Date().toISOString(),planSha256:hash(planBytes),files};const bytes=JSON.stringify(binding,null,2)+'\n';await writeFile(resolve(own,'HOST_BINDING.json'),bytes,{flag:'wx'});console.log(JSON.stringify({status:'NEW_CANDIDATE_HOST_AND_G0_FILES_BOUND',hostBindingSha256:hash(bytes),planSha256:binding.planSha256,files:files.length}));
