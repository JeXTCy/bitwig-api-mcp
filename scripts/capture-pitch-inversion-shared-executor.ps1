$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskPath=Join-Path $taskDev 'src\note-onset-edits.mjs'
$taskParent=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\METER_BINDING_DEVELOPMENT_SNAPSHOT_20261013.json') -Raw | ConvertFrom-Json
$taskOld=@($taskParent.sourceFiles | Where-Object {$_.path -eq $taskPath})
if($taskOld.Count -ne 1){throw 'Genau ein originaler Shared-Executor-Sourcebeleg erforderlich'}
$taskBuild=Get-Content -LiteralPath (Join-Path $taskDev 'build-info.json') -Raw | ConvertFrom-Json
[ordered]@{status='PITCH_INVERSION_SHARED_EXECUTOR_POWERSHELL_HASH_CAPTURED';timestamp=[DateTime]::UtcNow.ToString('o');sourcePath=$taskPath;baselineBuildId=$taskParent.buildId;baselineSourceSha256=$taskOld[0].sha256;buildId=$taskBuild.buildId;sourceSha256=(Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant();intentionalExtension='Relative key reflection via existing guarded moveStep executor; original quantize/swing/humanize contracts and regression scenarios retained.';nativeBitwigVerified=$false}|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\PITCH_INVERSION_SHARED_EXECUTOR_20261013.json') -Encoding utf8
Write-Output 'PITCH_INVERSION_SHARED_EXECUTOR_POWERSHELL_HASH_CAPTURED'
