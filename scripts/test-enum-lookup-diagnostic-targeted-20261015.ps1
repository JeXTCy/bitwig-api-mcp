$ErrorActionPreference='Stop'
$typeEvidenceRoot=Split-Path $PSScriptRoot -Parent
$typeEvidenceDev=Join-Path $typeEvidenceRoot 'release-candidates/note-preflight-evidence-20261010'
$typeEvidenceJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10'
$typeEvidenceCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$typeEvidenceMain=Join-Path $typeEvidenceDev ('build/launcher-getter-main-'+[guid]::NewGuid().ToString('N'))
$typeEvidenceTests=Join-Path $typeEvidenceDev ('build/launcher-getter-test-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $typeEvidenceMain,$typeEvidenceTests|Out-Null
$typeEvidenceMainSources=@(Get-ChildItem -LiteralPath (Join-Path $typeEvidenceDev 'extension/src/main') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
$typeEvidenceTestSources=@(Get-ChildItem -LiteralPath (Join-Path $typeEvidenceDev 'extension/src/test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
& (Join-Path $typeEvidenceJdk 'bin/javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $typeEvidenceCp -d $typeEvidenceMain $typeEvidenceMainSources
if($LASTEXITCODE){throw 'Gezielter Main-Build fehlgeschlagen'}
& (Join-Path $typeEvidenceJdk 'bin/javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath ($typeEvidenceMain+';'+$typeEvidenceCp) -d $typeEvidenceTests $typeEvidenceTestSources
if($LASTEXITCODE){throw 'Gezielter Test-Build fehlgeschlagen'}
$typeEvidenceFullCp=$typeEvidenceTests+';'+$typeEvidenceMain+';'+$typeEvidenceCp
Push-Location $typeEvidenceDev
try{
 foreach($launcherTargetCase in @(
  @('DeviceExactEnumTest','docs/device-exact-enum-fixtures.json'),
  @('EnumLookupDiagnosticTest','docs/enum-lookup-diagnostic-fixtures.json'),
  @('DeviceTypeEvidenceTest','docs/device-type-evidence-fixtures.json'),
  @('DeviceBankPresenceTest','docs/device-bank-presence-fixtures.json'),
  @('DeviceBankGetterFreshnessTest','docs/device-bank-getter-freshness-fixtures.json'),
  @('DeviceBankWindowTest','docs/device-bank-window-runtime.json','docs/device-bank-window-fixtures.json'),
  @('LauncherWindowTest','docs/launcher-window-fixtures.json','docs/launcher-window-service-inputs.json'),
  @('LauncherGetterFreshnessTest','docs/launcher-getter-freshness-fixtures.json'),
  @('LauncherInventoryPagingTest','docs/launcher-inventory-paging-runtime.json'),
  @('ClipSlotPagingTest','docs/clip-slot-paging-runtime.json'),
  @('NoteBindingTransitionTest','docs/note-binding-transition-fixtures.json')
 )){
  $launcherTargetName=$launcherTargetCase[0]
  $launcherTargetArguments=@($launcherTargetCase|Select-Object -Skip 1)
  & (Join-Path $typeEvidenceJdk 'bin/java.exe') -cp $typeEvidenceFullCp ('de.jextcy.bitwigmcp.'+$launcherTargetName) @launcherTargetArguments
  if($LASTEXITCODE){throw ('Gezielter Java-Test fehlgeschlagen: '+$launcherTargetName)}
 }
 & node --test --test-concurrency=3 test/enum-lookup-diagnostic.test.mjs test/device-exact-enum.test.mjs test/device-type-evidence.test.mjs test/device-bank-presence.test.mjs test/device-bank-getter-freshness.test.mjs test/device-bank-window-http.test.mjs test/launcher-getter-freshness.test.mjs test/launcher-window.test.mjs test/launcher-window-http.test.mjs test/launcher-inventory-paging-http.test.mjs test/clip-target-scope.test.mjs test/clip-slot-paging-http.test.mjs test/launcher-file-http.test.mjs test/note-binding-transition-http.test.mjs test/launcher.test.mjs
 if($LASTEXITCODE){throw 'Gezielte Launcher-/Clip-/SDK-Tests fehlgeschlagen'}
}finally{Pop-Location}
