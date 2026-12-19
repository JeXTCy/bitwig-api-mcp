import{readFile,writeFile}from'node:fs/promises';import assert from'node:assert/strict';
const put=async(p,text)=>writeFile(p,text,{flag:'wx'}),get=p=>readFile(p,'utf8');
let capture=await get('scripts/capture-selection-primary-archive-20261014.ps1');capture=capture.replace('SELECTION_PRIMARY_READBACK_BASELINE_20261014.json','SELECTION_INVALIDATION_BASELINE_20261014.json').replaceAll('SELECTION_PRIMARY_READBACK_ARCHIVE','SELECTION_INVALIDATION_ARCHIVE').replaceAll('SELECTION_PRIMARY_READBACK_ARCHIVE_CAPTURED','SELECTION_INVALIDATION_ARCHIVE_CAPTURED');await put('scripts/capture-selection-invalidation-archive-20261014.ps1',capture);
let verify=await get('scripts/verify-selection-primary-development-20261014.mjs');
const substitutions=[
 ['docs/COLOR_RGB255_DEVELOPMENT_SNAPSHOT_20261014.json','docs/SELECTION_PRIMARY_READBACK_DEVELOPMENT_SNAPSHOT_20261014.json'],
 ['docs/SELECTION_PRIMARY_READBACK_BASELINE_20261014.json','docs/SELECTION_INVALIDATION_BASELINE_20261014.json'],
 ['docs/SELECTION_PRIMARY_READBACK_ARCHIVE_ENTRIES_20261014.json','docs/SELECTION_INVALIDATION_ARCHIVE_ENTRIES_20261014.json'],
 ['sourceFiles.length+1,374','sourceFiles.length+1,375'],
 ["['src/selection.mjs','extension/src/main/java/de/jextcy/bitwigmcp/SelectionWindow.java','extension/src/test/java/de/jextcy/bitwigmcp/SelectionWindowTest.java']","['extension/src/main/java/de/jextcy/bitwigmcp/SelectionScopes.java','extension/src/main/java/de/jextcy/bitwigmcp/SelectionWindow.java']"],
 ["['extension/src/test/java/de/jextcy/bitwigmcp/SelectionPrimaryReadbackTest.java']","['extension/src/test/java/de/jextcy/bitwigmcp/SelectionInvalidationEvidenceTest.java']"],
 ['SelectionWindow(?:\\$','(?:SelectionWindow|SelectionScopes)(?:\\$'],
 ['logs/selection-primary-readback-build-final-20261014.log','logs/selection-invalidation-build-final-20261014.log'],
 ['SelectionPrimaryReadbackTest PASS checks=57','SelectionInvalidationEvidenceTest PASS checks=72'],
 ['javaNames.length,132','javaNames.length,133'],
 ["[...old.javaTestClassNames,'SelectionPrimaryReadbackTest']","[...old.javaTestClassNames,'SelectionInvalidationEvidenceTest']"],
 ['javaTestClasses:132','javaTestClasses:133'],['sourceFilesPlusLock:374','sourceFilesPlusLock:375'],
 ['docs/SELECTION_PRIMARY_READBACK_DEVELOPMENT_SNAPSHOT_20261014.json\'),JSON.stringify','docs/SELECTION_INVALIDATION_DEVELOPMENT_SNAPSHOT_20261014.json\'),JSON.stringify'],
 ['SELECTION_PRIMARY_','SELECTION_INVALIDATION_']
];
for(const[a,b]of substitutions){assert.ok(verify.includes(a),'Missing verifier substitution: '+a);verify=verify.replaceAll(a,b);}
// The old input must remain the last accepted primary build, not the new output.
verify=verify.replace("local('docs/SELECTION_INVALIDATION_READBACK_DEVELOPMENT_SNAPSHOT_20261014.json')","local('docs/SELECTION_PRIMARY_READBACK_DEVELOPMENT_SNAPSHOT_20261014.json')");
assert.ok(verify.includes("local('docs/SELECTION_PRIMARY_READBACK_DEVELOPMENT_SNAPSHOT_20261014.json')"));assert.ok(verify.includes("join(root,'docs/SELECTION_INVALIDATION_DEVELOPMENT_SNAPSHOT_20261014.json')"));
await put('scripts/verify-selection-invalidation-development-20261014.mjs',verify);
let install=await get('scripts/install-selection-primary-20261014.ps1');install=install.replaceAll('SELECTION_PRIMARY_READBACK_DEVELOPMENT_SNAPSHOT','SELECTION_INVALIDATION_DEVELOPMENT_SNAPSHOT').replaceAll('SELECTION_PRIMARY_READBACK_BASELINE','SELECTION_INVALIDATION_BASELINE').replaceAll('SELECTION_PRIMARY_PREINSTALL_PROJECT','NATIVE_SELECTION_PRIMARY_TEST_PRESERVATION').replaceAll('SELECTION_PRIMARY_INSTALLATION','SELECTION_INVALIDATION_INSTALLATION').replaceAll('OWNED_TEST_FILES_PRESERVED_HOST_RELOAD_BOUNDARY','OWNED_TEST_FILES_PRESERVED_NATIVE_SELECTION_CYCLE_CLOSED').replaceAll("'SELECTION_PRIMARY_","'SELECTION_INVALIDATION_").replace('javaTestClasses -ne 132','javaTestClasses -ne 133').replaceAll('e9e359e79d3376faa9317dcf48207d6c0c23939690e4605c4bd48ccc6b943d0c','c38eecdba37b17bbea21aaf150e4a0c708770069691d0f93c56c534ddf8facb5').replaceAll('BBC-Rückfall','2b4024-Rückfall');
await put('scripts/install-selection-invalidation-20261014.ps1',install);
console.log('SELECTION_INVALIDATION_ROOT_CYCLE_HELPERS_PREPARED');
