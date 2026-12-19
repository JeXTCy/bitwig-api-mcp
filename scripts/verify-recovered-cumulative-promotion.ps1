[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$reviewRoot=Split-Path -Parent $PSScriptRoot
$reviewPlan=Get-Content -LiteralPath (Join-Path $reviewRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_PLAN.json') -Raw|ConvertFrom-Json
function Get-ReviewHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()}
$reviewProtected=@($reviewPlan.currentManifest.path,$reviewPlan.startRecord.path,(Join-Path $reviewRoot 'docs\CURRENT_RELEASE_INSTALLATION.json'),$reviewPlan.oldPlan.path,'C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')
$reviewBefore=@{};foreach($reviewPath in $reviewProtected){$reviewBefore[$reviewPath]=Get-ReviewHash $reviewPath}
$reviewParsed=0
foreach($reviewPath in @($reviewPlan.controls.path)+@('scripts/test-recovered-cumulative-promotion-guards.ps1','scripts/test-cumulative-transition-core.ps1','scripts/verify-recovered-cumulative-promotion.ps1')){
 if(!$reviewPath.EndsWith('.ps1')){continue};$reviewTokens=$null;$reviewErrors=$null
 [Management.Automation.Language.Parser]::ParseFile((Join-Path $reviewRoot $reviewPath),[ref]$reviewTokens,[ref]$reviewErrors)|Out-Null
 if($reviewErrors.Count){throw 'PowerShell-Syntax nicht gültig'};$reviewParsed++
}
$reviewGuards=(& (Join-Path $PSScriptRoot 'test-recovered-cumulative-promotion-guards.ps1'))|ConvertFrom-Json
$reviewCore=(& (Join-Path $PSScriptRoot 'test-cumulative-transition-core.ps1'))|ConvertFrom-Json
if($reviewGuards.checks -ne 55 -or $reviewCore.checks -ne 66){throw 'Fixturechecks fehlen'}
$reviewMissingFlagsRejected=$false
try{& (Join-Path $PSScriptRoot 'promote-recovered-cumulative-release.ps1') -Apply|Out-Null}catch{if($_.Exception.Message -like '*Explizite Freigabe*'){$reviewMissingFlagsRejected=$true}else{throw}}
if(!$reviewMissingFlagsRejected){throw 'Fehlende Freigabeschalter nicht abgewiesen'}
$reviewOldPlanRejected=$false
try{& (Join-Path $PSScriptRoot 'promote-cumulative-release.ps1') -CheckOnly|Out-Null}catch{if($_.Exception.Message -eq 'Eigener Startnachweis geändert'){$reviewOldPlanRejected=$true}else{throw}}
if(!$reviewOldPlanRejected){throw 'Überholter PID55220-Plan nicht abgewiesen'}
& (Join-Path $PSScriptRoot 'promote-recovered-cumulative-release.ps1') -CheckOnly|Out-Null
$reviewPreflight=Get-Content -LiteralPath (Join-Path $reviewRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_PREFLIGHT.json') -Raw|ConvertFrom-Json
if($reviewPreflight.exactOwnProcessVerified -ne $true -or $reviewPreflight.previousPid -ne 73440 -or $reviewPreflight.extensionCopied -ne $false -or $reviewPreflight.manifestSelected -ne $false -or $reviewPreflight.productionProcessesStarted -ne 0 -or $reviewPreflight.productionProcessesStopped -ne 0){throw 'Read-only-Grenze nicht bestätigt'}
foreach($reviewPath in $reviewProtected){if((Get-ReviewHash $reviewPath) -ne $reviewBefore[$reviewPath]){throw 'Geschützte Datei verändert'}}
$reviewReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='RECOVERED_CUMULATIVE_PROMOTION_VERIFICATION_PASS_NO_DEPLOYMENT';pid=73440;powerShellFilesParsed=$reviewParsed;pureGuardChecks=55;transitionChecks=66;failurePositions=12;applyWithoutFlagsRejected=$reviewMissingFlagsRejected;stale55220PlanRejected=$reviewOldPlanRejected;exactOwnProcessVerified=$true;protectedFilesUnchanged=$true;protectedHashes=$reviewBefore;bitwigClosed=$reviewPreflight.bitwigPresence.closedVerified;readyForSwitch=$reviewPreflight.readyForSwitch;approvalForExactActionReceived=$false;productionProcessesStopped=0;productionProcessesStarted=0;extensionCopied=$false;manifestSelected=$false;nativeCandidateVerified=$false;fullGoalComplete=$false}
$reviewReport|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $reviewRoot 'docs\RECOVERED_CUMULATIVE_PROMOTION_VERIFICATION.json') -Encoding utf8
$reviewReport|ConvertTo-Json -Depth 6 -Compress
