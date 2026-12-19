"""Compare all archive entries against a frozen baseline without loading Java."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
assert len(sys.argv) == 3, 'Prepared proof and fresh output proof required.'
prepared_path, output_path = (root / arg for arg in sys.argv[1:])
prepared = json.loads(prepared_path.read_text(encoding='utf-8-sig'))
assert not output_path.exists(), 'Existing archive evidence must not be overwritten.'
digest = lambda data: hashlib.sha256(data).hexdigest()
current = Path(prepared['archive'])
baseline = Path(prepared['baselineArchive'])
assert digest(current.read_bytes()) == prepared['archiveSha256']
assert digest(baseline.read_bytes()) == prepared['baselineArchiveSha256']
with zipfile.ZipFile(current) as a, zipfile.ZipFile(baseline) as b:
    names = [n.filename for n in a.infolist() if not n.is_dir()]
    old = [n.filename for n in b.infolist() if not n.is_dir()]
    assert len(names) == len(set(names)) and len(old) == len(set(old))
    assert set(names) == set(old)
    changed = sorted(n for n in names if a.read(n) != b.read(n))
    assert changed == ['build-info.json']
    classes = [n for n in names if n.endswith('.class')]
    assert len(classes) == len(prepared['reusedClasses']) == 501
result = {'status': 'EVERY_ARCHIVE_ENTRY_COMPARED_ONLY_BUILD_INFO_CHANGED',
          'candidateBuildId': prepared['candidateBuildId'], 'nonDirectoryEntries': len(names),
          'classEntries': len(classes), 'changedEntries': changed,
          'archiveSha256': prepared['archiveSha256'], 'nativeVerified': False}
with output_path.open('x', encoding='utf-8') as out:
    out.write(json.dumps(result, indent=2) + '\n')
print(json.dumps(result))
