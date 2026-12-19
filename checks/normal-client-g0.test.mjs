// Fresh actual25-read SDK/HTTP/handler G0; API/UI/authority are explicit mocks.
import test from 'node:test';import assert from 'node:assert/strict';
import {normalG0Fixture,collectNormalG0Fixture} from './normal-client-g0-fixture.mjs';
import {fourNoteServiceFixture} from './normal-client-service-fixture.mjs';
import {startNormalClientSurfaces} from '../drafts/opencode-normal-client-runtime-20261021/execution/server-surfaces.mjs';
test('fresh normal-runtime G0 collects25 actual protected service reads and durably replays them against the mock native journal',async()=>{const g=await normalG0Fixture(),f=await fourNoteServiceFixture();let surfaces;try{surfaces=await startNormalClientSurfaces({service:f.service,preStartGate:async()=>true,port:0});const out=await collectNormalG0Fixture(g,f,surfaces);assert.equal(out.result.held,false);assert.equal(surfaces.status().trustedSessions,1);assert.equal(surfaces.status().modelInstalled,false);}finally{await surfaces?.close();await f.close();}});
