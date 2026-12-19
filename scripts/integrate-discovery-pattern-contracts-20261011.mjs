import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'../release-candidates/note-preflight-evidence-20261010');
async function replace(file,before,after){const path=resolve(root,file),old=await readFile(path,'utf8');if(!old.includes(before))throw Error('Expected source missing: '+file);await writeFile(path,old.replace(before,after));}
await replace('src/server.mjs','bis8192 MIDI-Noten, Geräte','bis8192 MIDI-Noten als explizite notes oder begrenzte repeat-/rhythm-/chords-Patterns; alle Patterns vor jedem DAW-Zugriff in vorhandene Noten-Batches expandieren. Geräte');
await replace('test/debug-state-http.test.mjs','assert.equal(current.tools.length,80)','assert.equal(current.tools.length,81)');
await replace('test/debug-state-http.test.mjs',"'bitwig_insert_device','bitwig_batch_status'].includes(t.name)","'bitwig_insert_device','bitwig_batch_status','bitwig_find_device_files'].includes(t.name)");
await replace('test/debug-state-http.test.mjs',"assert.equal(current.tools.filter(t=>t.name==='bitwig_get_ranged_value').length,1);","assert.equal(current.tools.filter(t=>t.name==='bitwig_get_ranged_value').length,1);const discovery=current.tools.find(t=>t.name==='bitwig_find_device_files');assert.ok(discovery);assert.equal(discovery.annotations.readOnlyHint,true);assert.equal(discovery.inputSchema.additionalProperties,false);assert.deepEqual(Object.keys(discovery.inputSchema.properties).sort(),['limit','match','offset','query']);");
await replace('test/error-contract-http.test.mjs','all105 current documented calls','all109 current documented calls');
await replace('test/error-contract-http.test.mjs','assert.equal(examples.length,105)','assert.equal(examples.length,109)');
console.log('Updated only new production text, new discovery contract and documented-example count.');
