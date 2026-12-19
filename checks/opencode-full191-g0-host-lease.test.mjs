import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FULL191_G0_HELD_HOST_LEASES,
  isFull191G0HeldHostLease,
  powershellFull191G0HeldHostLeaseGuard
} from '../scripts/opencode-full191-g0-host-lease.mjs';

test('blocks the exact historically held PID and process-start lease', () => {
  assert.equal(isFull191G0HeldHostLease(FULL191_G0_HELD_HOST_LEASES[0]), true);
});

test('does not block a later process that reuses the historical PID', () => {
  assert.equal(isFull191G0HeldHostLease({
    pid: 48512,
    processStartedAt: '2026-10-24T16:00:00.0000000Z'
  }), false);
});

test('does not block another process with the same start time', () => {
  assert.equal(isFull191G0HeldHostLease({
    pid: 48513,
    processStartedAt: '2026-10-23T19:40:20.2066292Z'
  }), false);
});

test('emits a PowerShell pre-contact guard for the exact held lease', () => {
  assert.equal(
    powershellFull191G0HeldHostLeaseGuard(),
    "if(@('48512|2026-10-23T19:40:20.2066292Z') -contains ($pidValue.ToString()+'|'+$processStartedAt)){throw 'FULL191_G0_HELD_HOST_FORBIDDEN'}"
  );
});
