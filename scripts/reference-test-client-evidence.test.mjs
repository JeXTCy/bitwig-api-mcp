import test from 'node:test';
import assert from 'node:assert/strict';
import {TestClient} from '../research/beat-twin/tests/TestClient.js';

// Diagnose the actual reference helper without creating a transport or contacting Bitwig.
for(const payload of ['"OK"','OK']){
  test('reference TestClient discards isError for '+(payload.startsWith('"')?'JSON':'plain text')+' content',async()=>{
    const helper=new TestClient();
    helper.client={callTool:async()=>({isError:true,content:[{type:'text',text:payload}]})};
    assert.equal(await helper.callTool('synthetic-error-only',{}),'OK');
    assert.equal(helper.transport,null);
  });
}
