import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const build=await json(join(root,'docs/RESET_CANDIDATE_BUILD_VERIFICATION.json'));
assert.equal(sha(await readFile(build.archive)),build.archiveSha256);
const require=createRequire(join(build.directory,'package.json'));
const sdk=async p=>import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/'+p)));
const {Client}=await sdk('client/index.js');
const {StreamableHTTPClientTransport}=await sdk('client/streamableHttp.js');
const {WebStandardStreamableHTTPServerTransport}=await sdk('server/webStandardStreamableHttp.js');
const {createMcp,createService}=await import(pathToFileURL(join(build.directory,'src/server.mjs')));
const {createContractApp,mountProtocolErrorHandler,serveMcpRequest,protocolScope}=await import(pathToFileURL(join(build.directory,'src/error-contract-protocol.mjs')));
const {mountMcpSessions}=await import(pathToFileURL(join(build.directory,'src/error-contract-sessions.mjs')));
const fixtures=await json(join(root,'docs/PARAMETER_UNOBSERVABLE_FIXTURES.json'));
const javaLog=await readFile(join(root,'logs/parameter-unobservable-check.log'),'utf8');
const javaPass=javaLog.match(/ParameterUnobservableTest PASS checks=(\d+) fixtures=(\d+)/);
assert.ok(javaPass);assert.equal(Number(javaPass[2]),fixtures.length);
assert.equal(fixtures.length,21);let rounds=0,schemaRejections=0;
for(const stateless of [false,true]){
 let receipt;const commands=[];
 const service=createService({connected:false,state:null,async call(command){commands.push(command);return receipt;}});
 const app=createContractApp({port:0,audit:()=>{}});
 const sessions=stateless?null:mountMcpSessions(app,()=>createMcp(service));
 if(stateless){app.use('/mcp',protocolScope);app.post('/mcp',async(req,res)=>{const mcp=createMcp(service),transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});try{await mcp.connect(transport);await serveMcpRequest(transport,req,res);}finally{await mcp.close();}});app.all('/mcp',(_req,res)=>res.status(405).end());}
 mountProtocolErrorHandler(app);
 const server=await new Promise(resolve=>{const server=app.listen(0,'127.0.0.1',()=>resolve(server));});
 const client=new Client({name:'unobservable-parameter-regression',version:'1'});
 const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+server.address().port+'/mcp'));
 try{
  await client.connect(transport);assert.equal(typeof transport.sessionId==='string',!stateless);
  for(const fixture of fixtures){
   receipt=fixture.result;const {op,id,deadline,...args}=fixture.request;
   // confirm=false is deliberately a native preflight fixture. HTTP has a literal true guard;
   // send a valid schema here to inspect how the native rejection receipt is preserved.
   args.confirm=true;
   const reply=await client.callTool({name:'bitwig_api_invoke',arguments:args});rounds++;
   assert.equal(reply.isError,!receipt.success);const actual=reply.structuredContent;
   for(const key of ['success','verified','executed','state','apiCall','reason','executionUnknown'])if(Object.hasOwn(receipt,key))assert.deepEqual(actual[key],receipt[key]);
   if(receipt.error)assert.equal(actual.error.code,receipt.error.code);
   assert.equal(commands.length,rounds-(stateless?21:0));
   assert.equal(commands.at(-1).op,'invoke');assert.equal(commands.at(-1).method,args.method);
  }
  const sent=commands.length;
  for(const args of [{path:'channel.volume',method:'touch',args:[true],confirm:false},{path:'channel.volume',method:'setLabel',args:['x'],confirm:true,verifyMode:'invalid'},{path:'channel.volume',method:'setIndication',args:[true],confirm:true,tolerance:-1}]){
   const reply=await client.callTool({name:'bitwig_api_invoke',arguments:args});schemaRejections++;
   assert.equal(reply.isError,true);assert.equal(reply.structuredContent.executed,false);
  }
  assert.equal(commands.length,sent);
 }finally{await client.close();await sessions?.close();await new Promise(resolve=>server.close(resolve));}
}
assert.equal(sha(await readFile(build.archive)),build.archiveSha256);
const evidenceFiles=[];for(const p of ['checks/ParameterUnobservableTest.java','scripts/check-parameter-unobservable.ps1','scripts/check-parameter-unobservable-http.mjs','docs/PARAMETER_UNOBSERVABLE_FIXTURES.json','logs/parameter-unobservable-check.log'])evidenceFiles.push({path:p,sha256:sha(await readFile(join(root,p)))});
const report={timestamp:new Date().toISOString(),status:'PARAMETER_UNOBSERVABLE_LOCAL_PASS',buildId:build.buildId,archiveSha256:build.archiveSha256,javaChecks:Number(javaPass[1]),javaReceiptFixtures:fixtures.length,sdkHttpReceiptRoundtrips:rounds,sdkHttpSchemaRejections:schemaRejections,evidenceFiles,methods:['touch','setIndication','setLabel'],entryPoint:'packaged Extension.execute and existing bitwig_api_invoke',interfaceMocks:true,bridgeMocks:true,parameterFeedbackVerified:false,liveBitwigVerified:false,candidateInstalled:false,productionFilesChanged:0,mutationsIssuedToBitwig:0,scope:'Existing generic methods execute once but never verify from an unrelated matching parameter value; dry run and preflight do not dispatch, throwing method has unknown execution. HTTP preserves native receipts; this does not prove native schema validation through HTTP.'};
await writeFile(join(root,'docs/PARAMETER_UNOBSERVABLE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
