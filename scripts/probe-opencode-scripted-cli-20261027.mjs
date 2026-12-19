// Actual CLI protocol integration. Scripted HTTP responses are NOT inference.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createOpenCodeSlimStdioRouterConfig } from '../src/opencode-slim-client-config.mjs';
import { createOpenCodeSlimCliEnvironment, summarizeOpenCodeSlimLiveRun } from '../src/opencode-slim-live-cli-session.mjs';
import { verifyResolvedSlimConfig } from '../src/opencode-slim-resolved-config.mjs';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { hashFull191RuntimeSources } from './full191-runtime-source-binding.mjs';

assert.deepEqual(process.argv.slice(2), ['--run-scripted-cli'], 'EXPLICIT_SCRIPTED_MODE_REQUIRED');
const root = resolve(import.meta.dirname, '..');
const directory = resolve(root, 'drafts/opencode-scripted-cli-20261027/runs', new Date().toISOString().replaceAll(':','-') + '-' + randomUUID().slice(0,8));
await mkdir(directory,{recursive:true});
for (const folder of ['workspace/.git','config','data','cache','state']) await mkdir(resolve(directory,folder),{recursive:true});
const hash = value => createHash('sha256').update(value).digest('hex');
const runtimeBefore = await hashFull191RuntimeSources(root);
const baselineFile = resolve(root,'drafts/opencode-run-evidence-20261027/OFFLINE_VERIFIED.json');
const baselineHash = hash(await readFile(baselineFile));
assert.equal(baselineHash,'655d768dad7ded1ad7e63869fba19741e545380ecb5172b1179a85b1dc1d061e');
assert.equal(runtimeBefore.sha256,'593927ad9def2705a6ae56be409a4b44288088eb00257e7db212fb49bf021ed9');
const sequence = [
  {name:'bitwig_catalog_groups',arguments:{}},
  {name:'bitwig_catalog_search',arguments:{query:'bitwig_list_tracks',limit:12}},
  {name:'bitwig_catalog_describe',arguments:{names:['bitwig_list_tracks']}},
  {name:'bitwig_catalog_call',arguments:{name:'bitwig_list_tracks',arguments:{}}}
];
const providerEvents = [];
let requestCount = 0, providerFailure = null;
const server = createServer(async (request,response) => {
  try {
    assert.equal(request.socket.remoteAddress,'127.0.0.1');
    assert.equal(request.method,'POST'); assert.equal(request.url,'/v1/chat/completions');
    const chunks=[]; let bytes=0;
    for await (const chunk of request) { bytes+=chunk.length; assert.ok(bytes<=1024*1024);chunks.push(chunk); }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    assert.equal(body.model,'SCRIPTED_PROTOCOL_ONLY');
    assert.equal(body.stream,true);
    const advertised = body.tools.map(tool=>tool.function.name).sort();
    assert.deepEqual(advertised,OPENCODE_ROUTER_TOOLS.map(tool=>'bitwig-slim_'+tool.name).sort());
    const index = requestCount++;
    assert.ok(index<5,'UNEXPECTED_SCRIPTED_REQUEST');
    const results = body.messages.filter(message=>message.role==='tool');
    assert.equal(results.length,index,'PREVIOUS_TOOL_RESULT_REQUIRED');
    for (let n=0;n<index;n++) assert.equal(results[n].tool_call_id,`scripted-call-${n}`);
    providerEvents.push({index,requestBytes:bytes,advertisedTools:advertised,priorToolResults:results.length});
    response.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});
    const emit = (delta,finish_reason=null) => response.write('data: '+JSON.stringify({id:`scripted-response-${index}`,object:'chat.completion.chunk',created:1,model:'SCRIPTED_PROTOCOL_ONLY',choices:[{index:0,delta,finish_reason}]})+'\n\n');
    emit({role:'assistant'});
    if (index<sequence.length) {
      const next=sequence[index];
      emit({tool_calls:[{index:0,id:`scripted-call-${index}`,type:'function',function:{name:'bitwig-slim_'+next.name,arguments:JSON.stringify(next.arguments)}}]});
      emit({},'tool_calls');
    } else { emit({content:'Scripted protocol fixture complete; no model inference or Bitwig action.'});emit({},'stop'); }
    response.end('data: [DONE]\n\n');
  } catch (error) {
    providerFailure ??= error.code==='ERR_ASSERTION' ? 'SCRIPTED_PROVIDER_CONTRACT_REJECTED' : 'SCRIPTED_PROVIDER_REQUEST_INVALID';
    response.writeHead(400,{'content-type':'application/json'});response.end(JSON.stringify({error:{message:providerFailure,type:'invalid_request_error'}}));
  }
});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
const port = server.address().port;
assert.ok(![8875,8876,11434,49945,60783].includes(port));
const config = createOpenCodeSlimStdioRouterConfig({command:[process.execPath,resolve(root,'checks/opencode-scripted-stdio-fixture.mjs'),resolve(directory,'MOCK_EVENTS.jsonl')],cwd:root,sessionManifestPath:resolve(directory,'SYNTHETIC_UNUSED_MANIFEST.json'),providerId:'scripted-local',providerBaseURL:`http://127.0.0.1:${port}/v1`,model:'SCRIPTED_PROTOCOL_ONLY',contextLimit:32768});
config.agent['slim-router'].model=config.model;
const env = {...createOpenCodeSlimCliEnvironment(process.env,directory,JSON.stringify(config)),XDG_DATA_HOME:resolve(directory,'data'),OPENCODE_DISABLE_DEFAULT_PLUGINS:'true'};
const executable=resolve(process.env.APPDATA,'npm/node_modules/opencode-ai/bin/opencode.exe');
async function cli(args,timeoutMs=45000) {
  const child=spawn(executable,args,{cwd:resolve(directory,'workspace'),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='',timedOut=false,outputExceeded=false;
  child.stdout.on('data',chunk=>{stdout+=chunk.toString('utf8');if(Buffer.byteLength(stdout)>4*1024*1024){outputExceeded=true;child.kill();}});
  child.stderr.on('data',chunk=>{stderr+=chunk.toString('utf8');if(Buffer.byteLength(stderr)>1024*1024){outputExceeded=true;child.kill();}});
  const timer=setTimeout(()=>{timedOut=true;child.kill();},timeoutMs);
  const exitCode=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',done);}).finally(()=>clearTimeout(timer));
  return {stdout,stderr,exitCode,timedOut,outputExceeded};
}
let proof=null,summary=null,version=null,failureCode=null,mockEvents=[];
try {
  const versionRun=await cli(['--version']);assert.equal(versionRun.exitCode,0);version=versionRun.stdout.trim();assert.equal(version,'1.18.32');
  const debug=await cli(['debug','config','--pure']);proof=verifyResolvedSlimConfig({...debug,expectedConfig:config});
  assert.equal(requestCount,0,'CONFIG_CHECK_MUST_NOT_CALL_PROVIDER');
  const run=await cli(['run','--pure','--format','json','--agent','slim-router','--model',config.model,'--title','Scripted offline protocol fixture','Exercise the four catalog tools for bitwig_list_tracks on the mock backend only.']);
  summary=summarizeOpenCodeSlimLiveRun({...run,requiredOriginalTools:['bitwig_list_tracks']});
  mockEvents=(await readFile(resolve(directory,'MOCK_EVENTS.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(providerFailure,null);assert.equal(requestCount,5);
  assert.equal(mockEvents.filter(event=>event.type==='mock_backend_call').length,1);
  assert.equal(summary.classification,'MODEL_TOOL_CHOICE_PASS');assert.equal(summary.eventIntegrity.verified,true);
  assert.deepEqual(summary.toolCalls.map(call=>call.name),sequence.map(step=>step.name));
  assert.equal(summary.nativePass,false);
} catch(error) { failureCode=error.code==='ERR_ASSERTION'?'SCRIPTED_CLI_ASSERTION_FAILED':/^RESOLVED_CONFIG_[A-Z_]+$/.test(error.message)?error.message:'SCRIPTED_CLI_INTEGRATION_FAILED'; }
finally {server.closeAllConnections();await new Promise(done=>server.close(done));}
const runtimeAfter=await hashFull191RuntimeSources(root);
assert.deepEqual(runtimeAfter,runtimeBefore);assert.equal(hash(await readFile(baselineFile)),baselineHash);
const sourceFiles=['scripts/probe-opencode-scripted-cli-20261027.mjs','checks/opencode-scripted-stdio-fixture.mjs'];
const sources=await Promise.all(sourceFiles.map(async path=>({path,sha256:hash(await readFile(resolve(root,path)))})));
const result={timestamp:new Date().toISOString(),status:failureCode?'ACTUAL_CLI_SCRIPTED_PROTOCOL_INCOMPLETE':'ACTUAL_CLI_SCRIPTED_PROTOCOL_PASS',failureCode,providerFailure,opencodeVersion:version,scriptedProvider:true,backendMock:true,actualInferenceRequests:0,nativeRequests:0,nativeAcceptanceVerified:false,liveEligible:false,globalConfigurationChanged:false,personalProjectsTouched:false,rawOutputPersisted:false,ownScratchPreserved:true,providerRequests:requestCount,providerEvents,mockEvents,resolvedConfigProof:proof,eventReview:summary,runtimeSources:{count:runtimeAfter.files.length,sha256:runtimeAfter.sha256,unchanged:true},previousEvidenceUnchanged:true,sources};
await writeFile(resolve(directory,'RESULT.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,failureCode,providerFailure,providerRequests:requestCount,eventReview:summary,directory}));
if(failureCode)process.exitCode=1;
