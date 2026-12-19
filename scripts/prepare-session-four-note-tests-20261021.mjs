import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
for(const[source,target]of[
 ['context-four-note-service-fixture.mjs','session-four-note-service-fixture.mjs'],
 ['four-note-shared-reader-workflow.test.mjs','session-four-note-runtime-workflow.test.mjs'],
 ['context-four-note-g0.test.mjs','session-four-note-g0.test.mjs'],
 ['four-note-session-full-http.test.mjs','session-four-note-full-http.test.mjs'],
 ['context-four-note-stage-gateway.test.mjs','session-four-note-stage-gateway.test.mjs'],
 ['context-four-note-upstream.test.mjs','session-four-note-upstream.test.mjs']]){
 let text=await readFile(resolve(root,'checks',source),'utf8');
 text=text.replaceAll('launcher-four-note-context-runtime-20261021','launcher-four-note-session-runtime-20261021')
  .replaceAll('four-note-session-lifecycle-20261021/shared-read-channel.mjs','launcher-four-note-session-runtime-20261021/runtime/shared-read-channel.mjs')
  .replaceAll('four-note-session-lifecycle-20261021/public-read-session.mjs','launcher-four-note-session-runtime-20261021/runtime/public-read-session.mjs')
  .replaceAll("'./context-four-note-service-fixture.mjs'","'./session-four-note-service-fixture.mjs'");
 await writeFile(resolve(root,'checks',target),text,{flag:'wx'});
}
console.log(JSON.stringify({newTestFiles:6,nativeRequests:0}));
