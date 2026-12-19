[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE.json')|ConvertFrom-Json
$taskRebuild=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_REBUILD.json')|ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskOriginal=[IO.Compression.ZipFile]::OpenRead($taskRelease.archive)
$taskNew=[IO.Compression.ZipFile]::OpenRead($taskRebuild.archive)
try{
 $taskClasses=@($taskOriginal.Entries|Where-Object FullName -like '*.class')
 $taskOther=@($taskNew.Entries|Where-Object FullName -like '*.class')
 if($taskClasses.Count -ne $taskOther.Count){throw 'Klassenmenge im Rebuild abweichend'}
 $taskChecks=0
 foreach($taskClass in $taskClasses){
  if($taskClass.FullName -match '^com/bitwig/' -or $taskClass.FullName -match 'Test[^/]*\.class$'){throw 'Bitwig- oder Testklasse im Releasearchiv'}
  $taskMatching=$taskNew.GetEntry($taskClass.FullName);if(!$taskMatching){throw 'Kompilierte Klasse im Rebuild fehlt'}
  $taskHash=[Security.Cryptography.SHA256]::Create()
  try{$taskStream=$taskClass.Open();try{$taskFirst=[Convert]::ToHexString($taskHash.ComputeHash($taskStream))}finally{$taskStream.Dispose()};$taskStream=$taskMatching.Open();try{$taskSecond=[Convert]::ToHexString($taskHash.ComputeHash($taskStream))}finally{$taskStream.Dispose()}}finally{$taskHash.Dispose()}
  if($taskFirst -ne $taskSecond){throw ('Kompilierter Code abweichend: '+$taskClass.FullName)}
  $taskChecks++
 }
 [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_RELEASE_REBUILD_CLASS_BYTES_IDENTICAL';buildId=$taskRelease.buildId;compiledClassesCompared=$taskChecks;originalArchiveSha256=(Get-FileHash -LiteralPath $taskRelease.archive).Hash.ToLowerInvariant();rebuiltArchiveSha256=(Get-FileHash -LiteralPath $taskRebuild.archive).Hash.ToLowerInvariant();sourceHashSame=$true;installedAutomatically=$false;scope='Same compiled class names and bytes; archive metadata/resources may differ. No Bitwig execution proof.'}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_ARCHIVE_CODE_PARITY.json') -Encoding utf8
}finally{$taskOriginal.Dispose();$taskNew.Dispose()}
Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs\CURRENT_RELEASE_ARCHIVE_CODE_PARITY.json')
