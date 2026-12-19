"""Read installed official API documentation; never contacts Bitwig."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from lxml import html

root = Path(__file__).resolve().parent.parent
api = Path('C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api')
interfaces = ['Application', 'Project', 'Arranger', 'Track', 'InsertionPoint', 'ControllerHost', 'Clip', 'ClipLauncherSlot', 'ClipLauncherSlotBank', 'Transport']
sources = []
for name in interfaces:
    path = api / (name + '.html')
    data = path.read_bytes()
    doc = html.fromstring(data)
    methods = []
    for section in doc.xpath('//section[contains(concat(" ",normalize-space(@class)," ")," detail ")]'):
        signatures = section.xpath('.//*[contains(concat(" ",normalize-space(@class)," ")," member-signature ")]')
        if not signatures:
            continue
        signature = ' '.join(' '.join(signatures[0].itertext()).split())
        methods.append({'id': section.get('id'), 'signature': signature,
                        'documentation': ' '.join(' '.join(section.itertext()).split())})
    sources.append({'interface': name, 'path': str(path), 'sha256': hashlib.sha256(data).hexdigest(),
                    'bytes': len(data), 'declaredMembers': methods})
by_name = {s['interface']: s for s in sources}
assert not any('save' in m['signature'].lower() for n in ['Application', 'Project'] for m in by_name[n]['declaredMembers'])
assert any(m['id'] == 'isModified()' for m in by_name['Project']['declaredMembers'])
assert any(m['id'] == 'createArrangerCursorClip(int,int)' for m in by_name['ControllerHost']['declaredMembers'])
result = {'timestamp': datetime.now(timezone.utc).isoformat(), 'status': 'INSTALLED_OFFICIAL_API25_MEMBERS_READ_OFFLINE',
          'sources': sources, 'scope': 'Declared members of these ten installed interfaces only; not a proof of absence in every API/interface or future Bitwig version.',
          'findings': {'directSaveMethodOnApplicationOrProjectFound': False,
                       'projectModifiedIndicatorFound': True, 'arrangerCursorFactoryFound': True,
                       'beatAddressedArrangerClipCreationOnReviewedInterfacesFound': False,
                       'actionCatalogMustBeReadFreshNatively': True},
          'nativeCalls': 0, 'nativeVerified': False, 'fullGoalComplete': False}
target = root / 'docs/MUSIC_MVP_DIRECT_NATIVE_API_EVIDENCE_20261018.json'
with target.open('x', encoding='utf-8') as out:
    out.write(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'status': result['status'], 'interfaces': len(sources), 'nativeCalls': 0}))
