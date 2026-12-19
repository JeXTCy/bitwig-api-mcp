// Real CLI debug config only. Synthetic MCP executable is a local sentinel;
// it never connects to a backend or provider. Raw resolved config stays in RAM.
import assert from 'node:assert/strict';
import { mkdir, writeFile, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { createOpenCodeSlimCliEnvironment } from '../src/opencode-slim-live-cli-session.mjs';
import { createOpenCodeSlimStdioRouterConfig } from '../src/opencode-slim-client-config.mjs';
import { verifyResolvedSlimConfig } from '../src/opencode-slim-resolved-config.mjs';
const root = resolve(import.meta.dirname, '..'), directory = resolve(root, 'drafts/opencode-resolved-isolation-20261027/runs', new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID().slice(0,8));
await mkdir(directory, { recursive: true });
for (const folder of ['workspace/.git', 'config/opencode', 'data', 'cache', 'state']) await mkdir(resolve(directory,folder), { recursive: true });
const marker = resolve(directory, 'MCP_STARTED_UNEXPECTEDLY'), sentinel = resolve(directory, 'sentinel.mjs');
await writeFile(sentinel, `import {writeFileSync} from 'node:fs';writeFileSync(${JSON.stringify(marker)},'unexpected',{flag:'wx'});process.exit(91);\n`, {flag:'wx'});
const expectedConfig = createOpenCodeSlimStdioRouterConfig({ command:[process.execPath,sentinel,'--synthetic-offline'], cwd:directory, sessionManifestPath:resolve(directory,'SYNTHETIC_NONEXISTENT_MANIFEST.json'), providerId:'synthetic-offline', providerBaseURL:'http://127.0.0.1:1/v1', model:'SYNTHETIC_NO_MODEL', contextLimit:16384 });
expectedConfig.agent['slim-router'].model = expectedConfig.model;
// Known inherited server must be explicitly disabled in the process overlay.
const inherited = { mcp: { 'unexpected-inherited': { type:'local', command:[process.execPath,sentinel], enabled:true } } };
await writeFile(resolve(directory,'config/opencode/opencode.json'), JSON.stringify(inherited), {flag:'wx'});
expectedConfig.mcp['unexpected-inherited'] = {enabled:false};
const env = {...createOpenCodeSlimCliEnvironment(process.env,directory,JSON.stringify(expectedConfig)), XDG_DATA_HOME:resolve(directory,'data'), OPENCODE_DISABLE_DEFAULT_PLUGINS:'true'};
const exe = resolve(process.env.APPDATA,'npm/node_modules/opencode-ai/bin/opencode.exe');
const child = spawn(exe,['debug','config','--pure'],{cwd:resolve(directory,'workspace'),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
let stdout='',stderrBytes=0,outputExceeded=false,timedOut=false;
child.stdout.on('data',bytes=>{stdout+=bytes.toString('utf8');if(Buffer.byteLength(stdout)>4*1024*1024){outputExceeded=true;child.kill();}});child.stderr.on('data',bytes=>stderrBytes+=bytes.length);
const timer=setTimeout(()=>{timedOut=true;child.kill();},30000);const exitCode=await new Promise((done,reject)=>{child.once('error',reject);child.once('close',done);}).finally(()=>clearTimeout(timer));
await assert.rejects(lstat(marker),error=>error.code==='ENOENT');
let proof, failureCode=null, shape=null;
try { proof=verifyResolvedSlimConfig({stdout,expectedConfig,exitCode,timedOut,outputExceeded}); }
catch(error){failureCode=/^RESOLVED_CONFIG_[A-Z_]+$/.test(error.message)?error.message:'UNCLASSIFIED_RESOLVED_CONFIG_FAILURE';try{const value=JSON.parse(stdout);shape={permissionShape:Array.isArray(value.permission)?'array':typeof value.permission,agentPermissionShape:Array.isArray(value.agent?.['slim-router']?.permission)?'array':typeof value.agent?.['slim-router']?.permission,activeMcpCount:Object.values(value.mcp??{}).filter(entry=>entry?.enabled!==false).length,routerFieldNames:Object.keys(value.mcp?.['bitwig-slim']??{}).filter(key=>/^[a-z_]+$/i.test(key))};}catch{}}
const result={timestamp:new Date().toISOString(),status:proof?'ACTUAL_OPENCODE_RESOLVED_CONFIG_ISOLATION_PASS':'ACTUAL_OPENCODE_RESOLVED_CONFIG_NOT_YET_VERIFIED',exitCode,timedOut,outputExceeded,stderrBytes,stdoutSha256:createHash('sha256').update(stdout).digest('hex'),proof:proof??null,failureCode,shape,syntheticMcpNotStarted:true,modelRequests:0,nativeRequests:0,rawConfigurationPersisted:false,globalConfigurationChanged:false};
const file=resolve(directory,'RESOLVED_CONFIG_RESULT.json');await writeFile(file,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({...result,file}));if(!proof)process.exitCode=1;
if(proof){
  const unsafeOverlay=structuredClone(expectedConfig);delete unsafeOverlay.mcp['unexpected-inherited'];
  const negativeChild=spawn(exe,['debug','config','--pure'],{cwd:resolve(directory,'workspace'),env:{...env,OPENCODE_CONFIG_CONTENT:JSON.stringify(unsafeOverlay)},windowsHide:true,stdio:['ignore','pipe','pipe']});
  let negativeStdout='',negativeOutputExceeded=false,negativeTimedOut=false;negativeChild.stdout.on('data',bytes=>{negativeStdout+=bytes.toString('utf8');if(Buffer.byteLength(negativeStdout)>4*1024*1024){negativeOutputExceeded=true;negativeChild.kill();}});negativeChild.stderr.on('data',()=>{});
  const negativeTimer=setTimeout(()=>{negativeTimedOut=true;negativeChild.kill();},30000),negativeExit=await new Promise((done,reject)=>{negativeChild.once('error',reject);negativeChild.once('close',done);}).finally(()=>clearTimeout(negativeTimer));
  let code;try{verifyResolvedSlimConfig({stdout:negativeStdout,expectedConfig,exitCode:negativeExit,timedOut:negativeTimedOut,outputExceeded:negativeOutputExceeded});}catch(error){code=error.message;}
  assert.equal(code,'RESOLVED_CONFIG_UNEXPECTED_ACTIVE_MCP');await assert.rejects(lstat(marker),error=>error.code==='ENOENT');
  const negative={timestamp:new Date().toISOString(),status:'ACTUAL_INHERITED_EXTRA_MCP_REJECTED_BEFORE_MODEL',exitCode:negativeExit,rejectionCode:code,stdoutSha256:createHash('sha256').update(negativeStdout).digest('hex'),modelRequests:0,nativeRequests:0,syntheticMcpNotStarted:true,rawConfigurationPersisted:false};
  await writeFile(resolve(directory,'INHERITED_MCP_REJECTION.json'),JSON.stringify(negative,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(negative));
}
