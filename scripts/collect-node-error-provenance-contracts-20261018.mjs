import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
const sha=b=>createHash('sha256').update(b).digest('hex'),j=async p=>JSON.parse(await readFile(p,'utf8'));
const p=await j('docs/NODE_ERROR_PROVENANCE_PACKAGE_PREPARED_20261018.json'),baseline=await j('docs/API_FAILURE_POLICY_CORRECTED_FINAL_OFFLINE_VERIFIED_20261018.json');
let calls=0;const bridge={connected:false,async call(){calls++;throw Error('Discovery must never reach bridge');}};
const service=createService(bridge),mcp=createMcp(service),client=new Client({name:'own-node-provenance-contract-audit',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let tools;
try{await Promise.all([mcp.connect(a),client.connect(b)]);tools=(await client.listTools()).tools;}finally{await client.close();await mcp.close();}
assert.equal(calls,0);assert.equal(tools.length,191);assert.deepEqual(JSON.parse(JSON.stringify(tools)),baseline.tools);
assert.equal(sha(JSON.stringify(tools)),baseline.toolContractsSha256);
const oldPath='docs/API_FAILURE_POLICY_CORRECTED_TOOL_VARIANT_PLAN_20261018.json',matrix=await j(oldPath);
Object.assign(matrix,{timestamp:new Date().toISOString(),status:'NODE_PROVENANCE_PACKAGE_SAME_SCHEMAS_NO_NATIVE_ACCEPTANCE',candidateBuildId:p.candidateBuildId,sourceInventory:'docs/NODE_ERROR_PROVENANCE_CONTRACTS_VERIFIED_20261018.json',previousSchemaPlan:oldPath,coveragePolicy:matrix.coveragePolicy+' Current row build IDs explicitly rebound to Node provenance package, with no historical acceptance transfer.'});
for(const row of matrix.entries){row.buildId=p.candidateBuildId;row.extensionInstanceId=null;assert.equal(row.status,'NOT_TESTED');assert.equal(row.fullyAccepted,false);assert.deepEqual(row.nativeEvidence,[]);for(const v of row.variants){assert.equal(v.lastNativeStatus,'NOT_TESTED');assert.equal(v.fullyAccepted,false);assert.deepEqual(v.nativeEvidence,[]);}}
assert.equal(matrix.entries.reduce((n,r)=>n+r.variants.length,0),1228);
const matrixPath='docs/NODE_ERROR_PROVENANCE_TOOL_VARIANT_PLAN_20261018.json';await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
const result={timestamp:new Date().toISOString(),status:'FRESH_ACTUAL_INMEMORY_SDK_DISCOVERY_191_CONTRACTS_UNCHANGED',candidateBuildId:p.candidateBuildId,toolCount:tools.length,toolContractsSha256:sha(JSON.stringify(tools)),tools,matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),finiteVariants:1228,bridgeCalls:calls,nativeCalls:0,nativeVerified:false,counts:{NOT_TESTED:191,PASS_PARTIAL:0,FAIL_CONFIRMED:0},passFull:0};
await writeFile('docs/NODE_ERROR_PROVENANCE_CONTRACTS_VERIFIED_20261018.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,tools:tools.length,finiteVariants:1228,bridgeCalls:0,nativeCalls:0}));
