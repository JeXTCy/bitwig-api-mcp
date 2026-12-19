"""Freeze only a terminal passing scope-handoff wave; never install or launch."""
from pathlib import Path
import datetime
import hashlib
import json
import re
import shutil
import zipfile

root = Path(__file__).resolve().parent.parent
dev = root / 'release-candidates/note-preflight-evidence-20261010'
load = lambda path: json.loads(path.read_text(encoding='utf-8-sig'))
digest = lambda data: hashlib.sha256(data).hexdigest()
final_path = root / 'docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json'
assert not final_path.exists(), 'Do not overwrite a frozen result.'
prepared_path = root / 'docs/SCOPE_HANDOFF_PACKAGE_PREPARED_20261018.json'
p = load(prepared_path)
selection_path = root / 'docs/SCOPE_HANDOFF_VALIDATION_RUN_SELECTION_20261018.json'
selection = load(selection_path)
prefix = selection['evidencePrefix']
assert prefix == 'SCOPE_HANDOFF_RESUMED_20261018'
status = load(root / ('docs/' + prefix + '_VALIDATION_STATUS.json'))
assert status['status'] == 'COMPLETE_PASS'
for key in ['exitCode', 'syntaxExitCode', 'nodeTestsExitCode', 'sourceIdentityExitCode']:
    assert status[key] == 0, key
log_path = root / ('docs/' + prefix + '_FULL_NODE.log')
log_bytes = log_path.read_bytes()
log = log_bytes.decode('utf-8-sig')
counts = {}
for key in ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']:
    match = re.search(r'ℹ ' + key + r' (\d+)', log)
    assert match, key
    counts[key] = int(match[1])
assert counts == {'tests': 3943, 'pass': 3943, 'fail': 0,
                  'cancelled': 0, 'skipped': 0, 'todo': 0}
syntax = load(root / ('docs/' + prefix + '_SYNTAX.log'))
assert syntax['status'] == 'CANDIDATE_SYNTAX_PASS' and syntax['modules'] == 486
identity = load(root / ('docs/' + prefix + '_SOURCE_IDENTITY.log'))
assert identity['status'] == 'SOURCE_HASH_PASS'
assert identity['sourceHash'] == p['candidateBuildId']
assert identity['filesPlusDependencyLock'] == p['sourceFilesPlusDependencyLock'] == 409
for source in p['sourceTree']:
    assert digest(Path(source['path']).read_bytes()) == source['sha256'], source['path']
regression = Path(p['newNodeRegression']['path'])
assert digest(regression.read_bytes()) == p['newNodeRegression']['sha256']
regression_names = re.findall(r"test\('([^']+)'", regression.read_text(encoding='utf-8'))
assert len(regression_names) == 9
for name in regression_names:
    assert re.search(r'^✔ ' + re.escape(name) + r' \(', log, re.M), name

archive = Path(p['archive'])
assert digest(archive.read_bytes()) == p['archiveSha256']
archive_audit = load(root / 'docs/SCOPE_HANDOFF_ARCHIVE_VERIFIED_20261018.json')
assert archive_audit['changedEntries'] == ['build-info.json']
assert archive_audit['classEntries'] == 501
with zipfile.ZipFile(archive) as current, zipfile.ZipFile(p['baselineArchive']) as previous:
    current_names = [item.filename for item in current.infolist() if not item.is_dir()]
    previous_names = [item.filename for item in previous.infolist() if not item.is_dir()]
    assert set(current_names) == set(previous_names)
    assert sorted(name for name in current_names
                  if current.read(name) != previous.read(name)) == ['build-info.json']
    for item in p['reusedClasses']:
        assert digest(current.read(item['entry'])) == item['sha256']
        assert digest((Path(p['stage']) / item['entry']).read_bytes()) == item['sha256']
assert len(p['reusedClasses']) == 501
contracts_path = root / 'docs/SCOPE_HANDOFF_20261018_CONTRACTS.json'
contracts = load(contracts_path)
matrix_path = root / contracts['matrix']
matrix = load(matrix_path)
assert contracts['candidateBuildId'] == p['candidateBuildId']
assert contracts['toolCount'] == len(contracts['tools']) == 191
assert digest(matrix_path.read_bytes()) == contracts['matrixSha256']
assert len(matrix['entries']) == 191
assert sum(len(row['variants']) for row in matrix['entries']) == 1228
assert all(row['buildId'] == p['candidateBuildId'] and row['status'] == 'NOT_TESTED'
           and row['nativeEvidence'] == [] for row in matrix['entries'])
host = load(root / 'docs/SCOPE_HANDOFF_20261018_HOST_EVIDENCE.json')
assert host['candidateBuildId'] == p['candidateBuildId']
assert host['bridgeCalls'] == host['nativeCalls'] == 0
assert host['actualSdkToolCalls'] == 6

baseline_root = Path(p['baselineFrozen']['path'])
baseline_bytes = (baseline_root / 'MANIFEST.json').read_bytes()
assert digest(baseline_bytes) == p['baselineFrozen']['manifestSha256']
baseline = json.loads(baseline_bytes)
for item in baseline['files']:
    assert digest((baseline_root / item['path']).read_bytes()) == item['sha256']
frozen = root / 'builds' / ('scope-handoff-candidate-20261018-' + p['candidateBuildId'][:12])
frozen.mkdir()
files = []
def save(source, relative):
    target = (frozen / relative).resolve()
    assert target.is_relative_to(frozen.resolve())
    target.parent.mkdir(parents=True, exist_ok=True)
    data = source.read_bytes()
    shutil.copyfile(source, target)
    assert digest(target.read_bytes()) == digest(data)
    files.append({'path': relative, 'sha256': digest(data), 'bytes': len(data)})

for item in baseline['files']:
    path = item['path'].replace('\\', '/')
    if path.startswith('source/'):
        save(dev / path[7:], path)
save(regression, 'source/test/batch-inventory-inheritance.test.mjs')
save(archive, 'Bitwig-API-MCP.bwextension')
evidence = ['SCOPE_HANDOFF_PACKAGE_PREPARED_20261018.json',
            'SCOPE_HANDOFF_ARCHIVE_VERIFIED_20261018.json',
            'SCOPE_HANDOFF_20261018_CONTRACTS.json', 'SCOPE_HANDOFF_20261018_TOOL_VARIANT_PLAN.json',
            'SCOPE_HANDOFF_20261018_HOST_EVIDENCE.json',
            'DEVICE_INSERTION_SCOPE_HANDOFF_BASELINE_20261018.json']
evidence += [prefix + suffix for suffix in ['_VALIDATION_STATUS.json', '_FULL_NODE.log',
                                          '_SYNTAX.log', '_SOURCE_IDENTITY.log']]
evidence += ['SCOPE_HANDOFF_INTERRUPTED_RUN_AUDIT_20261018.json',
             'SCOPE_HANDOFF_VALIDATION_RUN_SELECTION_20261018.json',
             'SCOPE_HANDOFF_TARGETED_SUMMARY_20261018.json']
for name in evidence:
    save(root / 'docs' / name, 'evidence/' + name)
for name in ['prepare-scope-handoff-node-package-20261018.py',
             'finalize-scope-handoff-node-candidate-20261018.py',
             'probe-device-insertion-scope-handoff-20261018.mjs',
             'collect-direct-music-host-evidence-20261018.mjs',
             'validate-node-only-candidate.ps1', 'compare-node-only-archive.py']:
    save(root / 'scripts' / name, 'verification/scripts/' + name)
assert len({item['path'] for item in files}) == len(files)
manifest = {'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'candidateBuildId': p['candidateBuildId'], 'archiveSha256': p['archiveSha256'],
            'files': files, 'sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse': True,
            'validationMethod': 'SINGLE_FULL_NODE_PASS_WITH_EXACTLY_REUSED_97DF_JAVA_BYTES',
            'installed': False, 'nativeVerified': False}
manifest_text = json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'
(frozen / 'MANIFEST.json').write_text(manifest_text, encoding='utf-8', newline='\n')
assert digest((frozen / 'MANIFEST.json').read_bytes()) == digest(manifest_text.encode())
result = {'timestamp': manifest['timestamp'], 'status': 'SCOPE_HANDOFF_FULL_NODE_SOURCE_ARCHIVE_CONTRACTS_OFFLINE_VERIFIED',
          'candidateBuildId': p['candidateBuildId'], 'archiveSha256': p['archiveSha256'],
          'archiveBytes': p['archiveBytes'], 'sourceTree': p['sourceTree'],
          'sourceFilesPlusDependencyLock': 409, 'syntaxModules': 486, 'nodeTests': counts,
          'fullNodeValidation': status, 'fullNodeLogSha256': digest(log_bytes),
          'newRegressionNamesConfirmedInFullRun': regression_names,
          'newProductTests': 9, 'javaCompilationPerformed': False,
          'productionJavaCompilationPerformed': False, 'reusedClassCount': 501,
          'inheritedJavaBuildId': p['inheritedJavaBuildId'],
          'inheritedExplicitJavaTestMainCommands': p['inheritedExplicitJavaTestMainCommands'],
          'inheritedFixtureLoopJavaTestMainCommands': p['inheritedFixtureLoopJavaTestMainCommands'],
          'inheritedAllJavaTestMainCommands': p['inheritedAllJavaTestMainCommands'],
          'inheritedJavaTestsNotRerunAsDirectBuildCommands': True,
          'archiveAudit': archive_audit, 'toolCount': 191,
          'toolContractsSha256': contracts['toolContractsSha256'],
          'matrix': contracts['matrix'], 'finiteVariantCount': 1228,
          'counts': {'NOT_TESTED': 191, 'PASS_PARTIAL': 0, 'FAIL_CONFIRMED': 0}, 'passFull': 0,
          'frozen': {'path': str(frozen), 'files': len(files), 'manifestSha256': digest(manifest_text.encode()),
                     'candidateBuildId': p['candidateBuildId'], 'archiveSha256': p['archiveSha256'],
                     'installed': False, 'nativeVerified': False},
          'preservedBaseline': p['baselineFrozen'], 'userDecision': 'CONDITIONAL_NATIVE_RELEASE_PENDING_READY_CONFIRMATION',
          'nativeCalls': 0, 'installed': False, 'nativeLoaded': False, 'nativeVerified': False,
          'fullGoalComplete': False, 'secondBrainSynced': False}
with final_path.open('x', encoding='utf-8') as stream:
    stream.write(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({key: result[key] for key in ['status', 'candidateBuildId', 'nodeTests', 'frozen']}))
