import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {selectHandles,analyzeDeclarations} from './api-gap-analysis.mjs';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const inventoryRaw=await readFile(join(root,'docs/api-inventory.json')),inventory=JSON.parse(inventoryRaw),startedAt=new Date().toISOString();
const limit=192;
if(process.argv.length!==2)throw Error('Keine Optionen erlaubt; ausschließlich begrenzte lesende Handle-/Methodeninventur.');
const assert=(condition,message)=>{if(!condition)throw Error(message);};
async function health(){const [h,v]=await Promise.all(['health','version'].map(path=>fetch('http://127.0.0.1:8875/'+path).then(r=>{assert(r.ok,'HTTP_NOT_READY');return r.json();})));assert(h.bitwigConnected&&h.buildMatches&&h.state?.buildId===v.buildId&&h.pendingCommands===0&&h.state.pendingCommands===0,'CONNECTED_MATCHING_BUILD_REQUIRED');return {buildId:v.buildId,projectName:h.state.projectName};}
const initial=await health(),client=new Client({name:'public-api-declaration-gap-audit',version:'1'}),inspections=[],failures=[],rootReads=[];let handlesBefore,handlesAfter,plan;
try {
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
  async function call(name,args={}){const raw=await client.callTool({name,arguments:args},undefined,{timeout:20000});const r=raw.structuredContent||JSON.parse(raw.content[0].text);assert(r.success===true,'READ_ONLY_DISCOVERY_FAILED:'+String(r.error?.code||r.state));return r;}
  async function scope(){const current=await health();assert(current.buildId===initial.buildId&&current.projectName===initial.projectName,'BUILD_OR_PROJECT_CHANGED');const r=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert(r.verified===true&&typeof r.value==='string','ROOT_READ_UNVERIFIED');assert(!rootReads.length||r.value===rootReads[0].value,'PROJECT_ROOT_CHANGED');rootReads.push({readAt:r.readAt,value:r.value,observedRevision:r.observedRevision});}
  await scope();handlesBefore=(await call('bitwig_api_list_handles',{prefix:''})).data;
  plan=selectHandles(handlesBefore,limit);
  for (const path of plan.selected) {
    if(inspections.length%16===0)await scope();
    const began=Date.now();
    try {const response=await call('bitwig_api_inspect',{path});assert(response.data?.target===path,'INSPECTION_TARGET_MISMATCH');inspections.push({...response.data,elapsedMs:Date.now()-began});}
    catch(error){failures.push({path,error:String(error.message).slice(0,180)});throw error;}
    await new Promise(resolve=>setTimeout(resolve,25));
    if(inspections.length%32===0)console.log(JSON.stringify({progress:'API_DECLARATION_SCAN',inspected:inspections.length,planned:plan.selected.length}));
  }
  await scope();handlesAfter=(await call('bitwig_api_list_handles',{prefix:''})).data;
  assert(JSON.stringify([...handlesBefore].sort())===JSON.stringify([...handlesAfter].sort()),'REGISTERED_HANDLE_CATALOG_CHANGED');
} finally {await client.close();}
assert(sha(await readFile(join(root,'docs/api-inventory.json')))===sha(inventoryRaw),'LOCAL_API_INVENTORY_CHANGED');
const analysis=analyzeDeclarations(inventory,inspections),declaredRoots=[...new Set(handlesBefore.filter(p=>!p.includes('.')))];
const report={timestamp:new Date().toISOString(),startedAt,status:'BOUNDED_RUNTIME_API_DECLARATION_GAP_AUDIT_PASS',buildId:initial.buildId,projectName:initial.projectName,projectRootId:rootReads[0].value,rootReads,catalogStableAtEndpoints:true,inventorySha256:sha(inventoryRaw),documentedMethodRows:inventory.methods.length,plan,inspectedHandleCount:inspections.length,actualRegisteredRoots:declaredRoots,inspections,failures,...analysis,mutatingToolRequests:0,genericInvokeToolCalls:0,genericQueryToolCalls:0,rootValueReadRequests:rootReads.length,implicitMetadataGetterExecutionMeasured:false,candidateInstallationPerformed:false,globalApiCoverageVerified:false,scope:'Public declarations on bounded representative registered handles plus observed project root Value reads. No generic invoke/query, setter, factory, selection or paging tool was called. Inspection contexts and Value reads can call public getters internally; execution evidence is not collected per declaration. Callable is policy discovery only, not target existence or verified outcome. Equal endpoint catalogs/root reads are not an atomic snapshot.'};
await writeFile(join(root,'docs/RUNTIME_API_DECLARATION_GAP_AUDIT.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,buildId:report.buildId,documentedMethodRows:report.documentedMethodRows,registeredHandles:plan.registeredHandleCount,pathShapes:plan.distinctPathShapes,inspectedHandles:inspections.length,observedDeclarations:report.observedDeclarationCount,counts:analysis.counts,unmatchedRuntimeDeclarations:analysis.unmatchedRuntimeDeclarations.length,mutatingToolRequests:0,globalApiCoverageVerified:false}));
