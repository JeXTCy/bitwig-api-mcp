import test from'node:test';import assert from'node:assert/strict';import{z}from'zod';
import{McpServer}from'@modelcontextprotocol/sdk/server/mcp.js';import{Client}from'@modelcontextprotocol/sdk/client/index.js';import{InMemoryTransport}from'@modelcontextprotocol/sdk/inMemory.js';
import{publishObjectUnionFields}from'../src/model-object-schema.mjs';
const source=z.discriminatedUnion('kind',[z.object({kind:z.literal('file'),path:z.string()}).strict(),z.object({kind:z.literal('vst2'),id:z.number().int()}).strict()]);
test('Zod metadata retains object-union validation and original schema object',()=>{
 const shape={source,confirm:z.literal(true)},published=publishObjectUnionFields(shape,['source']);
 const a=z.object(shape),b=z.object(published);assert.notEqual(published.source,source);
 for(const value of [{kind:'file',path:'C:/Own.bwdevice'},{kind:'vst2',id:42},'{}',{kind:'file'},{kind:'vst2',id:'42'},{kind:'file',path:'x',extra:1}])assert.equal(a.safeParse({source:value,confirm:true}).success,b.safeParse({source:value,confirm:true}).success);
 assert.equal(z.toJSONSchema(source).type,undefined);
 const original=z.toJSONSchema(source),actual=z.toJSONSchema(published.source);assert.deepEqual(actual.oneOf,original.oneOf);assert.equal(actual.type,'object');assert.equal(actual.properties.path.type,'string');
});
test('actual MCP SDK advertises source as object and still rejects a JSON string before handler',async()=>{
 let entered=0;const server=new McpServer({name:'schema-regression',version:'1'}),client=new Client({name:'schema-client',version:'1'});
 server.registerTool('insert',{inputSchema:publishObjectUnionFields({source},['source'])},async()=>{entered++;return{content:[]};});
 const[a,b]=InMemoryTransport.createLinkedPair();await server.connect(a);await client.connect(b);
 try{const catalog=await client.listTools();assert.equal(catalog.tools[0].inputSchema.properties.source.type,'object');
  const bad=await client.callTool({name:'insert',arguments:{source:'{"kind":"file","path":"x"}'}});assert.equal(bad.isError,true);assert.equal(entered,0);
  const good=await client.callTool({name:'insert',arguments:{source:{kind:'file',path:'x'}}});assert.notEqual(good.isError,true);assert.equal(entered,1);
 }finally{await client.close();await server.close();}
});
