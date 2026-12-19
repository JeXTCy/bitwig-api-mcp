[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskWork=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskReportPath=Join-Path $taskRoot 'docs\TRACK_GROUPS_CONSTRUCTION_CHECKPOINT_20261011.json'
if(Test-Path -LiteralPath $taskReportPath){throw 'Checkpointbeleg bereits vorhanden; nicht überschreiben'}
$taskInfo=Get-Content -LiteralPath (Join-Path $taskWork 'build-info.json') -Raw|ConvertFrom-Json
$taskLogPath=Join-Path $taskRoot 'logs\track-groups-navigation-evidence-bundled-build-20261011.log'
$taskLog=Get-Content -LiteralPath $taskLogPath -Raw
if($taskLog -notmatch 'tests 723' -or $taskLog -notmatch 'pass 723' -or $taskLog -notmatch 'fail 0'){throw '723 bestandene Node-Tests nicht belegt'}
$taskNames=@([regex]::Matches($taskLog,'(?m)^([A-Za-z][A-Za-z0-9]*Test) PASS')|ForEach-Object {$_.Groups[1].Value}|Sort-Object -Unique)
$taskPredecessor=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\BATCHED_COMMON_BROWSER_EVIDENCE_RELEASE.json') -Raw|ConvertFrom-Json
if($taskPredecessor.javaTestClassNames.Count -ne 39 -or @($taskPredecessor.javaTestClassNames|Where-Object {$_ -notin $taskNames}).Count -or $taskNames.Count -ne 50){throw '39 erforderliche und elf weitere Java-Klassen nicht belegt'}
Push-Location $taskWork
try{& node scripts\verify-source.mjs;if($LASTEXITCODE){throw 'Unabhängiger Quellenhash abweichend'}}finally{Pop-Location}
$taskArchive=Join-Path $taskWork 'dist\Bitwig-API-MCP.bwextension'
$taskClasses=(Get-ChildItem -LiteralPath (Join-Path $taskWork 'build') -Directory|Where-Object Name -like 'classes-*'|Sort-Object CreationTimeUtc -Descending|Select-Object -First 1).FullName
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskArchive)
$taskCompared=0
try{
 foreach($taskEntry in @($taskZip.Entries|Where-Object FullName -like '*.class')){
  if($taskEntry.FullName -like 'com/bitwig/*' -or $taskEntry.FullName -match 'Test[^/]*\.class$'){throw 'Fremde API-/Testklasse im Archiv'}
  $taskCompiled=Join-Path $taskClasses $taskEntry.FullName.Replace('/',[IO.Path]::DirectorySeparatorChar)
  if(!(Test-Path -LiteralPath $taskCompiled)){throw 'Kompilierte Klasse fehlt'}
  $taskStream=$taskEntry.Open();$taskHasher=[Security.Cryptography.SHA256]::Create()
  try{$taskSha=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if((Get-FileHash -LiteralPath $taskCompiled).Hash.ToLowerInvariant() -ne $taskSha){throw 'Klassenbytes abweichend'};$taskCompared++
 }
 if($taskCompared -ne @(Get-ChildItem -LiteralPath $taskClasses -Recurse -File -Filter '*.class').Count){throw 'Archivklassenmenge abweichend'}
 foreach($taskResource in @('build-info.json','api-inventory.json','binding-plan.json','GSON_LICENSE.txt')){
  $taskEntry=$taskZip.GetEntry($taskResource);if(!$taskEntry){throw 'Ressource fehlt'};$taskStream=$taskEntry.Open();$taskHasher=[Security.Cryptography.SHA256]::Create()
  try{$taskSha=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if((Get-FileHash -LiteralPath (Join-Path $taskClasses $taskResource)).Hash.ToLowerInvariant() -ne $taskSha){throw 'Ressourcenbytes abweichend'}
 }
}finally{$taskZip.Dispose()}
$taskCheckpoint=Join-Path $taskWork ('logs\checkpoints\'+$taskInfo.buildId)
if(Test-Path -LiteralPath $taskCheckpoint){throw 'Unveränderlicher Checkpoint bereits vorhanden'}
New-Item -ItemType Directory -Path $taskCheckpoint|Out-Null
$taskSaved=Join-Path $taskCheckpoint 'Bitwig-API-MCP.bwextension';Copy-Item -LiteralPath $taskArchive -Destination $taskSaved
$taskSha=(Get-FileHash -LiteralPath $taskArchive).Hash.ToLowerInvariant();if((Get-FileHash -LiteralPath $taskSaved).Hash.ToLowerInvariant() -ne $taskSha){throw 'Checkpointkopie abweichend'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='PACKAGED_CLASS_AND_RESOURCE_PARITY_AND_FULL_BUILD_PASS';buildId=$taskInfo.buildId;archiveSha256=$taskSha;archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;comparedClasses=$taskCompared;resourcesByteCompared=4;nodeTests=723;javaNames=$taskNames;checkpointArchive=$taskSaved;buildLog=$taskLogPath;buildLogSha256=(Get-FileHash -LiteralPath $taskLogPath).Hash.ToLowerInvariant();nativeVerified=$false;installed=$false;fullGoalComplete=$false}
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport|ConvertTo-Json -Compress -Depth 3




