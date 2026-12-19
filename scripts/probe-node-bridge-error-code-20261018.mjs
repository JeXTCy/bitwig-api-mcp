import {writeFile} from 'node:fs/promises';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
const rows=[];
for(const kind of ['ordinary-error','opaque-uppercase-code']){
 let calls=0;const bridge={connected:true,state:{buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001',projectName:'Owned synthetic transport probe'},async call(){calls++;const error=new Error('PRIVATE_SYNTHETIC_BRIDGE_MESSAGE');if(kind==='opaque-uppercase-code')error.code='PRIVATE_SYNTHETIC_BRIDGE_CODE';throw error;}};
 const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'own-bridge-error-shape-probe',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
 try{await Promise.all([mcp.connect(a),client.connect(b)]);const response=await client.callTool({name:'bitwig_api_read',arguments:{path:'owned-synthetic-handle'}}),result=response.structuredContent;rows.push({kind,result,bridgeStubCalls:calls,privateCodeVisible:JSON.stringify(result).includes('PRIVATE_SYNTHETIC_BRIDGE_CODE'),privateMessageVisible:JSON.stringify(result).includes('PRIVATE_SYNTHETIC_BRIDGE_MESSAGE'),scopeQuarantined:service.nativeSafety.status.quarantined,realNativeCalls:0});}finally{await client.close();await mcp.close();}
}
const report={timestamp:new Date().toISOString(),status:'SEPARATE_NODE_TRANSPORT_EXCEPTION_CODE_BASELINE_RECORDED',scope:'Only synthetic transport Error.code through actual service/MCP SDK; no real transport or Bitwig access',rows,productionSourceChanged:false,javaPolicyCoverageClaimed:false,realNativeCalls:0,fixNotYetImplemented:true};
await writeFile('docs/NODE_BRIDGE_ERROR_CODE_BASELINE_20261018.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,cases:rows.length,privateCodeCases:rows.filter(r=>r.privateCodeVisible).length,privateMessageCases:rows.filter(r=>r.privateMessageVisible).length,realNativeCalls:0}));
