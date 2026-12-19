[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$taskRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskNew=Join-Path $taskRoot 'release-candidates/note-cell-readback-20261009'
$taskRelease=Get-Content -Raw -LiteralPath (Join-Path $taskRoot 'docs/CURRENT_RELEASE.json')|ConvertFrom-Json
if($taskRelease.buildId -ne '95354bf1b799b47ca73999f1552d7daab9ecf541a44d2d13505920a25f3addb6'){throw 'Unexpected production release'}
$taskInfo=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build-info.json')|ConvertFrom-Json
$taskLog=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'logs/note-cell-build-final.log')
foreach($taskNeedle in @('tests 416','pass 416','fail 0','NoteCellsTest PASS: 60 checks','"modules":122','"filesPlusDependencyLock":128','"status":"SOURCE_HASH_PASS"')){if(!$taskLog.Contains($taskNeedle)){throw ('Missing final validation: '+$taskNeedle)}}
$taskBuildScript=Get-Content -Raw -LiteralPath (Join-Path $taskNew 'build.ps1')
$taskClasses=@([regex]::Matches($taskBuildScript,'de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)').Groups|Where-Object Name -eq '1'|ForEach-Object Value)+@([regex]::Matches($taskBuildScript,"([A-Za-z0-9]+Test)='").Groups|Where-Object Name -eq '1'|ForEach-Object Value)|Sort-Object -Unique
if(@($taskClasses).Count -ne 29){throw ('Expected29 required Java test classes, got '+@($taskClasses).Count)}
foreach($taskClass in $taskClasses){if($taskLog -notmatch ('(?m)^'+[regex]::Escape($taskClass)+' PASS')){throw ('Missing Java class PASS: '+$taskClass)}}
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-TaskArchive([string]$taskPath){
 $taskZip=[IO.Compression.ZipFile]::OpenRead($taskPath);$taskValues=[ordered]@{}
 try{foreach($taskEntry in $taskZip.Entries){if($taskEntry.FullName.EndsWith('/')){continue};$taskStream=$taskEntry.Open();try{$taskValues[$taskEntry.FullName]=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose()}}}finally{$taskZip.Dispose()}
 return ,$taskValues
}
$taskBaseEntries=Read-TaskArchive $taskRelease.archive
$taskArchive=Join-Path $taskNew 'dist/Bitwig-API-MCP.bwextension'
$taskNewEntries=Read-TaskArchive $taskArchive
$taskAllowed=@('build-info.json','api-inventory.json','de/jextcy/bitwigmcp/Extension.class','de/jextcy/bitwigmcp/NoteGridScopes.class','de/jextcy/bitwigmcp/NoteGridScopes$Readback.class','de/jextcy/bitwigmcp/NoteGridScopes$Cell.class')
$taskChanges=@();$taskSame=0
foreach($taskName in @(@($taskBaseEntries.Keys)+@($taskNewEntries.Keys)|Sort-Object -Unique)){
 if($taskBaseEntries[$taskName] -eq $taskNewEntries[$taskName]){$taskSame++;continue}
 if($taskName -notin $taskAllowed){throw ('Unexpected archive delta: '+$taskName)}
 $taskChanges+=@{name=$taskName;beforeSha256=$taskBaseEntries[$taskName];afterSha256=$taskNewEntries[$taskName]}
}
if(@($taskChanges).Count -ne 6){throw 'Expected six explicit archive deltas'}
$taskSha={param($taskPath)(Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant()}
if((& $taskSha $taskRelease.archive) -ne $taskRelease.archiveSha256 -or (& $taskSha $taskRelease.extensionDestination) -ne $taskRelease.archiveSha256){throw 'Production archive changed'}
$taskHealth=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -TimeoutSec 5
$taskVersion=Invoke-RestMethod -Uri 'http://127.0.0.1:8875/version' -TimeoutSec 5
if(!$taskHealth.bitwigConnected -or !$taskHealth.buildMatches -or $taskHealth.state.buildId -ne $taskRelease.buildId -or $taskVersion.buildId -ne $taskRelease.buildId -or $taskHealth.state.projectName -ne 'New 1'){throw 'Production runtime differs'}
$taskReceipt=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NOTE_CELL_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS';candidateBuildId=$taskInfo.buildId;archive=$taskArchive;archiveSha256=(& $taskSha $taskArchive);archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;nodeTests=416;javaTestClasses=@($taskClasses).Count;javaClasses=$taskClasses;newJavaChecks=60;syntaxModules=122;sourceFilesPlusLock=128;identicalArchiveEntries=$taskSame;archiveDeltas=$taskChanges;fullBuildLogSha256=(& $taskSha (Join-Path $taskNew 'logs/note-cell-build-final.log'));targetedLogSha256=(& $taskSha (Join-Path $taskNew 'logs/note-cell-targeted-final.log'));targetedNodeTests=10;productionBuildId=$taskRelease.buildId;productionExtensionInstanceId=$taskHealth.state.extensionInstanceId;productionProjectName=$taskHealth.state.projectName;installedArchiveUnchanged=$true;candidateInstalled=$false;candidateStarted=$false;nativeCellReadbackVerified=$false;absoluteNoteTimesVerified=$false;fullGoalComplete=$false}
$taskOutput=Join-Path $taskRoot 'docs/NOTE_CELL_CANDIDATE_VERIFICATION.json'
if(Test-Path -LiteralPath $taskOutput){throw 'Evidence output exists; do not overwrite'}
$taskReceipt | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $taskOutput -Encoding utf8
Write-Output ($taskReceipt|ConvertTo-Json -Depth 8 -Compress)
