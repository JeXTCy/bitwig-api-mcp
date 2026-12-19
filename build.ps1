[CmdletBinding()]
param([string]$JdkHome='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',[string]$BitwigHome='C:\Program Files\Bitwig Studio')
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
$taskRequiredFolders=@('src','test','extension','scripts','docs')
$taskRequiredFiles=@('README.md','package.json','package-lock.json','.gitignore','build.ps1','build\gson-2.13.2.jar')
foreach($taskFolder in $taskRequiredFolders){if(!(Test-Path -LiteralPath (Join-Path $taskRelease.releaseDirectory $taskFolder) -PathType Container)){throw ('Erforderlicher Buildordner fehlt: '+$taskFolder)}}
foreach($taskFile in $taskRequiredFiles){if(!(Test-Path -LiteralPath (Join-Path $taskRelease.releaseDirectory $taskFile) -PathType Leaf)){throw ('Erforderliche Builddatei fehlt: '+$taskFile)}}
$taskManifestPath=Join-Path $PSScriptRoot 'docs\CURRENT_RELEASE.json'
$taskManifestHashBefore=(Get-FileHash -LiteralPath $taskManifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
$taskInstalledHashBefore=Get-CurrentReleaseInstalledHash $taskRelease.extensionDestination
# Rebuild in a new directory; never overwrite the pinned archive.
$taskBuildDirectory=Join-Path $PSScriptRoot ('builds\current-release-'+[guid]::NewGuid().ToString('N'))
$taskResolved=[IO.Path]::GetFullPath($taskBuildDirectory)
if(!$taskResolved.StartsWith([IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'builds'))+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Buildpfad außerhalb des Projekts'}
New-Item -ItemType Directory -Path $taskBuildDirectory -ErrorAction Stop|Out-Null
foreach($taskFolder in $taskRequiredFolders){Copy-Item -LiteralPath (Join-Path $taskRelease.releaseDirectory $taskFolder) -Destination (Join-Path $taskBuildDirectory $taskFolder) -Recurse -ErrorAction Stop}
foreach($taskFile in @('README.md','package.json','package-lock.json','.gitignore','build.ps1')){Copy-Item -LiteralPath (Join-Path $taskRelease.releaseDirectory $taskFile) -Destination (Join-Path $taskBuildDirectory $taskFile) -ErrorAction Stop}
# Deployment helpers are optional for a source rebuild and are never executed here.
$taskCopiedOptionalHelpers=@()
$taskMissingOptionalHelpers=@()
foreach($taskFile in @('install.ps1','start-test.ps1','test-bitwig-mcp.ps1')){
 $taskHelper=Join-Path $taskRelease.releaseDirectory $taskFile
 if(Test-Path -LiteralPath $taskHelper -PathType Leaf){Copy-Item -LiteralPath $taskHelper -Destination (Join-Path $taskBuildDirectory $taskFile) -ErrorAction Stop;$taskCopiedOptionalHelpers+=$taskFile}
 else {$taskMissingOptionalHelpers+=$taskFile}
}
New-Item -ItemType Directory -Path (Join-Path $taskBuildDirectory 'build'),(Join-Path $taskBuildDirectory 'logs')|Out-Null
Copy-Item -LiteralPath (Join-Path $taskRelease.releaseDirectory 'build\gson-2.13.2.jar') -Destination (Join-Path $taskBuildDirectory 'build\gson-2.13.2.jar') -ErrorAction Stop
& (Join-Path $taskBuildDirectory 'build.ps1') -JdkHome $JdkHome -BitwigHome $BitwigHome
if($LASTEXITCODE){throw ('Isolierter Buildprozess fehlgeschlagen: Exitcode '+$LASTEXITCODE)}
$taskBuilt=Get-Content -Raw -LiteralPath (Join-Path $taskBuildDirectory 'build-info.json')|ConvertFrom-Json
if($taskBuilt.buildId -ne $taskRelease.buildId){throw 'Neu gebauter Quellstand stimmt nicht mit aktuellem Release überein'}
$taskArchive=Join-Path $taskBuildDirectory 'dist\Bitwig-API-MCP.bwextension'
$taskPinnedUnchanged=(Get-FileHash -LiteralPath $taskRelease.archive).Hash.ToLowerInvariant() -eq $taskRelease.archiveSha256
if(!$taskPinnedUnchanged){throw 'Gepinntes Archiv während Rebuild verändert'}
$taskManifestHashAfter=(Get-FileHash -LiteralPath $taskManifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
$taskInstalledHashAfter=Get-CurrentReleaseInstalledHash $taskRelease.extensionDestination
if($taskManifestHashAfter -ne $taskManifestHashBefore){throw 'Auswahlmanifest während Rebuild verändert'}
if($taskInstalledHashAfter -ne $taskInstalledHashBefore){throw 'Installierte Zieldatei während Rebuild verändert; keine automatische Rückstellung'}
[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='CURRENT_SOURCE_REBUILT_IN_SEPARATE_DIRECTORY';buildId=$taskBuilt.buildId;directory=$taskBuildDirectory;archive=$taskArchive;archiveSha256=(Get-FileHash -LiteralPath $taskArchive -Algorithm SHA256).Hash.ToLowerInvariant();archiveBytes=(Get-Item -LiteralPath $taskArchive).Length;pinnedArchiveUnchanged=$taskPinnedUnchanged;currentManifestSha256Before=$taskManifestHashBefore;currentManifestSha256After=$taskManifestHashAfter;installedSha256Before=$taskInstalledHashBefore;installedSha256After=$taskInstalledHashAfter;optionalHelpersCopied=$taskCopiedOptionalHelpers;optionalHelpersMissing=$taskMissingOptionalHelpers;deploymentHelpersExecuted=$false;installedAutomatically=$false}|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $PSScriptRoot 'docs\CURRENT_RELEASE_REBUILD.json') -Encoding utf8
Write-Output ('Aktueller Quellstand neu gebaut: '+$taskArchive)
Write-Output 'Der installierte Release und sein geprüftes Archiv wurden nicht ersetzt.'
