$ErrorActionPreference='Stop'
$typeEvidenceRoot=Split-Path $PSScriptRoot -Parent
$typeEvidenceDev=Join-Path $typeEvidenceRoot 'release-candidates/note-preflight-evidence-20261010'
$typeEvidenceJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10'
$typeEvidenceCp='C:\Program Files\Bitwig Studio\bin\bitwig.jar;C:\Program Files\Bitwig Studio\bin\libs.jar;C:\Program Files\Bitwig Studio\bin'
$typeEvidenceMain=Join-Path $typeEvidenceDev ('build/type-evidence-main-'+[guid]::NewGuid().ToString('N'))
$typeEvidenceTests=Join-Path $typeEvidenceDev ('build/type-evidence-test-'+[guid]::NewGuid().ToString('N'))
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
 & (Join-Path $typeEvidenceJdk 'bin/java.exe') -cp $typeEvidenceFullCp de.jextcy.bitwigmcp.DeviceTypeEvidenceTest 'docs/device-type-evidence-fixtures.json'
 if($LASTEXITCODE){throw 'DeviceTypeEvidenceTest fehlgeschlagen'}
 & (Join-Path $typeEvidenceJdk 'bin/java.exe') -cp $typeEvidenceFullCp de.jextcy.bitwigmcp.DeviceBankPresenceTest 'docs/device-bank-presence-fixtures.json'
 if($LASTEXITCODE){throw 'DeviceBankPresenceTest fehlgeschlagen'}
 & (Join-Path $typeEvidenceJdk 'bin/java.exe') -cp $typeEvidenceFullCp de.jextcy.bitwigmcp.DeviceBankGetterFreshnessTest 'docs/device-bank-getter-freshness-fixtures.json'
 if($LASTEXITCODE){throw 'DeviceBankGetterFreshnessTest fehlgeschlagen'}
 & (Join-Path $typeEvidenceJdk 'bin/java.exe') -cp $typeEvidenceFullCp de.jextcy.bitwigmcp.DeviceBankWindowTest 'docs/device-bank-window-runtime.json' 'docs/device-bank-window-fixtures.json'
 if($LASTEXITCODE){throw 'DeviceBankWindowTest fehlgeschlagen'}
 & node --test --test-concurrency=2 test/device-type-evidence.test.mjs test/device-bank-presence.test.mjs test/device-bank-getter-freshness.test.mjs test/device-bank-window-http.test.mjs
 if($LASTEXITCODE){throw 'Gezielte Node/HTTP-Tests fehlgeschlagen'}
}finally{Pop-Location}
