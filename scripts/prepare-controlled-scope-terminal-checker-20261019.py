"""Generate exact read-only candidate checks only after terminal freeze proof."""
from pathlib import Path
import hashlib
import json
import re

root=Path(__file__).resolve().parent.parent
final=root/'docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json'
proof=json.loads(final.read_text(encoding='utf-8-sig'))
assert proof['fullNodeValidation']['status']=='COMPLETE_PASS'
assert proof['nodeTests']=={'tests':3952,'pass':3952,'fail':0,'cancelled':0,'skipped':0,'todo':0}
target=root/'scripts/check-controlled-native-candidate-20261019.mjs'
assert not target.exists(),'New exact checker already exists; inspect before replacing.'
source=(root/'scripts/check-controlled-native-candidate-20261018.mjs').read_text(encoding='utf-8-sig')
replacements={
 '1a3315ab5a0fd30ffe952ddf36749f911531604ab37196775f475db39a1d4e56':proof['candidateBuildId'],
 '975e127ab6fdb9ed9dd39054d6cf31c0585133406ab981814b6db8991d379610':proof['archiveSha256'],
 'builds/scope-handoff-candidate-20261018-1a3315ab5a0f':'builds/'+Path(proof['frozen']['path']).name,
 'docs/SCOPE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json':'docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json',
 '19e3ec82655e64a8403234255f182042818de11a436d1081852fead0b9020455':hashlib.sha256(final.read_bytes()).hexdigest(),
 'docs/SCOPE_HANDOFF_RESUMED_20261018_FULL_NODE.log':'docs/SCOPE_TERMINAL_20261019_FULL_NODE.log',
 'test/batch-inventory-inheritance.test.mjs':'test/inventory-scope-terminal-inheritance.test.mjs',
 '3943':'3952','1378309':str(proof['archiveBytes']),
}
for before,after in replacements.items():
 assert before in source,before
 source=source.replace(before,after)
source=re.sub(r'\b793\b',str(proof['frozen']['files']),source)
target.write_text(source,encoding='utf-8',newline='\n')
print(json.dumps({'status':'READ_ONLY_EXACT_CHECKER_CREATED_NOT_EXECUTED','script':str(target),'fullOfflineProofSha256':hashlib.sha256(final.read_bytes()).hexdigest(),'grantsNativePermission':False}))
