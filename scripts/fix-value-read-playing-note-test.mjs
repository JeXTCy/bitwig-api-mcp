import {readFile,writeFile} from 'node:fs/promises';
const path=new URL('../release-candidates/value-read-evidence-20261009/test/playing-notes-http.test.mjs',import.meta.url),text=await readFile(path,'utf8');
const before="if(native.error){assert.deepEqual(r.error.result,native);assert.equal(r.error.code,native.error.code);assert.equal(r.error.message,native.error.message);assert.match(r.error.solution,/nicht automatisch wiederholen/);assert.equal(r.executed,null);}";
const after="if(native.error){for(const [key,value] of Object.entries(native.error))assert.deepEqual(r.error[key],value);assert.equal(Object.hasOwn(r.error,'result'),false);assert.equal(r.executed,native.executed);assert.equal(r.executionUnknown,native.executionUnknown);assert.equal(r.noAutomaticRetry,native.noAutomaticRetry);}";
if(text.split(before).length!==2)throw Error('Expected one unchanged playing-note error assertion');
await writeFile(path,text.replace(before,after));console.log('Native fields compared directly, existing success/state/payload assertions retained.');
