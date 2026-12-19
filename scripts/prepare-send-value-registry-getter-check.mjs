import {readFile,writeFile} from 'node:fs/promises';
let s=await readFile('scripts/verify-ranged-getter-native.mjs','utf8');
s=s.replace("old=await json('docs/RANGED_GETTER_PREDECESSOR_NATIVE_RECHECK.json'),preserve=await json('docs/RANGED_GETTER_NEW1_PRESERVATION.json')", "registry=await json('docs/SEND_VALUE_NATIVE_REGISTRY_AUDIT.json'),final=await json('docs/SEND_VALUE_INSTALLED_FINAL_READBACK.json'),old={buildId:registry.buildId,extensionInstanceId:registry.extensionInstanceId,rootAfter:final.rootAfter,reads:registry.passes[0].failed.filter(e=>e.errorCode==='OBSERVATION_NOT_READY').map(e=>({path:e.target})),tracks:final.tracks,selection:final.selection,positions:Object.fromEntries(Object.entries(final.transport).filter(([k])=>['transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'].includes(k)))},preserve=await json('docs/SEND_VALUE_NATIVE_PRESERVATION.json')")
.replace('524e2b6d94014657d48ed5f583492fdc7560ea5fe223053593a0edf784a0cde9','f40927a561689c66d7684f66e8eac0007e72c258a2632e1ebf783d715b6dc369')
.replace('assert.equal(preserve.bitwigClosed,true);','assert.equal(preserve.bitwigClosed,false);')
.replaceAll('size,22','size,14').replaceAll('tools.length,73','tools.length,74')
.replace("file='docs/RANGED_GETTER_NATIVE_READBACK.json'","file='docs/SEND_VALUE_REGISTRY_GETTER_READBACK.json'")
.replace("previousAttempt:'docs/RANGED_GETTER_NATIVE_EVIDENCE.json'","registryEvidence:'docs/SEND_VALUE_NATIVE_REGISTRY_AUDIT.json'")
.replace('assert.notEqual(report.extensionInstanceId,old.extensionInstanceId);','assert.equal(report.extensionInstanceId,old.extensionInstanceId);')
.replaceAll('paths:22','paths:14').replaceAll('verifiedRangedReads,44','verifiedRangedReads,28')
.replace('RANGED_GETTER_NATIVE_22_PATHS_TWO_INDEPENDENT_SDK_PASSES_AND_BASELINE_PASS','F409_REGISTRY_14_UNREADY_PATHS_ACTUAL_GETTERS_TWO_INDEPENDENT_SDK_PASSES_AND_BASELINE_PASS');
await writeFile('scripts/verify-send-value-registry-getters.mjs',s,{flag:'wx'});
