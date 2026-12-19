import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const host='scripts/start-authorized-dual-cursor-host-20261016.mjs',hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const hook='import net from "node:net";net.Server.prototype.listen=function(){throw Error("LISTENER_FORBIDDEN")};globalThis.fetch=()=>{throw Error("NETWORK_FORBIDDEN")}';
function run(args){return spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(hook),host,...args],{encoding:'utf8',timeout:10000});}
test('host without explicit flag exits without listener or network',()=>{const r=run([]);assert.equal(r.status,2);assert.match(r.stderr,/NEW_HOST_AUTHORIZATION_FLAG_REQUIRED/);assert.doesNotMatch(r.stderr,/LISTENER_FORBIDDEN|NETWORK_FORBIDDEN/);});
test('actual seven-request authorization fails full-cost preflight before listener, journal or native access',()=>{
 const files=['docs/DUAL_CURSOR_NATIVE_BRIDGE_20261016.ndjson','docs/NATIVE_DUAL_CURSOR_G1_G2_G3_20261016.json','docs/ARM_PROBE_DUAL_CURSOR_GROUP_AUTHORIZATION_20261016.json','docs/ARM_PROBE_DUAL_CURSOR_G1_G2_G3_PLAN_20261016.json'],before=files.map(hash),r=run(['--start-once-with-explicit-new-authorization']);
 assert.equal(r.status,1);assert.match(r.stderr,/AT_LEAST_11_SETTER_REQUESTS_CAP_7/);assert.doesNotMatch(r.stderr,/LISTENER_FORBIDDEN|NETWORK_FORBIDDEN|EADDRINUSE/);assert.deepEqual(files.map(hash),before);
});
