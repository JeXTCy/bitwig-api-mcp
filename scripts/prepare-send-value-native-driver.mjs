import {readFile,writeFile} from 'node:fs/promises';
let s=await readFile('scripts/verify-ranged-getter-dynamic.mjs','utf8');
s=s.replace("preserve=await json('docs/RANGED_GETTER_NEW1_PRESERVATION.json')","preserve=await json('docs/SEND_VALUE_NEW1_PRESERVATION.json')")
.replace("file='docs/RANGED_GETTER_DYNAMIC_NATIVE.json'","file='docs/SEND_VALUE_NATIVE.json'")
.replace('assert.equal(release.buildId,native.buildId);',"assert.equal(release.buildId,'f40927a561689c66d7684f66e8eac0007e72c258a2632e1ebf783d715b6dc369');")
.replace('extensionInstanceId:native.extensionInstanceId',"extensionInstanceId:(await (await fetch('http://127.0.0.1:8875/health',{headers})).json()).state.extensionInstanceId")
.replace('assert.equal(tools.length,73)','assert.equal(tools.length,74)')
.replace("'bitwig_api_invoke','bitwig_create_track'","'bitwig_set_send_value','bitwig_api_invoke','bitwig_create_track'");
const start=s.indexOf(' const args={path:before.item.handle,method:');const end=s.indexOf(" const after=await frame(label+'-primary');",start);
if(start<0||end<0)throw Error('Missing exact template boundaries');
s=s.slice(0,start)+` const args={request:{path:owner,expectedChannelId:before.trackId,expectedProjectRootId:report.projectRootId,expectedExtensionInstanceId:report.extensionInstanceId,sendIndex:before.item.index,expectedSendName:before.item.name,context:before.getter.context,expectedCurrent:before.getter.data.normalized,value,confirm:true}};
 const receipt=await call('bitwig_set_send_value',args,true);ok(receipt);assert.equal(receipt.executed,true);assert.equal(receipt.state,'SEND_VALUE_VERIFIED');assert.equal(receipt.setterEnteredApiCalls,1);assert.equal(receipt.setterReturnedApiCalls,1);
`+s.slice(end);
s=s.replace("assert.ok(Math.abs(after.getter.data.normalized-value)<=1e-6);assert.notEqual", "assert.ok(Math.abs(after.getter.data.normalized-value)<=1e-6);assert.notEqual");
await writeFile('scripts/verify-send-value-native.mjs',s,{flag:'wx'});
