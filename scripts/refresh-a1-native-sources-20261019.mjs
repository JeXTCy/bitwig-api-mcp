// Refresh source hashes only while actual authority stays pending and held.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),file=resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'),p=JSON.parse(await readFile(file,'utf8'));
assert.equal(p.executable,false);assert.equal(p.nativeActionsAllowed,false);assert.equal(p.holdResolution.authorized,false);assert.equal(p.holdResolution.completed,false);
const extra=['scripts/a1-native-session-20261019.mjs','scripts/run-a1-marker-20261019.mjs','scripts/run-a1-save-20261019.mjs','scripts/a1-native-tool-receipt-20261019.mjs'];
const paths=[...new Set([...p.sources.map(f=>f.path),...extra])];p.sources=await Promise.all(paths.map(async path=>({path,sha256:createHash('sha256').update(await readFile(resolve(root,path))).digest('hex')})));
await writeFile(file,JSON.stringify(p,null,2)+'\n');console.log(JSON.stringify({status:'A1_SOURCE_HASHES_REFRESHED_AUTHORITY_STILL_PENDING',sources:p.sources.length,nativeActions:0}));
