$ErrorActionPreference='Stop'
$taskRoot=(Get-Location).Path
$taskProof=Get-Content docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json -Raw | ConvertFrom-Json
$taskDir=Join-Path $taskRoot 'builds/b89-scene-read-fix-prestart-20261016'
$taskArchiveBackup=Join-Path $taskDir 'Bitwig-API-MCP.bwextension'
if((Get-FileHash -LiteralPath $taskProof.archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'B89 archive changed before backup'}
if((Get-FileHash -LiteralPath $taskProof.installed.path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Installed fallback changed'}
foreach($taskProtected in $taskProof.protectedFiles){if((Get-FileHash -LiteralPath $taskProtected.path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskProtected.sha256){throw 'Protected release or foreign extension changed'}}
$taskBytes=[IO.File]::ReadAllBytes($taskProof.archive);$taskStream=[IO.File]::Open($taskArchiveBackup,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$taskStream.Write($taskBytes,0,$taskBytes.Length)}finally{$taskStream.Dispose()}
if((Get-FileHash -LiteralPath $taskArchiveBackup -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Fallback backup mismatch'}
$taskOutput=Join-Path $taskRoot 'checks/scene-read-fix-full-build-20261016'
if(Test-Path -LiteralPath $taskOutput){throw 'Build output already exists; never start a duplicate build'}
New-Item -ItemType Directory -Path $taskOutput | Out-Null
$taskLog=Join-Path $taskOutput 'full-build.log'
$taskStarted=(Get-Date).ToUniversalTime().ToString('o')
$taskExit=0
try{& (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/build.ps1') *> $taskLog}catch{$taskExit=1;[IO.File]::AppendAllText($taskLog,([Environment]::NewLine+'BUILD_WRAPPER_ERROR: '+$_.Exception.Message))}
$taskReceipt=[ordered]@{startedAt=$taskStarted;finishedAt=(Get-Date).ToUniversalTime().ToString('o');status=if($taskExit -eq 0){'SCENE_READ_FIX_FULL_BUILD_PASSED'}else{'SCENE_READ_FIX_FULL_BUILD_FAILED'};exitCode=$taskExit;fullBuildAttemptsThisWave=1;log=$taskLog;logSha256=(Get-FileHash -LiteralPath $taskLog -Algorithm SHA256).Hash.ToLowerInvariant();fallbackArchive=$taskArchiveBackup;fallbackSha256=$taskProof.archiveSha256;installationPerformed=$false;nativeScopeResumed=$false;nativeBitwigVerified=$false}
$taskReceiptPath=Join-Path $taskRoot 'docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json'
$taskBytes=[Text.Encoding]::UTF8.GetBytes(($taskReceipt | ConvertTo-Json -Depth 5));$taskStream=[IO.File]::Open($taskReceiptPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$taskStream.Write($taskBytes,0,$taskBytes.Length)}finally{$taskStream.Dispose()}
[pscustomobject]$taskReceipt | ConvertTo-Json -Depth 5 -Compress
Get-Content -LiteralPath $taskLog -Tail 12
exit $taskExit
