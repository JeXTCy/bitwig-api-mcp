[CmdletBinding()]
param([Parameter(Mandatory=$true)][ValidatePattern('^[A-Z][A-Z0-9_]{1,80}$')][string]$EvidencePrefix)
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskStatus=Join-Path $taskRoot ('docs\'+$EvidencePrefix+'_VALIDATION_STATUS.json')
if(Test-Path -LiteralPath $taskStatus){throw 'Vorhandenen Validierungsbeleg nicht überschreiben; laufenden oder terminalen Lauf zuerst auswerten.'}
$taskResult=[ordered]@{status='RUNNING';startedAt=[DateTime]::UtcNow.ToString('o');finishedAt=$null;processId=$PID;exitCode=$null;syntaxExitCode=$null;nodeTestsExitCode=$null;sourceIdentityExitCode=$null;fullJavaBuildPerformed=$false;nativeCalls=0;installed=$false}
function Write-TaskStatus { [IO.File]::WriteAllText($taskStatus,($taskResult|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false)) }
Write-TaskStatus
Push-Location $taskDev
try {
 & node scripts/check.mjs *> (Join-Path $taskRoot ('docs\'+$EvidencePrefix+'_SYNTAX.log'))
 $taskResult.syntaxExitCode=$LASTEXITCODE;Write-TaskStatus
 if($LASTEXITCODE){throw 'Syntaxprüfung fehlgeschlagen'}
 & npm.cmd test *> (Join-Path $taskRoot ('docs\'+$EvidencePrefix+'_FULL_NODE.log'))
 $taskResult.nodeTestsExitCode=$LASTEXITCODE;Write-TaskStatus
 if($LASTEXITCODE){throw 'Node-/SDK-/HTTP-Gesamtprüfung fehlgeschlagen'}
 & node scripts/verify-source.mjs *> (Join-Path $taskRoot ('docs\'+$EvidencePrefix+'_SOURCE_IDENTITY.log'))
 $taskResult.sourceIdentityExitCode=$LASTEXITCODE;Write-TaskStatus
 if($LASTEXITCODE){throw 'Quellidentität nach Tests abweichend'}
 $taskResult.status='COMPLETE_PASS';$taskResult.exitCode=0
} catch {
 $taskResult.status='COMPLETE_FAIL';$taskResult.exitCode=1
 Write-Output $_.Exception.Message
} finally {
 Pop-Location
 $taskResult.finishedAt=[DateTime]::UtcNow.ToString('o');Write-TaskStatus
}
Write-Output ($taskResult|ConvertTo-Json -Compress)
exit $taskResult.exitCode
