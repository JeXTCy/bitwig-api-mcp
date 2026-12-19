import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const proof=JSON.parse(await readFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json'),'utf8')),source=await readFile(join(root,'SPEC.md'),'utf8');
const previous=source.replace(/\n<!-- debug-state-candidate-plan:start -->[\s\S]*?<!-- debug-state-candidate-plan:end -->\n/,'');
assert.equal(sha(Buffer.from(previous)),proof.sources.find(e=>e.path==='SPEC.md').sha256,'Rekonstruierte historische SPEC muss den damaligen unabhängig gelesenen Bytehash treffen');
const path=join(root,'docs/debug-state-preview-spec.md');await writeFile(path,previous,{flag:'wx'});assert.equal(sha(await readFile(path)),proof.sources.find(e=>e.path==='SPEC.md').sha256);console.log(JSON.stringify({status:'HISTORICAL_DEBUG_PREVIEW_SPEC_BYTES_PRESERVED',path}));
