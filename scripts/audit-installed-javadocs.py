"""Record every installed official type/member; never equate it with runtime support."""
import json, pathlib, hashlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
skill = pathlib.Path(r'C:\Users\JeXTCy-Razer\.codex\skills\bitwig-api-snapshots')
sys.path.insert(0, str(skill / 'scripts'))
import javadoc_lookup
catalog = json.loads((skill / 'references/installed-api-catalog.json').read_text(encoding='utf-8'))
api_root = pathlib.Path(r'C:\Program Files\Bitwig Studio\resources\doc\control-surface\api')
local = json.loads((root / 'release-candidates/note-preflight-evidence-20261010/docs/api-inventory.json').read_text(encoding='utf-8'))
by_type = {}
for m in local['methods']:
    by_type.setdefault(m['type'], []).append(m)
types = []
for t in catalog['types']:
    path = api_root / t['path']
    assert path.is_file(), path
    methods = by_type.get(t['fqcn'], [])
    types.append({**t, 'installedPageSha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                  'members': [m for m in catalog['members'] if m['fq_owner'] == t['fqcn']],
                  'localReflectedDeclarations': len(methods),
                  'runtimeBinding': 'UNKNOWN_REQUIRES_CONNECTED_HANDLE_DISCOVERY',
                  'liveVerified': False})
report = {'date': '2026-10-11', 'bitwigVersion': local['bitwigInstalledVersion'], 'api': 25,
          'officialSource': str(api_root), 'allTypes': len(types), 'allMembers': len(catalog['members']),
          'packages': catalog['packages'], 'newApi': catalog['new_api'], 'deprecated': catalog['deprecated'],
          'localInventoryDeclarationRows': local['methodCount'],
          'scope': 'complete_installed_documentation_index_with_type_page_hashes_not_live_binding_or_method_execution', 'types': types}
(root / 'docs/INSTALLED_API_AUDIT.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'types': len(types), 'members': len(catalog['members']), 'declarationRows': local['methodCount'], 'liveVerified': False}))
