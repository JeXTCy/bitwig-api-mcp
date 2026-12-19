import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeOpenCodeErrorEvent } from '../src/opencode-model-error-metadata.mjs';
import { safeG0ErrorCode } from '../src/opencode-g0-error-metadata.mjs';

test('ignores non-error OpenCode events', () => {
  assert.equal(summarizeOpenCodeErrorEvent({ type: 'text', text: 'hello' }), null);
});

test('keeps only a safe provider error type and numeric HTTP status', () => {
  const summary = summarizeOpenCodeErrorEvent({
    type: 'error',
    error: {
      type: 'FreeTierError',
      message: 'Bearer sk-secret-value must never be persisted',
      status: 403
    }
  });
  assert.deepEqual(summary, { type: 'FreeTierError', httpStatus: 403 });
  assert.equal(Object.hasOwn(summary, 'message'), false);
  assert.equal(JSON.stringify(summary).includes('sk-secret-value'), false);
});

test('finds status in a bounded nested error envelope', () => {
  const summary = summarizeOpenCodeErrorEvent({
    type: 'error',
    error: { name: 'APIError', data: { response: { statusCode: 503, message: 'private' } } }
  });
  assert.deepEqual(summary, { type: 'APIError', httpStatus: 503 });
});

test('rejects sensitive labels and invalid status values', () => {
  const summary = summarizeOpenCodeErrorEvent({
    type: 'error',
    error: { type: 'sk_secret_value', status: '403' }
  });
  assert.deepEqual(summary, { type: 'unclassified', httpStatus: null });
});

test('extracts only a fixed G0 gate code from a PowerShell error stream', () => {
  const result = safeG0ErrorCode({
    message: 'Command failed with a private path and opaque content',
    stderr: 'Exception: FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS\nprivate detail'
  });
  assert.equal(result, 'FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS');
  assert.equal(result.includes('private'), false);
});

test('does not expose arbitrary process errors as G0 metadata', () => {
  assert.equal(safeG0ErrorCode({ message: 'Bearer secret value', stderr: 'private path' }), 'FULL191_G0_CAPTURE_FAILED');
  assert.equal(safeG0ErrorCode({ message: 'AssertionError [ERR_ASSERTION]: FULL191_G0_INSTALLED_ARCHIVE_MISSING' }), 'FULL191_G0_INSTALLED_ARCHIVE_MISSING');
});
