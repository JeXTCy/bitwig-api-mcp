$ErrorActionPreference='Stop'
$hdir=Join-Path $PSScriptRoot '../drafts/bounded-observation-queue-review-20261020/native-harness'
function Write-NewJson($name,$value){
 $bytes=[Text.Encoding]::UTF8.GetBytes(($value|ConvertTo-Json -Depth 8)+"`n")
 $stream=[IO.File]::Open((Join-Path $hdir $name),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
 try{$stream.Write($bytes);$stream.Flush($true)}finally{$stream.Dispose()}
}
$plan=Get-Content -LiteralPath (Join-Path $hdir 'NATIVE2_PLAN.json') -Raw|ConvertFrom-Json
$proc=Get-CimInstance Win32_Process -Filter 'ProcessId=64468'
$listen=@(Get-NetTCPConnection -State Listen -LocalPort 8875)
$health=Invoke-RestMethod http://127.0.0.1:8875/health
if($proc.Name -ne 'node.exe' -or $listen.Count -ne 1 -or $listen[0].OwningProcess -ne 64468 -or $health.state.buildId -ne $plan.candidateBuildId -or $health.state.projectName -ne $plan.controlledHostStartTarget.expectedProjectName){throw 'CURRENT_HOST_IDENTITY_FAILED'}
$receipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING';identityAndHttpVerified=$true;candidateBuildId=$plan.candidateBuildId;pid=64468;processStartedAt=$proc.CreationDate.ToUniversalTime().ToString('o');mode='G0_READ_ONLY';allHistoricalHoldsPreserved=$true}
Write-NewJson 'HOST2_RECEIPT.json' $receipt
$witness=[ordered]@{observedAt=[DateTime]::UtcNow.ToString('o');source='AGENT_COMPUTER_USE_WINDOW_OBSERVATION';decision='PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS';openDialogFileValue=$plan.controlledHostStartTarget.file;openActionConfirmed=$true;observedWindowTitle='Bitwig Studio - MCP TEST Bounded Queue 20261020';observedApp='process:C:\Program Files\Bitwig Studio\bin\BitwigStudioApp.exe';visibleProjectTabs=@('MCP TEST Bounded Queue 20261020');personalProjectsOpen=$false;expectedProjectName=$plan.controlledHostStartTarget.expectedProjectName;file=$plan.controlledHostStartTarget.file;sha256=$plan.controlledHostStartTarget.sha256;hostPid=64468;hostStartedAt=$receipt.processStartedAt}
Write-NewJson 'OPEN2_WITNESS.json' $witness
Write-NewJson 'G02_OS.json' ([ordered]@{observedAt=[DateTime]::UtcNow.ToString('o');identityAndListenerVerified=$true;planSha256='c74ab16b1670e757410b6ca05c632a7bff7f8512699a836ef43f60c6c3c38c01';hostPid=64468})
node (Join-Path $hdir 'collect-g02.mjs') --collect c74ab16b1670e757410b6ca05c632a7bff7f8512699a836ef43f60c6c3c38c01
exit $LASTEXITCODE
