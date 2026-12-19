$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskRefs=@(
 @{name='Beat Twin';url='https://github.com/LaurentHuzard/beat-twin.git';path='research\beat-twin'},
 @{name='WeModulate';url='https://github.com/WeModulate/bitwig-mcp-server.git';path='research\wemodulate'},
 @{name='Official Bitwig Extensions';url='https://github.com/bitwig/bitwig-extensions.git';path='checks\official-bitwig-extensions-monitoring-20261013'}
)
$taskRows=@(foreach($taskRef in $taskRefs){
 $taskHead=@(& git ls-remote $taskRef.url HEAD)
 if($LASTEXITCODE -or $taskHead.Count -ne 1){throw 'Öffentlicher Upstream-HEAD nicht eindeutig bestätigt'}
 $taskRemote=($taskHead[0] -split '\s+')[0]
 if($taskRemote -notmatch '^[a-f0-9]{40}$'){throw 'Ungültiger öffentlicher Commitbeleg'}
 $taskPath=Join-Path $taskRoot $taskRef.path
 $taskLocal=(& git -C $taskPath rev-parse HEAD).Trim()
 if($LASTEXITCODE){throw 'Lokaler Referenzcommit fehlt'}
 $taskGitStatus=@(& git -C $taskPath status --porcelain)
 if($LASTEXITCODE){throw 'Referenz-Gitstatus nicht bestätigt'}
 [ordered]@{name=$taskRef.name;url=$taskRef.url;path=$taskPath;localHead=$taskLocal;remoteHead=$taskRemote;equal=$taskLocal -eq $taskRemote;checkoutClean=$taskGitStatus.Count -eq 0}
})
$taskBranch=(& git -C $taskRoot symbolic-ref --short HEAD).Trim()
$taskGitRows=@(& git -C $taskRoot status --porcelain)
[ordered]@{status='REFERENCE_REFRESH_PUBLIC_HEADS_READBACK_PASS';timestamp=[DateTime]::UtcNow.ToString('o');references=$taskRows;workspaceBranch=$taskBranch;workspaceStatusRows=$taskGitRows.Count;rootFilesMovedOrDeleted=0;sourceCheckoutUpdated=$false;referenceCheckoutUpdated=$false;newNetworkTargetsExposed=$false;dawRequestsIssued=0}|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\REFERENCE_REFRESH_HEADS_20261013.json') -Encoding utf8
Write-Output ('REFERENCE_REFRESH_PUBLIC_HEADS_READBACK_PASS equal='+@($taskRows|Where-Object equal).Count+' clean='+@($taskRows|Where-Object checkoutClean).Count)
