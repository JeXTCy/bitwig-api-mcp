[CmdletBinding()]
param([ValidatePattern('^[a-z0-9-]+$')][string]$SnapshotName='offline-source')
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskRelease=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_RELEASE_20261011.json') -Raw|ConvertFrom-Json
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') (Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_RELEASE_20261011.json')
if($LASTEXITCODE){throw 'Vorbereiteten Release vor Sicherung nicht bestätigt'}
$taskWork=[IO.Path]::GetFullPath($taskRelease.releaseDirectory)
$taskParent=Join-Path $taskWork ('logs\checkpoints\'+$taskRelease.buildId)
$taskDestination=Join-Path $taskParent $SnapshotName
$taskZipPath=Join-Path $taskParent ($SnapshotName+'.zip')
$taskReportPath=Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_OFFLINE_SOURCE_CHECKPOINT_20261011.json'
if(Test-Path -LiteralPath $taskDestination){throw 'Quellencheckpoint existiert bereits; kein erneutes Schreiben'}
if((Test-Path -LiteralPath $taskZipPath) -or (Test-Path -LiteralPath $taskReportPath)){throw 'Archiv oder Beleg existiert bereits'}
New-Item -ItemType Directory -Path $taskDestination|Out-Null
$taskDirectories=@('src','extension','scripts','test','docs','node_modules')
$taskFiles=@('package.json','package-lock.json','build-info.json','build.ps1','README.md')
foreach($taskName in $taskDirectories){
 $taskSource=Join-Path $taskWork $taskName
 if(@(Get-ChildItem -LiteralPath $taskSource -Recurse -Force -Attributes ReparsePoint -ErrorAction Stop).Count){throw 'Verknüpfung im Quellen-/Dependency-Baum; Scope zuerst prüfen'}
 Copy-Item -LiteralPath $taskSource -Destination (Join-Path $taskDestination $taskName) -Recurse -ErrorAction Stop
}
foreach($taskName in $taskFiles){Copy-Item -LiteralPath (Join-Path $taskWork $taskName) -Destination (Join-Path $taskDestination $taskName) -ErrorAction Stop}
$taskDist=Join-Path $taskDestination 'dist';New-Item -ItemType Directory -Path $taskDist|Out-Null
Copy-Item -LiteralPath $taskRelease.immutableCheckpoint -Destination (Join-Path $taskDist 'Bitwig-API-MCP.bwextension')
Copy-Item -LiteralPath (Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_RELEASE_20261011.json') -Destination (Join-Path $taskDestination 'PREPARED_RELEASE_REFERENCE.json')
$taskFileProof=@()
foreach($taskItem in @(Get-ChildItem -LiteralPath $taskDestination -Recurse -File -Force|Sort-Object FullName)){
 $taskRelative=[IO.Path]::GetRelativePath($taskDestination,$taskItem.FullName).Replace('\','/')
 $taskOriginal=if($taskRelative -eq 'PREPARED_RELEASE_REFERENCE.json'){Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_RELEASE_20261011.json'}elseif($taskRelative -eq 'dist/Bitwig-API-MCP.bwextension'){$taskRelease.immutableCheckpoint}else{Join-Path $taskWork $taskRelative.Replace('/','\')}
 $taskSha=(Get-FileHash -LiteralPath $taskItem.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
 if((Get-FileHash -LiteralPath $taskOriginal -Algorithm SHA256).Hash.ToLowerInvariant() -ne $taskSha){throw 'Quellkopie weicht ab'}
 $taskFileProof+=@{path=$taskRelative;sha256=$taskSha;bytes=$taskItem.Length}
}
$taskFileProof|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $taskDestination 'OFFLINE_SOURCE_FILE_HASHES.json') -Encoding utf8
& node (Join-Path $PSScriptRoot 'verify-checkpoint-source-readonly.mjs') $taskDestination
if($LASTEXITCODE){throw 'Kopierte Source-/Lock-/SDK-Identität nicht bestätigt'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($taskDestination,$taskZipPath,[IO.Compression.CompressionLevel]::Optimal,$false)
$taskZip=[IO.Compression.ZipFile]::OpenRead($taskZipPath)
$taskCompared=0
try{
 foreach($taskProof in $taskFileProof){
  $taskEntry=$taskZip.GetEntry($taskProof.path);if(!$taskEntry -or $taskEntry.Length -ne $taskProof.bytes){throw 'ZIP-Datei fehlt oder Größe abweichend'}
  $taskStream=$taskEntry.Open();$taskHasher=[Security.Cryptography.SHA256]::Create()
  try{$taskSha=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if($taskSha -ne $taskProof.sha256){throw 'ZIP-Datei nicht bytebestätigt'};$taskCompared++
 }
 if(@($taskZip.Entries|Where-Object {!$_.FullName.EndsWith('/')}).Count -ne $taskFileProof.Count+1){throw 'ZIP-Dateimenge abweichend'}
}finally{$taskZip.Dispose()}
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') (Join-Path $taskRoot 'docs\PRODUCTION_FILE_CLIPS_FINAL_RELEASE_20261011.json')
if($LASTEXITCODE){throw 'Gemeinsame Originalsource seit Sicherung verändert'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OFFLINE_SOURCE_DEPENDENCY_ARCHIVE_BYTE_PARITY_PASS_RUNTIME_PENDING';buildId=$taskRelease.buildId;sourceSnapshot=$taskDestination;zip=$taskZipPath;zipSha256=(Get-FileHash -LiteralPath $taskZipPath).Hash.ToLowerInvariant();zipBytes=(Get-Item -LiteralPath $taskZipPath).Length;comparedFiles=$taskCompared;dependencyFiles=@($taskFileProof|Where-Object path -like 'node_modules/*').Count;sourceFilesPlusLock=$taskRelease.sourceFilesPlusLock;nativeExtensionSha256=$taskRelease.archiveSha256;includesCurrentNativeArchive=$true;includesInstalledDependencies=$true;offlineStartupVerified=$false;nativeVerified=$false;isSourceBackupNotDevelopmentBranch=$true;installationChanged=$false;securityChanged=$false;fullGoalComplete=$false}
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport|ConvertTo-Json -Compress -Depth 3


