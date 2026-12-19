// Minimal Node-only overlay of the hash-bound cc53b7 source. No frozen file edits.
import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const source=resolve(root,'release-candidates/note-preflight-evidence-20261010/src/server.mjs');
const original=await readFile(source,'utf8');let updated=original;
const replace=(a,b)=>{assert.equal(updated.split(a).length,2,'EXACT_SINGLE_PATCH_SITE_REQUIRED');updated=updated.replace(a,b);};
replace(`  async function focusTrack(t) {
    const item = await track(t);
    ok(await call({ op: 'targetTrack', trackId: item.id }));
    return item;
  }`,`  async function focusTrack(t, options) {
    const item = await track(t);
    return focusResolvedTrack({read,call,makeError:(code,message,details)=>new DomainError(code,message,details)},item,options);
  }`);
replace('const target=await nav.focusTrack(t),scope=await inventoryScope(nav,bridge);','const target=await nav.focusTrack(t,{allowSelection:false}),scope=await inventoryScope(nav,bridge);');
replace("export const ROOT = resolve(import.meta.dirname, '..');",'export const ROOT = '+JSON.stringify(resolve(source,'../..'))+';');
// Resolve original dependencies against the original server, including ESM
// package exports. The overlay does not copy or replace any dependency tree.
const base=pathToFileURL(source).href;
updated=updated.replace(/from (['"])([^'"\r\n]+)\1/g,(_all,q,spec)=>'from '+JSON.stringify(import.meta.resolve(spec,base)));
updated='// Node overlay: cc53b7 Java/build metadata unchanged; see FOCUS_SAFE_NODE_OVERLAY.\nimport {focusResolvedTrack} from '+JSON.stringify(pathToFileURL(resolve(root,'src/track-focus.mjs')).href)+';\n'+updated;
const path='scripts/staged-cc53b7-focus-safe-server.mjs';await writeFile(resolve(root,path),updated,{flag:'wx'});
const evidence={timestamp:new Date().toISOString(),status:'NODE_FOCUS_SAFE_OVERLAY_STAGED_NOT_NATIVE_VERIFIED',
 javaBuildUnchanged:true,extensionInstalled:false,originalServer:source,originalServerSha256:sha(original),
 overlay:path,overlaySha256:sha(updated),helper:'src/track-focus.mjs',helperSha256:sha(await readFile(resolve(root,'src/track-focus.mjs'))),
 changes:['Skip targetTrack when current verified cursor already matches','Device inventory rejects implicit different-track selection'],nativeCalls:0};
await writeFile(resolve(root,'docs/FOCUS_SAFE_NODE_OVERLAY_20261020.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(evidence));
