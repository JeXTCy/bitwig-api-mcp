"""Package this Node-only fix using the exactly verified 97df Java bytes."""
from pathlib import Path
import datetime
import hashlib
import json
import subprocess
import uuid
import zipfile

root = Path(__file__).resolve().parent.parent
dev = root / 'release-candidates/note-preflight-evidence-20261010'
output = root / 'docs/SCOPE_TERMINAL_PACKAGE_PREPARED_20261019.json'
assert not output.exists(), 'Inspect existing preparation; never overwrite/restart blindly.'
load = lambda path: json.loads(path.read_text(encoding='utf-8-sig'))
digest = lambda data: hashlib.sha256(data).hexdigest()
baseline = load(root / 'docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json')
frozen = Path(baseline['frozen']['path'])
manifest_bytes = (frozen / 'MANIFEST.json').read_bytes()
assert digest(manifest_bytes) == baseline['frozen']['manifestSha256']
manifest = json.loads(manifest_bytes)
for file in manifest['files']:
    path = (frozen / file['path']).resolve()
    assert path.is_relative_to(frozen.resolve())
    assert digest(path.read_bytes()) == file['sha256'], file['path']

allowed = {'src/inventory-scope.mjs'}
changed = []
for file in baseline['sourceTree']:
    path = Path(file['path'])
    assert path.resolve().is_relative_to(dev.resolve())
    if digest(path.read_bytes()) != file['sha256']:
        relative = path.relative_to(dev).as_posix()
        assert relative in allowed, relative
        changed.append(relative)
assert set(changed) == allowed
actual = {p for folder in ['src', 'extension'] for p in (dev / folder).rglob('*')
          if p.is_file() and p.suffix in ['.mjs', '.java', '.json']}
actual.add(dev / 'package-lock.json')
assert actual == {Path(file['path']) for file in baseline['sourceTree']}
archive_baseline = frozen / 'Bitwig-API-MCP.bwextension'
assert digest(archive_baseline.read_bytes()) == baseline['archiveSha256']
archive_audit = baseline['archiveAudit']
if isinstance(archive_audit, str):
    archive_audit = load(root / archive_audit)
old_class_root = Path(load(root / 'docs/SCOPE_HANDOFF_PACKAGE_PREPARED_20261018.json')['stage'])
runtime_metadata = []
for path in (dev / 'docs').glob('*-runtime.json'):
    entry = load(path)
    if not isinstance(entry.get('classpath'), str):
        continue
    parts = entry['classpath'].split(';')
    if str(old_class_root) in parts:
        assert parts.count(str(old_class_root)) == 1
        runtime_metadata.append((path, entry))
assert len(runtime_metadata) == 36, 'Unexpected runtime metadata; inspect before modifying.'
archive = dev / 'dist/Bitwig-API-MCP.bwextension'
assert archive.resolve().is_relative_to(dev.resolve()) and not archive.is_symlink()
assert digest(archive.read_bytes()) == baseline['archiveSha256']

build_run = subprocess.run([r'C:\Program Files\nodejs\node.exe', 'scripts/build-info.mjs'],
                           cwd=dev, capture_output=True, text=True, check=True)
info = json.loads(build_run.stdout)
assert info['buildId'] != baseline['candidateBuildId']
stage = dev / 'build' / ('scope-terminal-' + info['buildId'][:12] + '-' + uuid.uuid4().hex[:8])
stage.mkdir()
classes = []
with zipfile.ZipFile(archive_baseline) as old:
    names = [x.filename for x in old.infolist() if not x.is_dir()]
    assert len(names) == len(set(names)) == 507
    for name in names:
        target = (stage / name).resolve()
        assert target.is_relative_to(stage.resolve())
        data = old.read(name)
        if name.endswith('.class'):
            assert digest((old_class_root / name).read_bytes()) == digest(data), name
            classes.append({'entry': name, 'sha256': digest(data)})
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
assert len(classes) == 501
for entry, source in [('api-inventory.json', 'docs/api-inventory.json'),
                      ('binding-plan.json', 'extension/binding-plan.json'),
                      ('GSON_LICENSE.txt', 'docs/GSON_LICENSE.txt')]:
    assert (stage / entry).read_bytes() == (dev / source).read_bytes(), entry
(stage / 'build-info.json').write_bytes((dev / 'build-info.json').read_bytes())
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED) as new:
    for name in names:
        new.write(stage / name, name)
with zipfile.ZipFile(archive) as new, zipfile.ZipFile(archive_baseline) as old:
    changed_entries = sorted(name for name in names if new.read(name) != old.read(name))
assert changed_entries == ['build-info.json']
for path, entry in runtime_metadata:
    entry['classpath'] = ';'.join(str(stage) if part == str(old_class_root) else part
                                  for part in entry['classpath'].split(';'))
    path.write_text(json.dumps(entry, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
source_tree = [{'path': item['path'], 'sha256': digest(Path(item['path']).read_bytes()),
                'bytes': Path(item['path']).stat().st_size} for item in baseline['sourceTree']]
regression = dev / 'test/inventory-scope-terminal-inheritance.test.mjs'
report = {'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat(),
          'status': 'NODE_ONLY_SCOPE_TERMINAL_PACKAGE_PREPARED_FULL_NODE_VALIDATION_PENDING',
          'candidateBuildId': info['buildId'], 'sourceTree': source_tree,
          'sourceFilesPlusDependencyLock': len(source_tree), 'changed': sorted(changed),
          'newNodeRegression': {'path': str(regression), 'sha256': digest(regression.read_bytes()),
                                'includedInLegacyProductDigest': False, 'mustFreezeSeparately': True},
          'baselineBuildId': baseline['candidateBuildId'], 'baselineFrozen': baseline['frozen'],
          'baselineArchive': str(archive_baseline), 'baselineArchiveSha256': baseline['archiveSha256'],
          'stage': str(stage), 'reusedClasses': classes, 'javaCompilationPerformed': False,
          'inheritedJavaBuildId': baseline['inheritedJavaBuildId'],
          'inheritedExplicitJavaTestMainCommands': baseline['inheritedExplicitJavaTestMainCommands'],
          'inheritedFixtureLoopJavaTestMainCommands': baseline['inheritedFixtureLoopJavaTestMainCommands'],
          'inheritedAllJavaTestMainCommands': baseline['inheritedAllJavaTestMainCommands'],
          'runtimeMetadataRebound': [str(path) for path, _ in runtime_metadata],
          'archive': str(archive), 'archiveSha256': digest(archive.read_bytes()),
          'archiveBytes': archive.stat().st_size, 'archiveChangedEntries': changed_entries,
          'fullNodeValidationPending': True, 'nativeCalls': 0, 'installed': False,
          'nativeVerified': False, 'fullGoalComplete': False}
with output.open('x', encoding='utf-8') as stream:
    stream.write(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({key: report[key] for key in ['status', 'candidateBuildId',
                 'sourceFilesPlusDependencyLock', 'archiveSha256', 'archiveChangedEntries']}))
