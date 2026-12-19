import assert from 'node:assert/strict';
import {explicitObjectUnion} from '../src/explicit-object-union.mjs';

// Decorate real upstream discovery only. No execution response is synthesized.
export function explicitDeviceCatalog(payload){
 const out=structuredClone(payload);
 assert.ok(Array.isArray(out.result?.tools),'REAL_TOOLS_LIST_RESULT_REQUIRED');
 const matches=out.result.tools.filter(t=>t.name==='bitwig_insert_device');
 assert.equal(matches.length,1);
 const schema=matches[0].inputSchema.properties.source;
 assert.ok(schema.oneOf?.every(v=>v.type==='object'));
 matches[0].inputSchema.properties.source=explicitObjectUnion(schema);
 return out;
}
export function explicitDeviceDiscoveryBody(body,contentType){
 if(contentType.includes('application/json'))return JSON.stringify(explicitDeviceCatalog(JSON.parse(body)));
 assert.ok(contentType.includes('text/event-stream'),'KNOWN_MCP_RESPONSE_FORMAT_REQUIRED');
 let count=0;
 const result=body.replace(/^data: (.+)$/gm,(_,line)=>{count++;return 'data: '+JSON.stringify(explicitDeviceCatalog(JSON.parse(line)));});
 assert.equal(count,1,'ONE_UPSTREAM_DISCOVERY_EVENT_REQUIRED');
 return result;
}
