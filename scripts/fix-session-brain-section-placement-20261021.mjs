// Preserve the existing YAML frontmatter and place the new note after it.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {digest,regularBytes,readRuntimeBinding,verifyRuntimeFiles,root} from '../drafts/launcher-four-note-session-runtime-20261021/execution/files.mjs';
const file='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - OpenCode Fortsetzung 2026-10-20.md';
const text=await readFile(file,'utf8'),start=text.indexOf('\n\n## Neu: Sessions-Lauf 170d3cb5 gehalten, Offline-GET-Korrektur'),marker='Kein weiterer RPC/Hoststopp/Install/Save/Close/Neustart/Cleanup. Vollbericht und eigenständige Offlineübergabe oben verlinkt. Alle folgenden Abschnitte sind historisch.\n',end=text.indexOf(marker,start)+marker.length;
assert.equal(text.slice(0,start),'---');assert.ok(end>start);
const section=text.slice(start,end),original=text.slice(0,start)+text.slice(end),fences=[...original.matchAll(/^---\r?$/gm)];assert.ok(fences.length>=2);assert.equal(fences[0].index,0);
const at=fences[1].index+fences[1][0].length,corrected=original.slice(0,at)+section+original.slice(at);
assert.equal(corrected.slice(0,at),original.slice(0,at));assert.ok(corrected.indexOf('## Neu: Sessions-Lauf')>at);
await writeFile(file,corrected);
const proofFile=resolve(root,'drafts/shared-reader-post-only-20261021/FINAL_DOCUMENTATION_READBACK.json'),proof=JSON.parse(await readFile(proofFile,'utf8'));
for(const f of proof.documents)f.sha256=digest(await regularBytes(f.path));
const c=await readRuntimeBinding(proof.runtimeBindingSha256);await verifyRuntimeFiles(c,{installed:true});
Object.assign(proof,{timestamp:new Date().toISOString(),secondBrainYamlFrontmatterPreserved:true,placementCorrection:'New note moved after intact original frontmatter; prior readback retained'});
await writeFile(resolve(root,'drafts/shared-reader-post-only-20261021/FINAL_DOCUMENTATION_READBACK.v2.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({frontmatterPreserved:true,documentsReadBack:proof.documents.length,boundAndProtectedFilesUnchanged:true}));
