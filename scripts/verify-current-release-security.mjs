import assert from 'node:assert/strict';
import http from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=resolve(import.meta.dirname,'..');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
const base=new URL(release.endpoint),auth=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const checks=[];
// Report only status/error codes and boolean evidence, never headers, bodies or tokens.
async function request(url,{method='GET',headers={},body,chunked=false}={}){
 const bytes=body===undefined?null:Buffer.from(body);
 return new Promise((resolve,reject)=>{
  const req=http.request(url,{method,headers:{...headers,...(bytes&&!chunked?{'Content-Length':bytes.length}:{})}},res=>{
   let length=0;const chunks=[];
   res.on('data',chunk=>{length+=chunk.length;if(length>2*1024*1024){res.destroy();reject(Error('Antwort überschreitet Prüfgrenze'));}else chunks.push(chunk);});
   res.on('error',reject);res.on('end',()=>{let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{}resolve({status:res.statusCode,headers:res.headers,data});});
  });
  req.on('error',reject);req.setTimeout(5000,()=>req.destroy(Error('HTTP-Prüfung ohne Antwort')));
  if(bytes&&chunked){req.write(bytes.subarray(0,Math.floor(bytes.length/2)));req.end(bytes.subarray(Math.floor(bytes.length/2)));}else req.end(bytes??undefined);
 });
}
const url=path=>new URL(path,base);
async function denial(label,options,status,code,path='/health'){
 const r=await request(url(path),{...options,headers:{...auth,...options.headers}});
 assert.equal(r.status,status,label);assert.equal(r.data?.error?.data?.error?.code,code,label);
 assert.equal(r.data.error.data.executed,false,label);assert.equal(r.data.error.data.verified,false,label);
 assert.equal(r.headers['access-control-allow-origin'],undefined,label);
 checks.push({label,status,errorCode:code,executed:false,verified:false});
}
const version=await request(url('/version'),{headers:auth});assert.equal(version.status,200);assert.equal(version.data.buildId,release.buildId);
const {createQuietHealthReader}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/quiet-health.mjs')));
let lastHealthResponse;
const quietHealth=createQuietHealthReader({read:async()=>{lastHealthResponse=await request(url('/health'),{headers:auth});assert.equal(lastHealthResponse.status,200);return lastHealthResponse.data;}});
await quietHealth.health();const baseline=lastHealthResponse;assert.equal(baseline.data.pendingCommands,0);
for(const host of ['attacker.invalid','127.0.0.1.attacker.invalid','localhost.attacker.invalid'])await denial('host_'+checks.length,{headers:{Host:host}},403,'HOST_NOT_ALLOWED');
for(const origin of ['https://attacker.invalid','null','http://127.0.0.1:8875.attacker.invalid','http://localhost:8874'])await denial('origin_'+checks.length,{headers:{Origin:origin}},403,'ORIGIN_NOT_ALLOWED');
await denial('foreign_origin_preflight',{method:'OPTIONS',headers:{Origin:'https://attacker.invalid','Access-Control-Request-Method':'POST'}},403,'ORIGIN_NOT_ALLOWED','/mcp');
for(const origin of [base.origin,'http://localhost:'+base.port]){
 const r=await request(url('/health'),{headers:{...auth,Origin:origin}});assert.equal(r.status,200);assert.equal(r.headers['access-control-allow-origin'],undefined);
 checks.push({label:'same_local_origin_'+checks.length,status:200,wildcardCorsAbsent:true});
}
const limit=1024*1024;
// Malformed JSON contains no MCP method; no tool handler can run even at the boundary.
await denial('body_exact_limit_reaches_json_parser',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'+ ' '.repeat(limit-1)},400,'INVALID_JSON','/mcp');
await denial('body_over_limit_content_length',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'+ ' '.repeat(limit)},413,'HTTP_BODY_TOO_LARGE','/mcp');
await denial('body_over_limit_chunked',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'+ ' '.repeat(limit),chunked:true},413,'HTTP_BODY_TOO_LARGE','/mcp');
await denial('body_limit_counts_utf8_bytes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify('é'.repeat(limit/2))},413,'HTTP_BODY_TOO_LARGE','/mcp');
const protocolPath=join(release.releaseDirectory,'src/error-contract-protocol.mjs');
const {createContractApp,mountProtocolErrorHandler}=await import(pathToFileURL(protocolPath));
const token=randomBytes(32).toString('hex'),fixtureAudits=[];
const app=createContractApp({port:0,token,audit:e=>{fixtureAudits.push(e);}});let entered=0;
app.get('/probe',(_req,res)=>{entered++;res.json({ok:true});});mountProtocolErrorHandler(app);
const fixtureServer=await new Promise((resolve,reject)=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));s.once('error',reject);});
const fixtureUrl=new URL('http://127.0.0.1:'+fixtureServer.address().port+'/probe');
const fixtureChecks=[];
try{
 for(const supplied of [undefined,'Bearer wrong','Basic wrong','Bearer '+token.slice(1),'Bearer '+token+'x']){
  const r=await request(fixtureUrl,{headers:supplied?{Authorization:supplied}:{}});
  assert.equal(r.status,401);assert.equal(r.data.error.data.error.code,'AUTH_REQUIRED');assert.equal(r.data.error.data.executed,false);assert.equal(entered,0);
  fixtureChecks.push({label:'invalid_authorization_'+fixtureChecks.length,status:401,handlerEntered:false});
 }
 const good=await request(fixtureUrl,{headers:{Authorization:'Bearer '+token}});assert.equal(good.status,200);assert.equal(entered,1);
 fixtureChecks.push({label:'correct_authorization',status:200,handlerEntered:true});
 assert.ok(fixtureAudits.length>=5);const serialized=JSON.stringify(fixtureAudits);
 assert.ok(!serialized.includes(token));assert.ok(!serialized.includes('Bearer'));assert.ok(!serialized.includes('Basic wrong'));
}finally{await new Promise((resolve,reject)=>fixtureServer.close(e=>e?reject(e):resolve()));}
await quietHealth.health();const end=lastHealthResponse;assert.equal(end.data.pendingCommands,0);
const original=await readFile('C:/Users/JeXTCy-Razer/.codex/attachments/9a841329-6a9e-4e11-bd08-cefce7c1ebf6/pasted-text-1.txt','utf8');
assert.equal(sha(original),'5cb1f91519c10167114d608a38c99c454d1977a9f23e0d6a9d0c72e43c13984f');
const lines=original.split(/\r?\n/),start=lines.indexOf('# 46. SICHERHEIT'),endLine=lines.indexOf('# 47. VERSIONIERUNG');
const items=lines.slice(start+1,endLine).flatMap((text,i)=>/^\s*- /.test(text)?[{line:start+i+2,text:text.trim()}]:[]);assert.equal(items.length,6);
const deployment=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json'));
assert.equal(deployment.loopbackListenerVerified,true);assert.equal(deployment.buildId,release.buildId);
const serverSource=await readFile(release.serverEntrypoint,'utf8'),bridgeSource=await readFile(join(release.releaseDirectory,'src/bridge.mjs'),'utf8'),nativeSource=await readFile(join(release.releaseDirectory,'extension/src/main/java/de/jextcy/bitwigmcp/Network.java'),'utf8');
assert.ok(serverSource.includes("app.listen(port, '127.0.0.1'"));assert.ok(bridgeSource.includes("host: '127.0.0.1'"));assert.ok(nativeSource.includes('InetAddress.getByName("127.0.0.1")'));
const reasons=[
 'Actual recorded Node listener127.0.0.1:8875 and source-bound HTTP/native loopback addresses. Native listener runtime is a separate scoped check.',
 'HTTP bind hardcoded loopback; independent listener evidence and disallowed DNS/rebinding-style Host requests. No external network bind/configuration changed.',
 'HTTP/Node bridge/native server source all bind or connect explicitly127.0.0.1. No public or remote default exists.',
 'Optional token auth verified with actual selected production createContractApp on separate ephemeral loopback listener: five invalid/missing forms rejected before handler, correct token accepted, audit excludes token. Existing server token/configuration unchanged.',
 'Actual foreign/null/spoofed/wrong-port Origin and preflight rejected403 before handler. Same local origins accepted; no Access-Control-Allow-Origin wildcard/header emitted.',
 'Actual one MiB JSON parser boundary400; one byte above413 for Content-Length and chunked request, UTF-8 byte overflow413; no MCP method or tool handler in payload.'
];
items.forEach((item,i)=>{item.completion='VERIFIED_WITHIN_SECURITY_SCOPE';item.evidence=reasons[i];});
const report={timestamp:new Date().toISOString(),status:'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED',buildId:release.buildId,endpoint:release.endpoint,attachmentSha256:sha(original),section:46,items,actualHttpChecks:checks.length,checks,optionalAuthFixtureChecks:fixtureChecks.length,fixtureChecks,authFixtureUsesProductionMiddleware:true,authFixtureHasNoBitwigBridge:true,authSecretsWritten:false,fixtureAuditRedactionVerified:true,sourceEvidence:[{path:protocolPath,sha256:sha(await readFile(protocolPath))},{path:release.serverEntrypoint,sha256:sha(serverSource)},{path:join(release.releaseDirectory,'src/bridge.mjs'),sha256:sha(bridgeSource)},{path:join(release.releaseDirectory,'extension/src/main/java/de/jextcy/bitwigmcp/Network.java'),sha256:sha(nativeSource)}],bodyLimitBytes:limit,pendingBefore:baseline.data.pendingCommands,pendingAfter:end.data.pendingCommands,bitwigConnected:end.data.bitwigConnected,writeCommandsIssuedToBitwig:0,securityConfigurationChanged:false,existingProcessesStopped:0,fullGoalComplete:false,scope:'Section46 default transport security requirements: actual current HTTP protection gates, production middleware optional-auth loopback fixture, pinned HTTP/native source and recorded current listener. No penetration-test guarantee, native runtime/listener verification, DAW writes or full goal completion.'};
report.quietHealthReadback=quietHealth.evidence;
await writeFile(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,actualHttpChecks:checks.length,optionalAuthFixtureChecks:fixtureChecks.length,pendingAfter:report.pendingAfter,writeCommandsIssuedToBitwig:0,fullGoalComplete:false}));
