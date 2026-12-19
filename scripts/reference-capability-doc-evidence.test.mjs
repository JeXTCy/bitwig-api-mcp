import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getToolDefinitions} from '../research/beat-twin/index.ts';

test('actual reference registry has190 direct tools and43 default reads',()=>{
  const all=getToolDefinitions({env:{BITWIG_MCP_ENABLE_WRITES:'1'}}),reads=getToolDefinitions({env:{}});
  assert.equal(all.length,190);assert.equal(new Set(all.map(v=>v.name)).size,190);assert.equal(reads.length,43);
  assert.ok(all.some(v=>v.name==='project_save')&&all.some(v=>v.name==='project_save_as'));
  assert.ok(!reads.some(v=>v.name==='project_save'));
});
test('reference discovery adds four wrappers without granting writes',()=>{
  const all=getToolDefinitions({env:{BITWIG_MCP_ENABLE_WRITES:'1',BITWIG_MCP_TOOL_DISCOVERY:'1'}}),reads=getToolDefinitions({env:{BITWIG_MCP_TOOL_DISCOVERY:'1'}});
  assert.equal(all.length,194);assert.equal(reads.length,47);
  for(const name of ['search_tools','call_tool','mcp_search_tools','mcp_execute_advanced_tool'])assert.ok(all.some(v=>v.name===name));
  assert.ok(!reads.some(v=>v.name==='project_save'));
});
test('current controller source contradicts old incoming-port and secret setup',async()=>{
  const source=await readFile(new URL('../research/beat-twin/bitwig-controller/BeatTwin/BeatTwin.control.js',import.meta.url),'utf8');
  assert.match(source,/host\.connectToRemoteHost\("127\.0\.0\.1", 8889/);
  assert.doesNotMatch(source,/createRemoteConnection|bridgeSecretSetting|Bridge secret/);
  const manual=await readFile(new URL('../research/beat-twin/docs/BITWIG_MANUAL_SMOKE_CHECKLIST.md',import.meta.url),'utf8');
  assert.match(manual,/controller listens on `127\.0\.0\.1:8888`/);assert.match(manual,/Bridge secret/);
});
