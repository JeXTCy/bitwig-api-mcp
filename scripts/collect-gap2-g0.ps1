$ErrorActionPreference = 'Stop'
$hdir = Join-Path $PSScriptRoot '../drafts/opencode-gap-dispatch-20261020/native-harness'
function Write-NewJson($name, $value) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($value | ConvertTo-Json -Depth 8) + "`n")
    $stream = [IO.File]::Open((Join-Path $hdir $name), [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
    try { $stream.Write($bytes); $stream.Flush($true) } finally { $stream.Dispose() }
}
$plan = Get-Content -LiteralPath (Join-Path $hdir 'NATIVE2_PLAN.json') -Raw | ConvertFrom-Json
$proc = Get-CimInstance Win32_Process -Filter 'ProcessId=81104'
$listen = @(Get-NetTCPConnection -State Listen -LocalPort 8875)
$health = Invoke-RestMethod http://127.0.0.1:8875/health
if ($proc.Name -ne 'node.exe' -or $listen.Count -ne 1 -or $listen[0].OwningProcess -ne 81104 -or $health.state.buildId -ne $plan.candidateBuildId -or $health.state.projectName -ne $plan.controlledHostStartTarget.expectedProjectName) { throw 'CURRENT_HOST_IDENTITY_FAILED' }
$receipt = [ordered]@{ timestamp=[DateTime]::UtcNow.ToString('o'); status='OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING'; identityAndHttpVerified=$true; candidateBuildId=$plan.candidateBuildId; pid=81104; processStartedAt=$proc.CreationDate.ToUniversalTime().ToString('o'); mode='G0_READ_ONLY'; allHistoricalHoldsPreserved=$true }
Write-NewJson 'HOST2_RECEIPT.json' $receipt
$witness = [ordered]@{observedAt='2026-10-20T17:44:54.958Z';source='AGENT_COMPUTER_USE_WINDOW_OBSERVATION'; decision='PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS'; openDialogFileValue=$plan.controlledHostStartTarget.file; openActionConfirmed=$true; observedWindowTitle='Bitwig Studio - MCP TEST Gap Dispatch 20261020'; observedApp='process:C:\Program Files\Bitwig Studio\bin\BitwigStudioApp.exe'; visibleProjectTabs=@('MCP TEST Gap Dispatch 20261020'); personalProjectsOpen=$false;expectedProjectName=$plan.controlledHostStartTarget.expectedProjectName;file=$plan.controlledHostStartTarget.file;sha256=$plan.controlledHostStartTarget.sha256;hostPid=81104;hostStartedAt=$receipt.processStartedAt}
Write-NewJson 'OPEN2_WITNESS.json' $witness
Write-NewJson 'G02_OS.json' ([ordered]@{observedAt=[DateTime]::UtcNow.ToString('o');identityAndListenerVerified=$true;planSha256='cb4685a4f4584d95ef73a1dd98c036469b9fc5328e9c4e808c072078ee3917ce';hostPid=81104})
node (Join-Path $hdir 'collect-g02.mjs') --collect cb4685a4f4584d95ef73a1dd98c036469b9fc5328e9c4e808c072078ee3917ce
exit $LASTEXITCODE
