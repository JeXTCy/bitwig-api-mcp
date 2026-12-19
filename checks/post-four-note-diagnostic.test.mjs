import test from 'node:test';import assert from 'node:assert/strict';
import {createSharedReadChannel} from '../drafts/launcher-four-note-post-runtime-20261021/runtime/shared-read-channel.mjs';
import {safeFailureCode} from '../drafts/launcher-four-note-post-runtime-20261021/execution/failure-code.mjs';
test('unlisted uppercase exception text is not a public failure code',()=>assert.equal(safeFailureCode(new Error('SYNTHETIC_PRIVATE_TOKEN'),'UNCONFIRMED'),'UNCONFIRMED'));
test('listed failure code remains available without leaking stack data',()=>assert.equal(safeFailureCode(new Error('SHARED_READ_CHANNEL_HELD_OR_CLOSED'),'UNCONFIRMED'),'SHARED_READ_CHANNEL_HELD_OR_CLOSED'));
test('missing exception message maps to fixed fallback',()=>assert.equal(safeFailureCode({},'UNCONFIRMED'),'UNCONFIRMED'));
test('first read-channel failure retains fixed safe classes without message, stack or credentials',async()=>{
 const owner=createSharedReadChannel();const error=new Error('EXPLICIT_SYNTHETIC_SECRET token=OFFLINE_TOKEN timeout');error.name='SYNTHETIC_SECRET_NAME';owner.fail(error);
 const status=owner.status();assert.equal(status.held,true);assert.equal(status.failure.category,'TIMEOUT_OR_ABORT');assert.equal(status.failure.errorClass,'UnknownError');assert.equal(status.failure.event,'EXPLICIT_HOLD');assert.ok(Number.isFinite(Date.parse(status.failure.observedAt)));assert.equal(JSON.stringify(status).includes('SECRET'),false);assert.equal(JSON.stringify(status).includes('OFFLINE_TOKEN'),false);await owner.closeLocal();
});
test('later failure and mutated status snapshot cannot replace the first diagnostic',async()=>{
 const owner=createSharedReadChannel();owner.fail(new TypeError('fetch failed'));const first=owner.status().failure;assert.equal(first.errorClass,'TypeError');assert.equal(first.category,'TRANSPORT_FAILURE');owner.status().failure.category='MUTATED';owner.fail(new Error('timeout'));assert.deepEqual(owner.status().failure,first);await owner.closeLocal();assert.deepEqual(owner.status().failure,first);
});
test('actual initialization failure records a safe fetch reason and never reconnects',async()=>{
 const owner=createSharedReadChannel();let attempts=0;const lease=owner.acquire({fetchImpl:async()=>{attempts++;throw new TypeError('fetch failed SYNTHETIC_PRIVATE_PAYLOAD');},onError:()=>{}});
 await assert.rejects(lease.client.connect());assert.equal(owner.status().failure.event,'FETCH_FAILURE');assert.equal(owner.status().failure.lease,1);assert.equal(owner.status().failure.category,'TRANSPORT_FAILURE');assert.equal(JSON.stringify(owner.status()).includes('PRIVATE'),false);await assert.rejects(lease.client.connect());assert.equal(attempts,1);lease.release({completed:false});await owner.closeLocal();
});
