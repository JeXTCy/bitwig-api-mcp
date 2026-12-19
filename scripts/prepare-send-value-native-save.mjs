import {readFile,writeFile} from 'node:fs/promises';
let s=await readFile('scripts/preserve-send-value-new1.mjs','utf8');
s=s.replace("runtime=await json('docs/SEND_VALUE_PRODUCTION_RUNTIME_VERIFICATION_WIRE.json'),prior=await json('docs/RANGED_GETTER_NEW1_PRESERVATION.json')", "native=await json('docs/SEND_VALUE_NATIVE.json'),runtime={...native,tracks:native.finalIndependent.tracks,selection:native.finalIndependent.selection,root:{value:native.projectRootId},healthAfter:native.finalHealth,ownSessionTerminated:native.sessions.every(s=>s.ownSessionTerminated),unresolvedRequests:native.sessions.reduce((n,s)=>n+s.unresolvedRequests,0),narrowBaselineRestored:native.cleanup.narrowBaselineRestored},prior=await json('docs/SEND_VALUE_NEW1_PRESERVATION.json')")
.replace("file='docs/SEND_VALUE_NEW1_PRESERVATION.json'","file='docs/SEND_VALUE_NATIVE_PRESERVATION.json'")
.replace("folder='logs/preserved-projects/send-value-20261010-before-save'","folder='logs/preserved-projects/send-value-20261010-native-after-test'");
await writeFile('scripts/preserve-send-value-native-new1.mjs',s,{flag:'wx'});
