[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskName='Bitwig API MCP - Native Value Audit und Read-Fix 2026-10-09.md'
$taskSource=Join-Path $taskRoot ('docs/second-brain-export-note-cells/'+$taskName)
$taskVault='C:\Users\JeXTCy-Razer\Documents\Obsidian Knowledge Hub'
$taskTarget=Join-Path $taskVault ('06_Musik/'+$taskName)
$taskOld=Join-Path $taskVault '06_Musik/Bitwig API MCP bed8 Native Abnahme.md'
if(Test-Path -LiteralPath $taskTarget){throw 'Target already exists; do not overwrite'}
if(!(Test-Path -LiteralPath 'C:/Program Files/Obsidian/Obsidian.exe')){throw 'Installed Obsidian missing'}
$taskSettings=Get-Content -Raw -LiteralPath 'C:/Users/JeXTCy-Razer/AppData/Roaming/obsidian/obsidian.json'|ConvertFrom-Json
$taskMatches=@($taskSettings.vaults.psobject.Properties|ForEach-Object {$_.Value}|Where-Object {$_.path -eq $taskVault})
if($taskMatches.Count -ne 1){throw 'Expected uniquely registered explicit vault path'}
$taskSourceHash=(Get-FileHash -LiteralPath $taskSource).Hash.ToLowerInvariant()
$taskOldHash=(Get-FileHash -LiteralPath $taskOld).Hash.ToLowerInvariant()
$taskContent=[IO.File]::ReadAllText($taskSource,[Text.Encoding]::UTF8)
$taskUri='obsidian://new?path='+[Uri]::EscapeDataString($taskTarget)+'&content='+[Uri]::EscapeDataString($taskContent)+'&silent=true'
$taskReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OBSIDIAN_URI_EXPORT_STARTED';source=$taskSource;target=$taskTarget;sourceSha256=$taskSourceHash;mechanism='Official new URI, absolute path, content, silent; no overwrite/append/clipboard';attempts=1;securityRulesChanged=$false;verified=$false}
$taskOutput=Join-Path $taskRoot 'docs/VALUE_READ_SECOND_BRAIN_EXPORT.json'
if(Test-Path -LiteralPath $taskOutput){throw 'Evidence output exists'}
$taskReceipt|ConvertTo-Json|Set-Content -LiteralPath $taskOutput -Encoding utf8
try{
 Start-Process -FilePath $taskUri -WindowStyle Hidden -ErrorAction Stop|Out-Null
 $taskDeadline=[DateTime]::UtcNow.AddSeconds(25)
 while(!(Test-Path -LiteralPath $taskTarget) -and [DateTime]::UtcNow -lt $taskDeadline){Start-Sleep -Seconds 2}
 if(Test-Path -LiteralPath $taskTarget){$taskReceipt.targetSha256=(Get-FileHash -LiteralPath $taskTarget).Hash.ToLowerInvariant();$taskReceipt.verified=$taskReceipt.targetSha256 -eq $taskSourceHash;$taskReceipt.status=if($taskReceipt.verified){'OBSIDIAN_NATIVE_URI_FILE_WRITE_HASH_VERIFIED'}else{'OBSIDIAN_NATIVE_URI_CONTENT_MISMATCH'}}else{$taskReceipt.status='OBSIDIAN_NATIVE_URI_TARGET_NOT_OBSERVED';$taskReceipt.targetExists=$false}
}catch{$taskReceipt.status='OBSIDIAN_NATIVE_URI_LAUNCH_OR_READ_FAILED';$taskReceipt.errorType=$_.Exception.GetType().Name}
finally{$taskReceipt.oldNoteUnchanged=(Get-FileHash -LiteralPath $taskOld).Hash.ToLowerInvariant() -eq $taskOldHash;$taskReceipt.completedAt=[DateTime]::UtcNow.ToString('o');$taskReceipt|ConvertTo-Json|Set-Content -LiteralPath $taskOutput -Encoding utf8}
Write-Output ($taskReceipt|ConvertTo-Json -Compress)
