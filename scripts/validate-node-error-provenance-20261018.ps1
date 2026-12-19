$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskStatus=Join-Path $taskRoot 'docs\NODE_ERROR_PROVENANCE_VALIDATION_STATUS_20261018.json'
$taskResult=[ordered]@{status='RUNNING';startedAt=[DateTime]::UtcNow.ToString('o');finishedAt=$null;processId=$PID;exitCode=$null;syntaxExitCode=$null;nodeTestsExitCode=$null;sourceIdentityExitCode=$null;fullJavaBuildPerformed=$false;nativeCalls=0;installed=$false}
function Write-TaskStatus { [IO.File]::WriteAllText($taskStatus,($taskResult|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false)) }
Write-TaskStatus
Push-Location $taskDev
try {
 & node scripts/check.mjs *> (Join-Path $taskRoot 'docs\NODE_ERROR_PROVENANCE_SYNTAX_20261018.log')
 $taskResult.syntaxExitCode=$LASTEXITCODE;Write-TaskStatus
 if($LASTEXITCODE){throw 'Syntaxprüfung fehlgeschlagen'}
 & npm.cmd test *> (Join-Path $taskRoot 'docs\NODE_ERROR_PROVENANCE_FULL_NODE_20261018.log')
 $taskResult.nodeTestsExitCode=$LASTEXITCODE;Write-TaskStatus
 if($LASTEXITCODE){throw 'Node-/SDK-/HTTP-Gesamtprüfung fehlgeschlagen'}
 & node scripts/verify-source.mjs *> (Join-Path $taskRoot 'docs\NODE_ERROR_PROVENANCE_SOURCE_IDENTITY_20261018.log')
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
