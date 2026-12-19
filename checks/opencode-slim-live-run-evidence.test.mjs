import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeOpenCodeSlimLiveRun } from '../src/opencode-slim-live-cli-session.mjs';
function event(name, input, output) {
  return { type:'tool_use', part:{type:'tool',tool:name,state:{status:'completed',input,output:{structuredContent:output}}} };
}
function validChain() {
  return [
    event('bitwig-slim_bitwig_catalog_groups',{}, {groups:[]}),
    event('bitwig-slim_bitwig_catalog_search',{query:'tracks'},{matches:[{name:'bitwig_list_tracks'}]}),
    event('bitwig-slim_bitwig_catalog_describe',{names:['bitwig_list_tracks']},{tools:[{tool:{name:'bitwig_list_tracks'}}]}),
    event('bitwig-slim_bitwig_catalog_call',{name:'bitwig_list_tracks',arguments:{}},{success:true,verified:true})
  ];
}
function summarize(events) { return summarizeOpenCodeSlimLiveRun({stdout:events.map(value=>typeof value==='string'?value:JSON.stringify(value)).join('\n'),exitCode:0,requiredOriginalTools:['bitwig_list_tracks']}); }
test('a valid router chain plus a foreign shell tool must never pass model tool-choice review',()=>{
  const report=summarize([...validChain(),event('shell',{command:'PRIVATE_COMMAND_CANARY'},{text:'PRIVATE_OUTPUT_CANARY'})]);
  assert.equal(report.classification,'MODEL_TOOL_CHOICE_INCOMPLETE');
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_COMMAND_CANARY|PRIVATE_OUTPUT_CANARY/);
});
test('an unknown tool under the router prefix must not disappear from evidence review',()=>{
  assert.equal(summarize([...validChain(),event('bitwig-slim_bitwig_catalog_invented',{}, {})]).classification,'MODEL_TOOL_CHOICE_INCOMPLETE');
});
test('malformed nonempty stdout record cannot be ignored after a valid chain',()=>{
  const report=summarize([...validChain(),'PRIVATE_UNPARSEABLE_CANARY']);
  assert.equal(report.classification,'MODEL_TOOL_CHOICE_INCOMPLETE');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_UNPARSEABLE_CANARY/);
});
test('the ordinary complete router sequence still proves only model tool choice',()=>{
  const report=summarize(validChain());assert.equal(report.classification,'MODEL_TOOL_CHOICE_PASS');assert.equal(report.nativePass,false);assert.equal(report.independentBitwigReadback,false);
});
test('JSON scalars, arrays and malformed tool events are incomplete rather than crashes or successes',()=>{
  for(const extra of ['null','42','[]',JSON.stringify({foo:'PRIVATE_CANARY'}),JSON.stringify({type:'tool_use',part:{type:'text',text:'PRIVATE_CANARY'}})]){
    const report=summarize([...validChain(),extra]);assert.equal(report.classification,'MODEL_TOOL_CHOICE_INCOMPLETE');assert.equal(report.eventIntegrity.verified,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CANARY/);
  }
});
test('known nondispatched schema error remains incomplete without independent recovery evidence',()=>{
  const rejected=event('bitwig-slim_bitwig_catalog_call',{name:'bitwig_list_tracks',arguments:{}},{});rejected.part.state.status='error';rejected.part.state.error='ROUTED_TOOL_ARGUMENT_SCHEMA_INVALID_NOT_DISPATCHED PRIVATE_CANARY';
  const report=summarize([...validChain().slice(0,3),rejected,validChain().at(-1)]);assert.equal(report.classification,'MODEL_TOOL_CHOICE_INCOMPLETE');assert.equal(report.failedTools.length,1);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_CANARY/);
});
test('blank lines are allowed and safe diagnostics count foreign and unknown tools separately',()=>{
  assert.equal(summarize([...validChain(),'','  ']).classification,'MODEL_TOOL_CHOICE_PASS');
  const report=summarize([...validChain(),event('PRIVATE_TOOL_CANARY',{},{}),event('bitwig-slim_PRIVATE_TOOL_CANARY',{},{}),'bad']);
  assert.deepEqual(report.eventIntegrity,{verified:false,malformedEventRecords:1,invalidToolEvents:0,foreignToolEvents:1,unknownRouterToolEvents:1});assert.doesNotMatch(JSON.stringify(report),/PRIVATE_TOOL_CANARY/);
});
test('unrecognized event type and tool status are counted without persisting their raw values',()=>{
  const value=event('bitwig-slim_bitwig_catalog_groups',{},{});value.part.state.status={PRIVATE_STATUS_CANARY:'PRIVATE'};
  const report=summarize([...validChain(),{type:'PRIVATE_EVENT_CANARY'}, {type:'__proto__'},value]);
  assert.equal(report.classification,'MODEL_TOOL_CHOICE_INCOMPLETE');assert.equal(report.eventIntegrity.malformedEventRecords,2);assert.equal(report.eventIntegrity.invalidToolEvents,1);assert.equal(report.toolCalls.at(-1).status,'unrecognized');assert.doesNotMatch(JSON.stringify(report),/PRIVATE|__proto__/);
});
test('normal text, reasoning and step boundaries remain permitted without storing model text',()=>{
  const report=summarize([{type:'step_start'},...validChain(),{type:'reasoning',part:{text:'PRIVATE_REASONING_CANARY'}},{type:'text',part:{text:'PRIVATE_RESPONSE_CANARY'}},{type:'step_finish'}]);
  assert.equal(report.classification,'MODEL_TOOL_CHOICE_PASS');assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
});
