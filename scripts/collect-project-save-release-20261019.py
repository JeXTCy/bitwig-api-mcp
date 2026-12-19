"""Seal the separately built candidate from actual file/test/archive evidence.
No application, process, network, installation or native RPC operations.
"""
from pathlib import Path
import hashlib
import json
import re
import zipfile
from datetime import datetime, timezone

root = Path(__file__).resolve().parent.parent
work = root / 'builds/project-save-integration-workspace-20261019'
load = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda data: hashlib.sha256(data).hexdigest()
file_sha = lambda p: sha(p.read_bytes())
info = load(work / 'build-info.json')
log_path = root / 'docs/PROJECT_SAVE_RELEASE_FULL_BUILD_20261019.log'
log = log_path.read_text(encoding='utf-8-sig')
assert not re.search(r'^not ok |^(?:#|ℹ) fail [1-9]|^✖', log, re.M), 'Full build has test failures'
tests = [int(x) for x in re.findall(r'^(?:#|ℹ) tests (\d+)', log, re.M)]
passes = [int(x) for x in re.findall(r'^(?:#|ℹ) pass (\d+)', log, re.M)]
assert len(tests) == len(passes) == 1 and tests == passes
assert tests[0] >= 3966 and re.search(r'^(?:#|ℹ) fail 0$', log, re.M)
assert 'ProjectSaveObservationTest PASS cases=42 checks=138' in log
assert 'ProjectSaveDispatcherTest PASS cases=14 checks=78' in log
syntax = [json.loads(x) for x in log.splitlines() if x.startswith('{') and 'CANDIDATE_SYNTAX_PASS' in x]
assert len(syntax) == 1
source = load(work / 'docs/SOURCE_VERIFICATION.json')
assert source['status'] == 'SOURCE_HASH_PASS' and source['sourceHash'] == info['buildId']
archive = work / 'dist/Bitwig-API-MCP.bwextension'
baseline = root / 'builds/scope-terminal-candidate-20261019-cc53b711f479/Bitwig-API-MCP.bwextension'
with zipfile.ZipFile(archive) as new, zipfile.ZipFile(baseline) as old:
    names = [n.filename for n in new.infolist() if not n.is_dir()]
    assert len(names) == len(set(names))
    assert json.loads(new.read('build-info.json')) == info
    assert new.read('api-inventory.json') == (work / 'docs/api-inventory.json').read_bytes()
    assert new.read('binding-plan.json') == (work / 'extension/binding-plan.json').read_bytes()
    assert new.read('GSON_LICENSE.txt') == old.read('GSON_LICENSE.txt')
    assert new.read('META-INF/services/com.bitwig.extension.ExtensionDefinition').strip() == b'de.jextcy.bitwigmcp.Definition'
    classes = [n for n in names if n.endswith('.class')]
    for name in classes:
        data = new.read(name)
        assert data[:4] == b'\xca\xfe\xba\xbe'
        assert int.from_bytes(data[6:8], 'big') <= 65, name
        assert not name.endswith('Test.class'), name
    old_names = set(old.namelist())
    added = [n for n in names if n not in old_names]
    changed = [n for n in names if n in old_names and new.read(n) != old.read(n)]
    for name in ['de/jextcy/bitwigmcp/ProjectSaveDispatcher.class', 'de/jextcy/bitwigmcp/ProjectSaveObservation.class']:
        assert name in names
    archive_entries = [{'entry': n, 'sha256': sha(new.read(n)), 'bytes': len(new.read(n))} for n in sorted(names)]

runtime = load(work / 'docs/project-save-test-runtime.json')
assert runtime['buildId'] == info['buildId']
fixtures = Path(runtime['fixtureDirectory'])
component, dispatcher = load(fixtures / 'component.json'), load(fixtures / 'dispatcher.json')
assert component['cases'] == 42 and component['checks'] == 138
assert dispatcher['cases'] == 14 and dispatcher['checks'] == 78
assert dispatcher['positiveConversation']['saveRequest']['expectedScope']['buildId'] == info['buildId']
for part in runtime['classpath'].split(';')[:2]:
    assert Path(part).resolve().is_relative_to(work.resolve()) and Path(part).is_dir()

files = []
for folder in ['src', 'extension', 'scripts', 'test', 'docs', 'dist']:
    for path in sorted((work / folder).rglob('*')):
        if path.is_file():
            assert not path.is_symlink()
            files.append({'path': path.relative_to(work).as_posix(), 'sha256': file_sha(path), 'bytes': path.stat().st_size})
for name in ['build-info.json', 'package.json', 'package-lock.json', 'build.ps1', 'build-offline-save.ps1']:
    p = work / name
    files.append({'path': name, 'sha256': file_sha(p), 'bytes': p.stat().st_size})
assert len(files) == len({f['path'] for f in files})
manifest = {'timestamp': datetime.now(timezone.utc).isoformat(), 'status': 'SEPARATE_FULL_OFFLINE_CANDIDATE_BUILT_TESTED_SOURCE_ARCHIVE_SEALED',
            'buildId': info['buildId'], 'archiveSha256': file_sha(archive), 'files': files,
            'dependencies': 'Existing exact project node_modules junction, excluded from snapshot; package-lock preserved',
            'generatedCompiledTestDirectoriesNeedRebuildBeforeStandaloneTests': True,
            'defaultTools': 191, 'optionalExperimentalTools': 1, 'installed': False, 'nativeVerified': False, 'fullGoalComplete': False}
manifest_path = work / 'MANIFEST.json'
if manifest_path.exists():
    previous = load(manifest_path)
    assert previous['files'] == manifest['files'] and previous['buildId'] == info['buildId']
    manifest = previous  # Preserve the already sealed manifest bytes/time.
else:
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
build_script = (work / 'build-offline-save.ps1').read_text(encoding='utf-8-sig')
direct_tests = set(re.findall(r'de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)\b', build_script))
loop = re.search(r'\$taskFixtureFiles=@\{([^}]+)\}', build_script).group(1)
loop_tests = set(re.findall(r'(\w+Test)=', loop))
assert len(loop_tests) == 14
for name in loop_tests:
    assert name in log, 'Missing executed fixture loop report: ' + name
java_commands = sorted(direct_tests | loop_tests)
assert len(java_commands) == 150
report = {'timestamp': manifest['timestamp'], 'status': manifest['status'], 'path': str(work), 'candidateBuildId': info['buildId'],
          'archive': str(archive), 'archiveSha256': manifest['archiveSha256'], 'archiveBytes': archive.stat().st_size,
          'manifest': str(manifest_path), 'manifestSha256': file_sha(manifest_path), 'frozenFiles': len(files),
          'sourceVerification': source, 'syntaxModules': syntax[0]['modules'],
          'nodeTests': tests[0], 'nodePass': passes[0], 'nodeFail': 0, 'newAssignedSaveHttpCasesIncluded': 14,
          'javaTestMainClassesExecutedByFullBuild': len(java_commands), 'javaTestMainClasses': java_commands,
          'javaExplicitTestMainClasses': len(direct_tests), 'javaFixtureLoopMainClasses': len(loop_tests), 'additionalApiInventoryToolMain': True,
          'saveDispatcherCases': 14, 'saveDispatcherAssertions': 78, 'saveComponentCases': 42, 'saveComponentAssertions': 138,
          'archiveClasses': len(classes), 'archiveEntries': archive_entries, 'addedArchiveEntries': added, 'changedArchiveEntries': changed,
          'testRuntimeUsesOwnNewCompiledDirectories': True, 'defaultTools': 191, 'optionalExperimentalSaveTool': 1,
          'newNativeCalls': 0, 'bitwigStarts': 0, 'nativeHostActions': 0, 'extensionSwaps': 0, 'installed': False,
          'mcpSaveVerified': False, 'realProjectContentVerified': False, 'reopenVerified': False,
          'heldNativeScopeResolved': False, 'fullGoalComplete': False,
          'buildLog': {'path': str(log_path), 'sha256': file_sha(log_path)}}
out = root / 'docs/PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json'
out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
for entry in files:
    assert file_sha(work / entry['path']) == entry['sha256'], entry['path']
print(json.dumps({k: report[k] for k in ['status', 'candidateBuildId', 'archiveSha256', 'frozenFiles', 'nodeTests', 'javaTestMainClassesExecutedByFullBuild', 'installed']}))
