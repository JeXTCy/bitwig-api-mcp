import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const backendPaths=[
  'src/opencode-full191-backend.mjs',
  'src/opencode-slim-bitwig-binding.mjs',
  'src/opencode-slim-live-binding.mjs'
];
const extensionSourcePath='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java';
const trackBankSourcePath='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/TrackBankWindow.java';
const builderPath='scripts/build-full191-isolated-bitwig-test-extension.mjs';

function backendOperations(){
  const operations=new Set();
  for(const path of backendPaths){
    const source=readFileSync(path,'utf8');
    for(const match of source.matchAll(/\bop\s*:\s*(['"])([A-Za-z0-9_]+)\1/g))operations.add(match[2]);
  }
  return operations;
}

function extensionOperations(source){
  const operations=new Set();
  for(const match of source.matchAll(/\bcase\s+([^\n]+?)\s*->/g)){
    for(const value of match[1].matchAll(/"([^"]+)"/g))operations.add(value[1]);
  }
  return operations;
}

test('Full191 Backend operation literals have native Extension dispatch',()=>{
  const backend=backendOperations();
  const extension=extensionOperations(readFileSync(extensionSourcePath,'utf8'));
  assert.ok(backend.size>=60,'Full191 backend operation inventory unexpectedly shrank');
  assert.deepEqual([...backend].filter(operation=>!extension.has(operation)).sort(),[]);
  assert.ok(extension.has('trackBankWindow'));
  assert.ok(readFileSync(trackBankSourcePath,'utf8').includes('static final class Operation'));
});

test('isolated Full191 builder compiles and packages the matching native source tree',()=>{
  const builder=readFileSync(builderPath,'utf8');
  assert.ok(builder.includes("release-candidates/note-preflight-evidence-20261010/extension/src/main/java"));
  assert.ok(builder.includes('FULL191_BACKEND_CALLS_UNSUPPORTED_BY_EXTENSION_DISPATCH'));
  assert.ok(builder.includes('TRACK_BANK_WINDOW_SOURCE_MISSING'));
  assert.ok(builder.includes('de/jextcy/bitwigmcp/TrackBankWindow.class'));
  assert.ok(builder.includes('PACKAGED_FULL191_TRACK_BANK_DISPATCH_MISSING'));
});
