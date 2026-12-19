import {readFile,writeFile,mkdir,cp,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),preview=join(root,'build','error-contract-preview-'+randomUUID()),sha=text=>createHash('sha256').update(text).digest('hex');
await mkdir(preview,{recursive:true});
await cp(join(root,'src'),join(preview,'src'),{recursive:true});await cp(join(root,'test'),join(preview,'test'),{recursive:true});await mkdir(join(preview,'docs'),{recursive:true});
for(const file of ['docs/api-inventory.json','build-info.json'])await writeFile(join(preview,file),await readFile(join(root,file)));
for(const[from,to]of [['errors.mjs','error-contract-errors.mjs'],['adapter.mjs','error-contract-adapter.mjs'],['logger.mjs','error-contract-logger.mjs'],['sessions.mjs','error-contract-sessions.mjs'],['protocol.mjs','error-contract-protocol.mjs']]){
 let text=await readFile(join(root,'drafts/error-contract',from),'utf8');text=text.replace("'../../src/core.mjs'","'./core.mjs'").replace("'./errors.mjs'","'./error-contract-errors.mjs'").replace("'./protocol.mjs'","'./error-contract-protocol.mjs'");await writeFile(join(preview,'src',to),text);
}
const original=await readFile(join(root,'src/server.mjs'),'utf8'),anchor='  return mcp;\n}\nexport async function startServer';
if(original.split(anchor).length!==2)throw Error('Einmaliger öffentlicher createMcp-Rückgabepunkt fehlt.');
let staged="import {installErrorContract} from './error-contract-adapter.mjs';\nimport {createAuditWriter} from './error-contract-logger.mjs';\nimport {mountMcpSessions} from './error-contract-sessions.mjs';\nimport {createContractApp,mountProtocolErrorHandler} from './error-contract-protocol.mjs';\n"+original.replace(anchor,"  return installErrorContract(mcp, definitions, service, {audit: writeContractAudit});\n}\nexport async function startServer").replace("const scalar = z.union", "const writeContractAudit=createAuditWriter(resolve(ROOT,'logs'));\nconst scalar = z.union");
const appStart=staged.indexOf("  const app = createMcpExpressApp({ host: '127.0.0.1' });"),appEnd=staged.indexOf("  app.get('/health'",appStart);
if(appStart<0||appEnd<=appStart)throw Error('Eindeutiger HTTP-Middlewareblock fehlt.');
staged=staged.slice(0,appStart)+'  const app=createContractApp({port,token,audit:writeContractAudit});\n'+staged.slice(appEnd);
const routeStart=staged.indexOf("  app.post('/mcp', async (req, res) => {"),routeEnd=staged.indexOf('  const server = await',routeStart);
if(routeStart<0||routeEnd<=routeStart)throw Error('Eindeutiger vorhandener MCP-HTTP-Routenblock fehlt.');
staged=staged.slice(0,routeStart)+'  const mcpSessions=mountMcpSessions(app,()=>createMcp(service));\n  mountProtocolErrorHandler(app);\n'+staged.slice(routeEnd);
staged=staged.replace('bridge.close?.(); for (const res of streams)','bridge.close?.(); await mcpSessions.close(); for (const res of streams)');
await writeFile(join(preview,'src/server.mjs'),staged);
const tests=(await readdir(join(preview,'test'))).filter(f=>f.endsWith('.test.mjs')).map(f=>join(preview,'test',f));
let output='';const child=spawn(process.execPath,['--test',...tests],{cwd:preview,stdio:['ignore','pipe','pipe'],windowsHide:true});
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{output+=chunk.toString();});
const exitCode=await new Promise((res,rej)=>{child.once('error',rej);child.once('exit',res);});
await writeFile(join(root,'logs/error-contract-preview-tests.log'),output);
const audit=await readFile(join(preview,'logs/audit.jsonl'),'utf8').catch(()=>'');
const report={timestamp:new Date().toISOString(),status:exitCode===0&&/tests 133/.test(output)&&/pass 133/.test(output)&&/fail 0/.test(output)?'ERROR_CONTRACT_SOURCE_PREVIEW_TESTS_PASS':'INCOMPLETE',exitCode,previewDirectory:preview,sourceBuildId:JSON.parse(await readFile(join(root,'build-info.json'),'utf8')).buildId,publishedServerSourceUnchanged:sha(await readFile(join(root,'src/server.mjs'),'utf8'))===sha(original),previewServerSha256:sha(staged),testLog:'logs/error-contract-preview-tests.log',testLogSha256:sha(output),existingNodeTests:133,auditRows:audit.trim()?audit.trim().split('\n').length:0,auditRequestIdsPresent:audit.trim()?audit.trim().split('\n').map(JSON.parse).every(r=>typeof r.requestId==='string'):false,publishedSourceIntegrated:false,liveBitwigVerified:false,scope:'Copied source/tests and public createMcp adapter with serialized rotating audit writer in isolated build subdirectory; existing133 Node tests over copied production code. No Node/Bitwig process replacement, no real DAW request, no extension build.'};
await writeFile(join(root,'docs/ERROR_CONTRACT_PREVIEW_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
if(report.status!=='ERROR_CONTRACT_SOURCE_PREVIEW_TESTS_PASS'||!report.publishedServerSourceUnchanged||!report.auditRequestIdsPresent){console.error(output.slice(-6000));process.exitCode=1;}
