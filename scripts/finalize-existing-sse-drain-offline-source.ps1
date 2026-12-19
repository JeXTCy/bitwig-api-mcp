[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskRelease=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\COMMON_SSE_DRAIN_RELEASE.json') -Raw|ConvertFrom-Json
$taskWork=[IO.Path]::GetFullPath($taskRelease.releaseDirectory)
$taskDestination=Join-Path $taskWork ('logs\checkpoints\'+$taskRelease.buildId+'\offline-source')
$taskZipPath=$taskDestination+'.zip'
$taskReportPath=Join-Path $taskRoot 'docs\COMMON_SSE_DRAIN_OFFLINE_SOURCE_CHECKPOINT.json'
if((Test-Path -LiteralPath $taskZipPath) -or (Test-Path -LiteralPath $taskReportPath)){throw 'Finalisierung bereits ausgeführt'}
$taskFileProof=Get-Content -LiteralPath (Join-Path $taskDestination 'OFFLINE_SOURCE_FILE_HASHES.json') -Raw|ConvertFrom-Json
foreach($taskProof in $taskFileProof){
 $taskFile=Join-Path $taskDestination $taskProof.path
 if((Get-Item -LiteralPath $taskFile).Length -ne $taskProof.bytes -or (Get-FileHash -LiteralPath $taskFile).Hash.ToLowerInvariant() -ne $taskProof.sha256){throw 'Vorhandene Quellkopie nicht bestätigt'}
}
if(@(Get-ChildItem -LiteralPath $taskDestination -Recurse -File).Count -ne $taskFileProof.Count+1){throw 'Dateimenge seit Kopie geändert'}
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
& node (Join-Path $taskRoot 'scripts\check-current-release.mjs') (Join-Path $taskRoot 'docs\COMMON_SSE_DRAIN_RELEASE.json')
if($LASTEXITCODE){throw 'Gemeinsame Originalsource seit Sicherung verändert'}
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='OFFLINE_SOURCE_DEPENDENCY_ARCHIVE_BYTE_PARITY_PASS_RUNTIME_PENDING';buildId=$taskRelease.buildId;sourceSnapshot=$taskDestination;zip=$taskZipPath;zipSha256=(Get-FileHash -LiteralPath $taskZipPath).Hash.ToLowerInvariant();zipBytes=(Get-Item -LiteralPath $taskZipPath).Length;comparedFiles=$taskCompared;dependencyFiles=@($taskFileProof|Where-Object path -like 'node_modules/*').Count;sourceFilesPlusLock=$taskRelease.sourceFilesPlusLock;nativeExtensionSha256=$taskRelease.archiveSha256;includesCurrentNativeArchive=$true;includesInstalledDependencies=$true;offlineStartupVerified=$false;nativeVerified=$false;isSourceBackupNotDevelopmentBranch=$true;installationChanged=$false;securityChanged=$false;fullGoalComplete=$false}
$taskReport|ConvertTo-Json -Depth 4|Set-Content -LiteralPath $taskReportPath -Encoding utf8
$taskReport|ConvertTo-Json -Compress -Depth 3
