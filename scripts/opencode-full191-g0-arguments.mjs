import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';

export function parseFull191G0Arguments(argv, defaults) {
  assert.ok(Array.isArray(argv), 'FULL191_G0_ARGUMENTS_REQUIRED');
  assert.ok(defaults && typeof defaults === 'object', 'FULL191_G0_ARGUMENT_DEFAULTS_REQUIRED');

  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      authorization: { type: 'string' },
      'candidate-metadata': { type: 'string' },
      'installed-archive': { type: 'string' },
      'project-name': { type: 'string' },
      capture: { type: 'boolean' }
    }
  });

  assert.equal(positionals.length, 0, 'FULL191_G0_POSITIONALS_NOT_ALLOWED');
  assert.ok(typeof values.authorization === 'string' && values.authorization.length > 0,
    'FULL191_G0_AUTHORIZATION_REQUIRED');
  assert.equal(values.capture, true, 'FULL191_G0_EXPLICIT_CAPTURE_FLAG_REQUIRED');

  const projectName = values['project-name'] ?? defaults.projectName;
  assert.ok(typeof projectName === 'string' && projectName.length >= 1 && projectName.length <= 256,
    'FULL191_G0_PROJECT_NAME_INVALID');

  for (const key of ['candidateMetadataPath', 'installedArchivePath']) {
    assert.ok(typeof defaults[key] === 'string' && defaults[key].length > 0,
      `FULL191_G0_DEFAULT_${key.toUpperCase()}_REQUIRED`);
  }

  return Object.freeze({
    authorizationPath: resolve(values.authorization),
    candidateMetadataPath: resolve(values['candidate-metadata'] ?? defaults.candidateMetadataPath),
    installedArchivePath: resolve(values['installed-archive'] ?? defaults.installedArchivePath),
    projectName
  });
}
