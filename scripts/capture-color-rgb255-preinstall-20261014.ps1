$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'bitwig-process-guard.ps1')
$taskClosed=Get-BitwigProcessPresence
$taskPorts=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -in @(8875,8876))
if(!$taskClosed.closedVerified -or $taskPorts.Count){throw 'Host/Ports nicht geschlossen'}
$taskMain=Join-Path $taskRoot 'logs/native-priority-TEST-20261014/Bitwig MCP Native TEST 20261014/Bitwig MCP Native TEST 20261014.bwproject'
if((Get-FileHash -LiteralPath $taskMain).Hash.ToLowerInvariant() -ne 'dc7d439409fd202fd04551bcaa4a3033c54d338a5602e70b2c52699bef147e5e'){throw 'HauptTEST geändert'}
$taskStartup=Join-Path $taskRoot 'logs/native-priority-TEST-20261014/MCP Native TEST Startup Preserved Color 20261014/MCP Native TEST Startup Preserved Color 20261014.bwproject'
if((Get-FileHash -LiteralPath $taskStartup).Hash.ToLowerInvariant() -ne '85d20537712982a4eb470a8589f60bb625e9bc6682577e78c67a4daf859fca86'){throw 'StartupTEST geändert'}
$taskProjects=@(Get-ChildItem -LiteralPath (Join-Path $taskRoot 'logs/native-priority-TEST-20261014') -Recurse -File -Filter '*.bwproject' | ForEach-Object { [ordered]@{path=$_.FullName;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash.ToLowerInvariant();bytes=$_.Length} })
$taskOldReceipt=Join-Path $taskRoot 'docs/MASTER_ROW_READBACK_NATIVE_20261014.json'
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWNED_TEST_FILES_PRESERVED_HOST_RELOAD_BOUNDARY';closedHost=$taskClosed;portsFree=$true;projects=$taskProjects;oldNativeReceipt=[ordered]@{path=$taskOldReceipt;sha256=(Get-FileHash -LiteralPath $taskOldReceipt).Hash.ToLowerInvariant()};noMcpCallsAfterUnknown=$true;oldNativeReceiptReclassified=$false;mainTestSaveAfterUnknownNativeModifiedFalseClaimed=$false;ownStartupSavedWithUniquePath=$true;protectedUserProjectsTouched=$false;foreignProcessesStopped=0;installed=$false;fullGoalComplete=$false}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $taskRoot 'docs/COLOR_RGB255_PREINSTALL_PROJECT_20261014.json') -Encoding utf8
Write-Output ('COLOR_RGB255_RELOAD_BOUNDARY_PASS ownProjectFiles='+$taskProjects.Count)
