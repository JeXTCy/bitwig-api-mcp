import test from 'node:test';import assert from 'node:assert/strict';
import {durationGrowthProbeArguments} from '../scripts/duration-growth-probe-plan-20261018.mjs';
const scope={project:'Own TEST',projectRootId:'root',buildId:'a'.repeat(64),extensionInstanceId:'ee25e5b5-d636-481e-95b6-40add4d6ef20'};
for(const duration of [.25,.5])test('growth diagnostic safely plans from '+duration+' despite negative seed0',()=>{
 const n={channel:0,step:0,pitch:60,state:'NoteOn',duration,velocity:.5,pressure:0},base={expectedScope:scope,cursor:'selection',context:'bound',channel:0,notes:[{step:0,pitch:60,expectedCurrent:n}],confirm:true};
 const {args,plan}=durationGrowthProbeArguments(base,n);assert.ok(args.seed>0);assert.ok(args.durationSpreadBeats<=32);assert.equal(args.velocitySpread,0);assert.ok(Math.abs(plan[0].changes.duration-.625)<1e-10);assert.deepEqual(durationGrowthProbeArguments(base,n),{args,plan});
});
