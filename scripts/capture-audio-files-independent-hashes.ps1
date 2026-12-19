$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskReceiptPath=Join-Path $taskRoot 'docs/AUDIO_FILES_INSTALLED_READBACK_20261013.json'
$taskReferencesPath=Join-Path $taskRoot 'docs/AUDIO_FILES_REFERENCES_20261013.json'
$taskReadback=Get-Content -LiteralPath $taskReceiptPath -Raw | ConvertFrom-Json
$taskReferences=Get-Content -LiteralPath $taskReferencesPath -Raw | ConvertFrom-Json
$taskChecks=@()
foreach($taskMode in $taskReadback.receipts){
 foreach($taskFile in $taskMode.results.inspected.file){
  $taskHash=(Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLowerInvariant()
  if($taskHash -ne $taskFile.sha256){throw 'Unabhängiger Audio-Dateihash stimmt nicht.'}
  $taskChecks+=[ordered]@{mode=$taskMode.mode;path=$taskFile.path;sha256=$taskHash;bytes=(Get-Item -LiteralPath $taskFile.path).Length}
 }
}
$taskProbeHash=(Get-FileHash -LiteralPath $taskReferences.ffprobe.path -Algorithm SHA256).Hash.ToLowerInvariant()
if($taskProbeHash -ne $taskReferences.ffprobe.sha256){throw 'Unabhängiger ffprobe-Programmhash stimmt nicht.'}
$taskChecks+=[ordered]@{mode='executable';path=$taskReferences.ffprobe.path;sha256=$taskProbeHash;bytes=(Get-Item -LiteralPath $taskReferences.ffprobe.path).Length}
[ordered]@{status='AUDIO_FILES_INDEPENDENT_POWERSHELL_HASH_PASS';timestamp=[DateTime]::UtcNow.ToString('o');sourceReceiptSha256=(Get-FileHash -LiteralPath $taskReceiptPath -Algorithm SHA256).Hash.ToLowerInvariant();configurationSha256=$taskReferences.configurationSha256;checks=$taskChecks;nativeBitwigVerified=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs/AUDIO_FILES_INDEPENDENT_HASHES_20261013.json') -Encoding utf8
[pscustomobject]@{status='AUDIO_FILES_INDEPENDENT_POWERSHELL_HASH_PASS';checks=$taskChecks.Count}|ConvertTo-Json -Compress
