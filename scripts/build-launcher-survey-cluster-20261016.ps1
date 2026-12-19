$ErrorActionPreference='Stop'
$clusterRoot=(Get-Location).Path
$clusterPre=Get-Content -Raw -LiteralPath 'docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json'|ConvertFrom-Json
function Assert-ClusterHash($path,$hash){if((Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLowerInvariant() -ne $hash){throw "Hashabweichung $path"}}
Assert-ClusterHash $clusterPre.installedPath $clusterPre.installedArchiveSha256
Assert-ClusterHash $clusterPre.fallbackArchive $clusterPre.installedArchiveSha256
foreach($clusterFile in @($clusterPre.changes)+@($clusterPre.protectedFiles)){Assert-ClusterHash $clusterFile.path $clusterFile.sha256}
$clusterDir=Join-Path $clusterRoot 'checks/launcher-survey-cluster-full-build-20261016'
if(Test-Path -LiteralPath $clusterDir){throw 'Vollständiger Build bereits gestartet; keinen doppelten Prozess starten'}
New-Item -ItemType Directory -Path $clusterDir | Out-Null
$clusterLog=Join-Path $clusterDir 'full-build.log'
$clusterStarted=[DateTime]::UtcNow.ToString('o');$clusterExit=0
try{& (Join-Path $clusterRoot 'release-candidates/note-preflight-evidence-20261010/build.ps1') *> $clusterLog}catch{$clusterExit=1;[IO.File]::AppendAllText($clusterLog,([Environment]::NewLine+'BUILD_WRAPPER_ERROR: '+$_.Exception.Message))}
$clusterReceipt=[ordered]@{startedAt=$clusterStarted;finishedAt=[DateTime]::UtcNow.ToString('o');status=if($clusterExit -eq 0){'LAUNCHER_SURVEY_CLUSTER_FULL_BUILD_PASSED'}else{'LAUNCHER_SURVEY_CLUSTER_FULL_BUILD_FAILED'};exitCode=$clusterExit;expectedCandidateSourceDigest=$clusterPre.expectedCandidateSourceDigest;fullBuildAttemptsThisWave=1;log=$clusterLog;logSha256=(Get-FileHash -LiteralPath $clusterLog -Algorithm SHA256).Hash.ToLowerInvariant();fallbackArchive=$clusterPre.fallbackArchive;fallbackArchiveSha256=$clusterPre.installedArchiveSha256;installationPerformed=$false;nativeScopeResumed=$false;nativeCandidateVerified=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$clusterOut=Join-Path $clusterRoot 'docs/LAUNCHER_SURVEY_CLUSTER_FULL_BUILD_TERMINAL_20261016.json';$clusterBytes=[Text.UTF8Encoding]::new($false).GetBytes(($clusterReceipt|ConvertTo-Json -Depth 6));$clusterStream=[IO.File]::Open($clusterOut,[IO.FileMode]::CreateNew);try{$clusterStream.Write($clusterBytes,0,$clusterBytes.Length)}finally{$clusterStream.Dispose()}
Write-Output ($clusterReceipt|ConvertTo-Json -Compress)
Get-Content -LiteralPath $clusterLog -Tail 10
exit $clusterExit
