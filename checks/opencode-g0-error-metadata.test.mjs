import assert from 'node:assert/strict';
import test from 'node:test';
import { safeG0ErrorCode } from '../src/opencode-g0-error-metadata.mjs';

test('returns a direct safe G0 code', () => {
  assert.equal(safeG0ErrorCode({ message: 'FULL191_G0_HOST_VERSION_MISMATCH' }), 'FULL191_G0_HOST_VERSION_MISMATCH');
});

test('extracts only exact known PowerShell and assertion wrappers', () => {
  assert.equal(safeG0ErrorCode({ stderr: 'Exception: FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS' }),
    'FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS');
  assert.equal(safeG0ErrorCode({ message: 'AssertionError [ERR_ASSERTION]: FULL191_G0_INSTALLED_ARCHIVE_MISSING' }),
    'FULL191_G0_INSTALLED_ARCHIVE_MISSING');
});

test('rejects known wrappers containing extra or arbitrary error text', () => {
  assert.equal(safeG0ErrorCode({ stderr: 'Exception: private detail FULL191_G0_HOST_VERSION_MISMATCH' }),
    'FULL191_G0_CAPTURE_FAILED');
  assert.equal(safeG0ErrorCode({ message: 'AssertionError [ERR_ASSERTION]: private FULL191_G0_INSTALLED_ARCHIVE_MISSING' }),
    'FULL191_G0_CAPTURE_FAILED');
});

test('prefers the standalone PowerShell error code over codes embedded in the command line', () => {
  assert.equal(safeG0ErrorCode({
    message: "Command failed: powershell.exe -Command if($n -ne 1){throw 'FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS'}",
    stderr: 'FULL191_G0_PROCESS_PATH_MISMATCH\r\nAt line:1 char:739\r\n'
  }), 'FULL191_G0_PROCESS_PATH_MISMATCH');
});

test('does not extract codes embedded only in command text', () => {
  assert.equal(safeG0ErrorCode({ message: "Command failed: powershell.exe -Command throw 'FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS'" }), 'FULL191_G0_CAPTURE_FAILED');
});
