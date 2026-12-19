$ErrorActionPreference='Stop'
$clusterRoot=(Get-Location).Path
$clusterRuntime=Get-Content -Raw -LiteralPath 'release-candidates/note-preflight-evidence-20261010/docs/color-rgb255-runtime.json'|ConvertFrom-Json
$clusterDir=Join-Path $clusterRoot 'checks/ec8-launcher-survey-cluster-offline-20261016'
if(Test-Path -LiteralPath $clusterDir){throw 'Exklusive Offline-Prüfung existiert; nicht wiederholen'}
New-Item -ItemType Directory -Path $clusterDir | Out-Null
$clusterNames=@('LauncherDefaults','LauncherActivity','ChannelMeterBinding','LauncherDefaultsTest','LauncherActivityFreshnessTest','ChannelMeterBindingTest')
$clusterSources=@($clusterNames|ForEach-Object {$clusterSet=if($_.EndsWith('Test')){'test'}else{'main'}; Join-Path $clusterRoot ('release-candidates/note-preflight-evidence-20261010/extension/src/'+$clusterSet+'/java/de/jextcy/bitwigmcp/'+$_+'.java')})
$clusterLog=Join-Path $clusterDir 'targeted.log'
$clusterStart=[DateTime]::UtcNow.ToString('o')
& (Join-Path (Split-Path $clusterRuntime.java) 'javac.exe') -proc:none -encoding UTF-8 -cp $clusterRuntime.classpath -d $clusterDir @clusterSources *> $clusterLog
if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $clusterLog -Tail 15;throw 'Gezielte Compilation fehlgeschlagen'}
$clusterCp=$clusterDir+';'+$clusterRuntime.classpath
& $clusterRuntime.java -cp $clusterCp de.jextcy.bitwigmcp.LauncherDefaultsTest (Join-Path $clusterDir 'launcher-defaults.json') >> $clusterLog
if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $clusterLog -Tail 15;throw 'Launcherdefaults-Regression fehlgeschlagen'}
& $clusterRuntime.java -cp $clusterCp de.jextcy.bitwigmcp.LauncherActivityFreshnessTest (Join-Path $clusterDir 'launcher-activity.json') 'release-candidates/note-preflight-evidence-20261010/docs/launcher-activity-freshness-baseline.json' >> $clusterLog
if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $clusterLog -Tail 15;throw 'Launcheractivity-Freshness-Regression fehlgeschlagen'}
& $clusterRuntime.java -cp $clusterCp de.jextcy.bitwigmcp.ChannelMeterBindingTest (Join-Path $clusterDir 'meter-runtime.json') (Join-Path $clusterDir 'meter-fixtures.json') >> $clusterLog
if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $clusterLog -Tail 15;throw 'Meter-Quellscope-Regression fehlgeschlagen'}
Push-Location 'release-candidates/note-preflight-evidence-20261010'
try{& node --test --test-reporter=spec test/launcher-defaults.test.mjs test/launcher-activity-http.test.mjs test/launcher-activity-freshness.test.mjs test/launcher-activity-bounds.test.mjs test/scene-read-rejection-http.test.mjs >> $clusterLog;$clusterNodeExit=$LASTEXITCODE}finally{Pop-Location}
if($clusterNodeExit -ne 0){Get-Content -LiteralPath $clusterLog -Tail 20;throw 'Gezielte Node-/SDK-/HTTP-Regression fehlgeschlagen'}
$clusterReceipt=[ordered]@{startedAt=$clusterStart;finishedAt=[DateTime]::UtcNow.ToString('o');status='LAUNCHER_INIT_REPAIR_AND_FRESHNESS_DIAGNOSTICS_TARGETED_OFFLINE_VERIFIED';log=$clusterLog;logSha256=(Get-FileHash -LiteralPath $clusterLog -Algorithm SHA256).Hash.ToLowerInvariant();javaRegressionClasses=3;nodeExitCode=0;newNativeCalls=0;installedBuildId='ec8ef0f2645e1fb30e6f5722bdfcab02af195c047c88e1faf8ea8737a8c91c8c';productSourceModified=$true;fullBuildStarted=$false;installationPerformed=$false;nativeScopeResumed=$false;launcherActivityFreshnessRelaxed=$false;meterCachedSourceRetagged=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$clusterOut=Join-Path $clusterRoot 'docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json';$clusterBytes=[Text.UTF8Encoding]::new($false).GetBytes(($clusterReceipt|ConvertTo-Json -Depth 6));$clusterStream=[IO.File]::Open($clusterOut,[IO.FileMode]::CreateNew);try{$clusterStream.Write($clusterBytes,0,$clusterBytes.Length)}finally{$clusterStream.Dispose()}
Get-Content -LiteralPath $clusterLog -Tail 10
Write-Output ($clusterReceipt|ConvertTo-Json -Compress)
