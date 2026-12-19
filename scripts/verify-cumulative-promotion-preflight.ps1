[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$verifyRoot=Split-Path -Parent $PSScriptRoot
$verifyPlan=Get-Content -LiteralPath (Join-Path $verifyRoot 'docs\CUMULATIVE_PROMOTION_PLAN.json') -Raw|ConvertFrom-Json
function Get-VerifyHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()}
$verifyProtected=@($verifyPlan.currentManifest.path,$verifyPlan.startRecord.path,(Join-Path $verifyRoot 'docs\CURRENT_RELEASE_INSTALLATION.json'),'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')
$verifyBefore=@{};foreach($verifyPath in $verifyProtected){$verifyBefore[$verifyPath]=Get-VerifyHash $verifyPath}
$verifyParsing=0
foreach($verifyPath in @($verifyPlan.controls.path)+@('scripts/test-cumulative-promotion-guards.ps1','scripts/test-cumulative-transition-core.ps1','scripts/verify-cumulative-promotion-preflight.ps1')){
 if(!$verifyPath.EndsWith('.ps1')){continue}
 $verifyTokens=$null;$verifyErrors=$null;[Management.Automation.Language.Parser]::ParseFile((Join-Path $verifyRoot $verifyPath),[ref]$verifyTokens,[ref]$verifyErrors)|Out-Null
 if($verifyErrors.Count){throw ('PowerShell-Syntax nicht gültig: '+$verifyPath)};$verifyParsing++
}
$verifyGuards=(& (Join-Path $PSScriptRoot 'test-cumulative-promotion-guards.ps1'))|ConvertFrom-Json
$verifyCore=(& (Join-Path $PSScriptRoot 'test-cumulative-transition-core.ps1'))|ConvertFrom-Json
if($verifyGuards.checks -ne 55 -or $verifyCore.checks -ne 66){throw 'Erwartete Fixturechecks nicht bestätigt'}
$verifyEntryRejected=$false
try{& (Join-Path $PSScriptRoot 'promote-cumulative-release.ps1') -Apply|Out-Null}catch{if($_.Exception.Message -like '*Explizite Freigabe*'){$verifyEntryRejected=$true}else{throw}}
if(!$verifyEntryRejected){throw 'Apply ohne explizite Flags wurde nicht abgewiesen'}
$verifyInstaller=(& (Join-Path $verifyRoot 'install.ps1') -CheckOnly -ExtensionDirectory 'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\') -join ''
if($verifyInstaller -ne 'PINNED_RELEASE_ALREADY_INSTALLED_HASH_VERIFIED'){throw 'Root-Installer-Noop nicht bestätigt'}
$verifyWrongTargetRejected=$false
try{& (Join-Path $verifyRoot 'install.ps1') -CheckOnly -ExtensionDirectory (Join-Path $verifyRoot 'dist')|Out-Null}catch{if($_.Exception.Message -like '*abweichenden Ordner*'){$verifyWrongTargetRejected=$true}else{throw}}
if(!$verifyWrongTargetRejected){throw 'Abweichender Installationspfad nicht abgewiesen'}
& (Join-Path $PSScriptRoot 'promote-cumulative-release.ps1') -CheckOnly|Out-Null
$verifyReadback=Get-Content -LiteralPath (Join-Path $verifyRoot 'docs\CUMULATIVE_PROMOTION_PREFLIGHT.json') -Raw|ConvertFrom-Json
if($verifyReadback.exactOwnProcessVerified -ne $true -or $verifyReadback.extensionCopied -ne $false -or $verifyReadback.manifestSelected -ne $false -or $verifyReadback.productionProcessesStopped -ne 0 -or $verifyReadback.productionProcessesStarted -ne 0){throw 'Read-only-Preflight-Grenze nicht bestätigt'}
foreach($verifyPath in $verifyProtected){if((Get-VerifyHash $verifyPath) -ne $verifyBefore[$verifyPath]){throw 'Geschützter Laufzeit-/Installationsstand geändert'}}
$verifyReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CUMULATIVE_PROMOTION_PREFLIGHT_VERIFIED_NO_DEPLOYMENT';powerShellFilesParsed=$verifyParsing;pureGuardChecks=$verifyGuards.checks;transitionChecks=$verifyCore.checks;failurePositions=$verifyCore.failurePositions;applyWithoutExplicitFlagsRejected=$verifyEntryRejected;rootInstallerNoopVerified=$true;rootInstallerTrailingSlashVerified=$true;rootInstallerWrongTargetRejected=$verifyWrongTargetRejected;protectedFilesUnchanged=$true;protectedHashes=$verifyBefore;exactOwnProcessVerified=$verifyReadback.exactOwnProcessVerified;previousPid=$verifyReadback.previousPid;bitwigClosedVerified=$verifyReadback.bitwigPresence.closedVerified;readyForSwitch=$verifyReadback.readyForSwitch;bitwigConnected=$verifyReadback.bitwigConnected;pendingCommands=$verifyReadback.pendingCommands;extensionCopied=$false;manifestSelected=$false;productionProcessesStopped=0;productionProcessesStarted=0;nativeCandidateVerified=$false;fullGoalComplete=$false}
$verifyReport|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $verifyRoot 'docs\CUMULATIVE_PROMOTION_VERIFICATION.json') -Encoding utf8
$verifyReport|ConvertTo-Json -Depth 6 -Compress
