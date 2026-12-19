$ErrorActionPreference='Stop'
$taskRoot=(Get-Location).Path
$taskRuntime=Get-Content -LiteralPath 'release-candidates/note-preflight-evidence-20261010/docs/color-rgb255-runtime.json' -Raw | ConvertFrom-Json
$taskProof=Get-Content -LiteralPath 'docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json' -Raw | ConvertFrom-Json
$taskParts=$taskRuntime.classpath.Split(';')
$taskProduction=@($taskParts | Where-Object {$_ -match '[\\/]build[\\/]classes-'})
$taskTests=@($taskParts | Where-Object {$_ -match '[\\/]build[\\/]test-'})
if($taskProduction.Count -ne 1 -or $taskTests.Count -ne 1){throw 'Ambiguous verified classpath'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskProof.archive)
$taskClassProof=@()
try{
 foreach($taskName in @('SelectionWindow','SelectionCallbackRefresh','SelectionCallbackRefresh$Ticket','SelectionScopes','TrackBankWindow','TrackBankWindow$Operation')){
  $taskEntryName='de/jextcy/bitwigmcp/'+$taskName+'.class'
  if(Test-Path -LiteralPath (Join-Path $taskTests[0] $taskEntryName)){throw 'Test directory shadows production class'}
  $taskEntry=$taskZip.GetEntry($taskEntryName)
  if($null -eq $taskEntry){throw 'Production archive class absent'}
  $taskStream=$taskEntry.Open()
  try{$taskHasher=[Security.Cryptography.SHA256]::Create();try{$taskArchiveHash=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskHasher.Dispose()}}finally{$taskStream.Dispose()}
  $taskClassHash=(Get-FileHash -LiteralPath (Join-Path $taskProduction[0] $taskEntryName) -Algorithm SHA256).Hash.ToLowerInvariant()
  if($taskClassHash -ne $taskArchiveHash){throw 'Production class differs from B89 archive'}
  $taskClassProof += [ordered]@{name=$taskName;sha256=$taskClassHash;archiveMatched=$true}
 }
}finally{$taskZip.Dispose()}
$taskDir=Join-Path $taskRoot 'checks/b89-selection-stop-offline-20261016'
if(Test-Path -LiteralPath $taskDir){throw 'Exclusive regression directory exists; inspect previous run'}
New-Item -ItemType Directory -Path $taskDir | Out-Null
$taskJavaReport=Join-Path $taskRoot 'docs/B89_SELECTION_CALLBACK_OFFLINE_REGRESSION_20261016.json'
if(Test-Path -LiteralPath $taskJavaReport){throw 'Regression report exists'}
& $taskRuntime.java -classpath $taskRuntime.classpath de.jextcy.bitwigmcp.SelectionCallbackRefreshTest $taskJavaReport
if($LASTEXITCODE -ne 0){throw 'Selection callback Java regression failed'}
$taskHttpLog=Join-Path $taskDir 'sdk-http-regression.log'
Push-Location 'release-candidates/note-preflight-evidence-20261010'
try{& node --test --test-reporter=spec test/selection-callback-refresh-http.test.mjs test/selection-window-http.test.mjs test/selection-primary-http.test.mjs *> $taskHttpLog;$taskHttpExit=$LASTEXITCODE}finally{Pop-Location}
if($taskHttpExit -ne 0){Get-Content -LiteralPath $taskHttpLog -Tail 16;throw 'Selection SDK/HTTP regression failed'}
$taskJava=Get-Content -LiteralPath $taskJavaReport -Raw | ConvertFrom-Json
$taskReceipt=[ordered]@{timestamp=(Get-Date).ToUniversalTime().ToString('o');status='EXISTING_SELECTION_STOP_GUARDS_OFFLINE_REGRESSION_PASS';productionBuild=$taskProof.buildId;matchedProductionClasses=$taskClassProof;javaChecks=$taskJava.checks;javaReport=$taskJavaReport;javaReportSha256=(Get-FileHash -LiteralPath $taskJavaReport -Algorithm SHA256).Hash.ToLowerInvariant();sdkHttpExit=$taskHttpExit;sdkHttpLog=$taskHttpLog;sdkHttpLogSha256=(Get-FileHash -LiteralPath $taskHttpLog -Algorithm SHA256).Hash.ToLowerInvariant();newBitwigCalls=0;fullBuildStarted=$false;productSourcesChanged=$false;nativeScopeResumed=$false;nativeObserverExceptionCauseProven=$false;productFixClaimed=$false}
$taskReceiptPath=Join-Path $taskRoot 'docs/B89_SELECTION_STOP_OFFLINE_READBACK_20261016.json'
$taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReceipt | ConvertTo-Json -Depth 7));$taskStream=[IO.File]::Open($taskReceiptPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$taskStream.Write($taskBytes,0,$taskBytes.Length)}finally{$taskStream.Dispose()}
[pscustomobject]$taskReceipt | Select-Object status,javaChecks,sdkHttpExit,newBitwigCalls,fullBuildStarted,productFixClaimed | ConvertTo-Json -Compress
Get-Content -LiteralPath $taskHttpLog -Tail 8
