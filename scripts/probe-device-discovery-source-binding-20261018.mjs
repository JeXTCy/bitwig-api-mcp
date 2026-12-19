import {readFile,writeFile,mkdtemp,realpath,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve,join,relative,isAbsolute,sep} from 'node:path';import assert from 'node:assert/strict';
import {discoverDeviceFiles} from '../release-candidates/note-preflight-evidence-20261010/src/device-file-discovery.mjs';import {inspectDeviceSourceFile} from '../release-candidates/note-preflight-evidence-20261010/src/device-insertion.mjs';
const temp=await realpath(tmpdir()),dir=await mkdtemp(join(temp,'bitwig-source-handoff-probe-')),rows=[];
try{
 const metadataFile=join(dir,'catalog.json');await writeFile(metadataFile,JSON.stringify({directory:dir}));
 for(const extension of ['bwdevice','bwpreset']){
  const path=join(dir,'Own.'+extension);await writeFile(path,'owned synthetic first source');const r=await discoverDeviceFiles({query:'Own',match:'exact'}, {metadataFile}),item=r.files.find(f=>f.path===path);assert.ok(item);
  const before=await inspectDeviceSourceFile(item.source);assert.equal(before.sha256,item.sha256);
  await writeFile(path,'owned synthetic replaced source');let after,error;
  try{after=await inspectDeviceSourceFile(item.source);}catch(e){error={code:e.code};}
  rows.push({extension,discoverySha256:item.sha256,source:item.source,sourceHashBound:item.source.expectedSha256===item.sha256,beforeSha256:before.sha256,afterSha256:after?.sha256??null,changedBytesAcceptedByInsertionPreflight:!!after&&after.sha256!==item.sha256,error:error??null,nativeCalls:0});
 }
}finally{const part=relative(temp,resolve(dir));assert.ok(part!==''&&!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep));await rm(dir,{recursive:true});}
const info=JSON.parse(await readFile(new URL('../release-candidates/note-preflight-evidence-20261010/build-info.json',import.meta.url),'utf8'));
const report={timestamp:new Date().toISOString(),status:'DEVICE_DISCOVERY_TO_INSERTION_SOURCE_HASH_BINDING_BASELINE',candidateBuildId:info.buildId,rows,scope:'Actual local discovery and actual insertion file preflight on owned synthetic files only; no insertion invoked',productSourceChanged:false,nativeCalls:0,fixed:false,fullGoalComplete:false};
await writeFile(new URL('../docs/DEVICE_DISCOVERY_SOURCE_BINDING_BASELINE_20261018.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,cases:rows.length,changedSourceAcceptedCases:rows.filter(r=>r.changedBytesAcceptedByInsertionPreflight).length,nativeCalls:0}));
