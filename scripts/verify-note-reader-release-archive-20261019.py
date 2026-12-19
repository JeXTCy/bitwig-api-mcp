"""File-only source/JAR payload comparison. No DAW/process/network actions."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile
import json
import sys
from datetime import datetime, timezone

root=Path(__file__).resolve().parent.parent
assert sys.argv[1:] in ([],['--final'])
final=bool(sys.argv[1:])
work=root/'builds/note-reader-integration-workspace-20261019'
base=root/'builds/project-save-integration-workspace-20261019'
def digest(path): return sha256(Path(path).read_bytes()).hexdigest()
info=json.loads((work/'build-info.json').read_text(encoding='utf-8'))
prior=json.loads((root/'docs/PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json').read_text(encoding='utf-8'))
assert digest(prior['archive'])==prior['archiveSha256']
archive=work/'dist/Bitwig-API-MCP.bwextension'
def payload(path):
    with ZipFile(path) as z:
        names=[e.filename for e in z.infolist()]
        assert len(names)==len(set(names)), 'duplicate archive names'
        assert all(not n.startswith(('/', '\\')) and '..' not in n.replace('\\','/').split('/') for n in names)
        return {e.filename:z.read(e) for e in z.infolist() if not e.is_dir()}
old=payload(prior['archive']);new=payload(archive)
added=sorted(set(new)-set(old));removed=sorted(set(old)-set(new));changed=sorted(n for n in set(old)&set(new) if old[n]!=new[n])
assert not added and not removed,(added,removed)
allowed={'build-info.json','de/jextcy/bitwigmcp/NoteGridScopes.class','de/jextcy/bitwigmcp/NoteGridScopes$Cell.class','de/jextcy/bitwigmcp/NoteGridScopes$Frame.class','de/jextcy/bitwigmcp/NoteGridScopes$Readback.class'}
assert set(changed)<=allowed,changed
assert 'build-info.json' in changed and 'de/jextcy/bitwigmcp/NoteGridScopes$Readback.class' in changed
assert json.loads(new['build-info.json'])==info
assert not any('NoteReadFailureTest' in n or 'NoteReadTerminalScopeTest' in n or n.startswith('com/bitwig/') for n in new)
assert b'bindingScopeUnconfirmed' in new['de/jextcy/bitwigmcp/NoteGridScopes$Readback.class']
def production(basepath):
    return {p.relative_to(basepath).as_posix():digest(p) for folder in ['src','extension/src/main'] for p in (basepath/folder).rglob('*') if p.is_file()}
pold=production(base);pnew=production(work)
assert pold.keys()==pnew.keys()
production_changes=sorted(k for k in pold if pold[k]!=pnew[k])
expected_changes=['extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java']
if final: expected_changes.append('src/note-window-export.mjs')
assert production_changes==expected_changes,production_changes
runtime=json.loads((work/'docs/note-reader-test-runtime.json').read_text(encoding='utf-8'))
classpaths=runtime['classpath'].split(';')
for p in classpaths[:2]:
    assert Path(p).is_dir() and Path(p).resolve().is_relative_to((work/'build').resolve())
compiled=Path(classpaths[1])/'de/jextcy/bitwigmcp/NoteGridScopes$Readback.class'
assert compiled.read_bytes()==new['de/jextcy/bitwigmcp/NoteGridScopes$Readback.class']
reused=0
if final:
    first=payload(root/'builds/note-reader-first-attempt-20261019-de73b6ffb063/Bitwig-API-MCP.bwextension')
    for name in new:
        if name.endswith('.class'):
            assert first[name]==new[name],name
            reused+=1
report={'timestamp':datetime.now(timezone.utc).isoformat(),'status':'NOTE_READER_SOURCE_AND_COMPILED_ARCHIVE_PAYLOAD_VERIFIED','candidateBuildId':info['buildId'],'baselineBuildId':prior['candidateBuildId'],'archive':str(archive),'archiveSha256':digest(archive),'archiveBytes':archive.stat().st_size,'classFiles':sum(n.endswith('.class') for n in new),'unchangedClassesFromFirstAttempt':reused,'addedArchiveEntries':added,'removedArchiveEntries':removed,'changedArchiveEntries':changed,'productionSourceChanges':production_changes,'compiledReadbackMatchesArchive':True,'testRuntimeUsesOwnNewCompiledDirectories':True,'testClassesNotPackaged':True,'noBitwigImplementationClassesPackaged':True,'nativeCalls':0,'installed':False,'nativeVerified':False,'fullGoalComplete':False}
out=root/('docs/NOTE_READER_RELEASE_FINAL_ARCHIVE_VERIFIED_20261019.json' if final else 'docs/NOTE_READER_RELEASE_ARCHIVE_VERIFIED_20261019.json')
with out.open('x',encoding='utf-8') as f: json.dump(report,f,indent=2);f.write('\n')
print(json.dumps(report))
