// Actual SDK dry run of the existing production compiler. No application access.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {compileProduction,productionSchema} from '../release-candidates/note-preflight-evidence-20261010/src/production.mjs';
import {z} from '../release-candidates/note-preflight-evidence-20261010/node_modules/zod/index.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const templatePath='docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',bytes=await readFile(templatePath),args=JSON.parse(bytes);
assert.equal(args.dryRun,true);assert.equal(args.confirm,true);
assert.ok(args.tracks.every(t=>t.mute===true&&t.clips.every(c=>c.source===undefined)));
let bridgeCalls=0;const bridge={connected:false,state:null,async call(){bridgeCalls++;assert.fail('Direct production dry planning must not access Bitwig.');}};
const mcp=createMcp(createService(bridge)),client=new Client({name:'direct-native-music-preparation',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let result,tools;
try{
 await Promise.all([mcp.connect(a),client.connect(b)]);tools=(await client.listTools()).tools;
 const response=await client.callTool({name:'bitwig_build_production',arguments:args});assert.equal(response.isError,false);result=response.structuredContent;
 assert.equal(result.success,true);assert.equal(result.executed,false);assert.equal(result.verified,false);assert.equal(result.nativePreflightPerformed,false);
 assert.equal(result.noteCount,156);assert.equal(result.coverage.tracks,4);assert.equal(result.coverage.clips,20);assert.equal(result.coverage.sections,5);
 assert.equal(result.arrangerTimelineVerified,false);assert.equal(result.persistenceVerified,false);assert.equal(result.audioVerified,false);
 const count=name=>result.plan.filter(s=>s.tool===name).length;
 assert.equal(count('bitwig_create_track'),4);assert.equal(count('bitwig_create_note_clip'),20);assert.equal(count('bitwig_set_notes'),20);
 assert.equal(count('bitwig_import_launcher_file'),0);assert.equal(count('bitwig_insert_device'),0);
 for(const step of result.plan)assert.ok(tools.some(t=>t.name===step.tool),step.tool);
 const compiled=compileProduction(z.object(productionSchema).strict().parse(args));
 assert.deepEqual(compiled.steps.map(s=>({id:s.id,tool:s.tool})),result.plan.map(s=>({id:s.id,tool:s.tool})));
 for(const step of compiled.steps.filter(s=>s.tool==='bitwig_set_notes')){assert.equal(step.arguments.cursor,'selection');assert.ok(step.arguments.context.$ref);}
 assert.equal(bridgeCalls,0);
 const malformed=structuredClone(args);malformed.tracks[0].clips[0].notes.push({...malformed.tracks[0].clips[0].notes[0]});
 const invalid=(await client.callTool({name:'bitwig_build_production',arguments:malformed})).structuredContent;
 assert.equal(invalid.success,false);assert.equal(invalid.executed,false);assert.equal(invalid.error.code,'INVALID_ARGUMENTS');assert.equal(bridgeCalls,0);
 const evidence={timestamp:new Date().toISOString(),status:'ACTUAL_SDK_DIRECT_MCP_LAUNCHER_PLAN_AND_DUPLICATE_NOTE_REJECTION_VERIFIED_OFFLINE',
  template:{path:templatePath,sha256:sha(bytes)},candidateBuildId:JSON.parse(await readFile('docs/DEVICE_SOURCE_HANDOFF_PACKAGE_PREPARED_20261018.json','utf8')).candidateBuildId,
  toolCount:tools.length,coverage:result.coverage,noteCount:result.noteCount,steps:result.plan.length,
  plan:result.plan,compiledPlanWithPlaceholderScope:compiled.steps,executable:false,productionScope:result.productionScope,sourceFileImports:0,bridgeCalls,nativeCalls:0,
  invalidDuplicateNote:{code:invalid.error.code,executed:invalid.executed},
  observedEvidence:'Actual InMemory MCP initialize/listTools/callTool; actual compiler and schema checks, disconnected bridge asserted unused.',
  nativeProductionVerified:false,arrangerPlacementImplementedByThisPlan:false,arrangerTimelineVerified:false,persistenceVerified:false,audioVerified:false,
  fullGoalComplete:false};
 await writeFile('docs/MUSIC_MVP_DIRECT_MCP_FOUNDATION_OFFLINE_20261018.json',JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:evidence.status,tracks:4,launcherClips:20,notes:156,steps:evidence.steps,bridgeCalls}));
}finally{await client.close();await mcp.close();}
