import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{isDeepStrictEqual}from'node:util';
import{Client}from'@modelcontextprotocol/sdk/client/index.js';import{InMemoryTransport}from'@modelcontextprotocol/sdk/inMemory.js';import{AjvJsonSchemaValidator}from'@modelcontextprotocol/sdk/validation/ajv';
import{createMcp,createService}from'../drafts/opencode-gap-dispatch-20261020/server.mjs';
const old=JSON.parse(await readFile(new URL('../docs/SCOPE_TERMINAL_20261019_CONTRACTS.json',import.meta.url),'utf8')).tools;
test('actual full 191-tool candidate catalog changes only redundant insert source hints',async()=>{
 let native=0;const service=createService({connected:false,state:{},call(){native++;throw Error('NO_NATIVE_CALL_ALLOWED');}});
 const mcp=createMcp(service),client=new Client({name:'candidate-catalog-test',version:'1'});const[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
 try{
  const tools=(await client.listTools()).tools;assert.equal(tools.length,191);assert.equal(new Set(tools.map(t=>t.name)).size,191);
  const ajv=new AjvJsonSchemaValidator();for(const t of tools)assert.equal(typeof ajv.getValidator(t.inputSchema),'function');
  const actual=tools.find(t=>t.name==='bitwig_insert_device'),expected=old.find(t=>t.name===actual.name);
  assert.equal(actual.inputSchema.properties.source.type,'object');assert.equal(actual.inputSchema.properties.source.properties.path.type,'string');assert.deepEqual(actual.inputSchema.properties.source.oneOf,expected.inputSchema.properties.source.oneOf);
  actual.inputSchema.properties.source=expected.inputSchema.properties.source;
  // Compare exactly the JSON wire contract; the in-memory SDK also includes
  // undefined optional fields which JSON transport correctly omits.
  for(const tool of tools)assert.ok(isDeepStrictEqual(JSON.parse(JSON.stringify(tool)),old.find(t=>t.name===tool.name)),'UNCHANGED_WIRE_CONTRACT_REQUIRED '+tool.name);
  const bad=await client.callTool({name:'bitwig_insert_device',arguments:{track:{id:'own'},source:'{"kind":"file","path":"x"}',expectedDeviceName:'Polysynth',confirm:true}});
  assert.equal(bad.isError,true);assert.equal(bad.structuredContent.executed,false);assert.equal(bad.structuredContent.error.code,'INVALID_ARGUMENTS');assert.equal(native,0);
 }finally{await client.close();await mcp.close();}
});
