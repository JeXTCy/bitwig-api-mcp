$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskProof=Get-Content -LiteralPath (Join-Path $taskRoot 'docs/AUDIO_ANALYSIS_INSTALLED_READBACK_20261013.json') -Raw | ConvertFrom-Json
$taskRows=@()
foreach($taskReceipt in $taskProof.receipts){foreach($taskResult in $taskReceipt.results){$taskFile=$taskResult.analyzed.file;$taskHash=(Get-FileHash -LiteralPath $taskFile.path -Algorithm SHA256).Hash.ToLowerInvariant();if($taskHash -ne $taskFile.sha256){throw 'Audio-SHA256 stimmt nicht mit realem SDK-Beleg überein.'};$taskRows+=[ordered]@{mode=$taskReceipt.mode;path=$taskFile.path;expectedSha256=$taskFile.sha256;actualSha256=$taskHash;verified=$true}}}
$taskBackend=Get-Content -LiteralPath (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/docs/AUDIO_ANALYSIS_BACKEND.json') -Raw | ConvertFrom-Json
$taskExeHash=(Get-FileHash -LiteralPath $taskBackend.path -Algorithm SHA256).Hash.ToLowerInvariant()
if($taskExeHash -ne $taskBackend.sha256){throw 'FFmpeg-Programmdatei stimmt nicht mit gepinntem SHA256 überein.'}
$taskRows+=[ordered]@{path=$taskBackend.path;expectedSha256=$taskBackend.sha256;actualSha256=$taskExeHash;verified=$true}
$taskReport=[ordered]@{status='AUDIO_ANALYSIS_POWERSHELL_INDEPENDENT_HASH_READBACK_PASS';timestamp=[DateTime]::UtcNow.ToString('o');hashes=$taskRows;nativeBitwigVerified=$false}
$taskReport | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $taskRoot 'docs/AUDIO_ANALYSIS_INDEPENDENT_HASHES_20261013.json') -Encoding utf8
[ordered]@{status=$taskReport.status;hashes=$taskRows.Count;nativeBitwigVerified=$false} | ConvertTo-Json -Compress
