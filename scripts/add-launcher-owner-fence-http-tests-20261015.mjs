import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const file='release-candidates/note-preflight-evidence-20261010/test/launcher-inventory-paging-http.test.mjs';let s=await readFile(file,'utf8');
function replace(a,b){assert.equal(s.split(a).length,2,a);s=s.replace(a,b);}
replace("['none','unknown','rootABA','empty']","['none','ownerFence','unknown','rootABA','empty']");
replace("const native=await dispatcher(fault==='empty'),first=await native.send(","const native=await dispatcher(fault==='empty');if(fault==='ownerFence')await native.send({op:'fixtureControl',fault:'rootABA'});const first=await native.send(");
replace("if(fault==='none'){","if(['none','ownerFence'].includes(fault)){");
replace("const scene=await native.send({op:'launcherWindow',kind:'scenes',project:'Fixture',projectRootId:'root-a'}),slot=await native.send({op:'launcherWindow',kind:'clips',trackPath:'tracks.0',trackId:'root1',project:'Fixture',projectRootId:'root-a'});","const mode=fault==='ownerFence'?{valueFreshness:'stableGetters'}:{};const scene=await native.send({op:'launcherWindow',...mode,kind:'scenes',project:'Fixture',projectRootId:'root-a'}),slot=await native.send({op:'launcherWindow',...mode,kind:'clips',trackPath:'tracks.0',trackId:'root1',project:'Fixture',projectRootId:'root-a'});");
replace("['none','empty'].includes(fault)?0:1","['none','ownerFence','empty'].includes(fault)?0:1");
await writeFile(file,s);console.log('TWO_PRODUCTION_SDK_HTTP_PRE_SCOPE_OWNER_FENCE_CASES_ADDED');
