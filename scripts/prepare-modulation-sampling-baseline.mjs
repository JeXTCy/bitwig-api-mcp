import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex'),read=async p=>JSON.parse(await readFile(p,'utf8'));
const prior=await read(join(root,'docs/PRESET_FILES_DEVELOPMENT_SNAPSHOT_20261013.json'));
assert.equal(prior.status,'PRESET_FILES_SOURCE_ARCHIVE_SDK_OFFLINE_READBACK_PASS');
const baseline=join(root,'builds/modulation-sampling-baseline-'+prior.buildId.slice(0,12)+'-20261013');
await mkdir(baseline,{recursive:true});
const files=[];
for(const name of ['dist/Bitwig-API-MCP.bwextension','build-info.json','package.json','package-lock.json']){
 const from=join(dev,name),to=join(baseline,name),before=await readFile(from);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(from,to);assert.equal(sha(await readFile(to)),sha(before));files.push({name,path:to,sha256:sha(before),bytes:before.length});
}
assert.equal(files[0].sha256,prior.archiveSha256);
const report={status:'MODULATION_SAMPLING_BASELINE_COPY_HASH_VERIFIED',timestamp:new Date().toISOString(),buildId:prior.buildId,tools:prior.tools,nodeTests:prior.nodeTests,javaTestClasses:prior.javaTestClasses,baseline,archive:files[0].path,archiveSha256:files[0].sha256,files,installed:false,nativeBitwigVerified:false};
await writeFile(join(root,'docs/MODULATION_SAMPLING_BASELINE_20261013.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
