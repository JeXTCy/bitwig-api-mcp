$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskReceiptPath=Join-Path $taskRoot 'docs/PRESET_FILES_INSTALLED_READBACK_20261013.json'
$taskReceipt=Get-Content -LiteralPath $taskReceiptPath -Raw|ConvertFrom-Json
$taskChecks=@()
foreach($taskMode in $taskReceipt.receipts){foreach($taskResult in $taskMode.results){foreach($taskFile in $taskResult.result.files){
 $taskHash=(Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLowerInvariant()
 if($taskHash -ne $taskFile.sha256){throw 'Unabhängiger Preset-Dateihash stimmt nicht.'}
 $taskChecks+=[ordered]@{mode=$taskMode.mode;libraryId=$taskFile.libraryId;path=$taskFile.path;sha256=$taskHash;bytes=(Get-Item -LiteralPath $taskFile.path).Length}
}}}
[ordered]@{status='PRESET_FILES_INDEPENDENT_POWERSHELL_HASH_PASS';timestamp=[DateTime]::UtcNow.ToString('o');sourceReceiptSha256=(Get-FileHash -LiteralPath $taskReceiptPath -Algorithm SHA256).Hash.ToLowerInvariant();checks=$taskChecks;nativePresetLoadVerified=$false;nativeBitwigVerified=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs/PRESET_FILES_INDEPENDENT_HASHES_20261013.json') -Encoding utf8
[pscustomobject]@{status='PRESET_FILES_INDEPENDENT_POWERSHELL_HASH_PASS';checks=$taskChecks.Count}|ConvertTo-Json -Compress
