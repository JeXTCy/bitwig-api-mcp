[CmdletBinding()]
param([string]$Endpoint='http://127.0.0.1:8875')
$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=Join-Path $taskRoot 'dist\Bitwig-API-MCP.bwextension'
$zip=[System.IO.Compression.ZipFile]::OpenRead($archive)
function Read-ZipText([string]$Name){$entry=$zip.GetEntry($Name);if(!$entry){throw "Archiveintrag fehlt: $Name"};$reader=[System.IO.StreamReader]::new($entry.Open());try{$reader.ReadToEnd()}finally{$reader.Dispose()}}
try {
  $provider=(Read-ZipText 'META-INF/services/com.bitwig.extension.ExtensionDefinition').Trim()
  $packagedBuild=(Read-ZipText 'build-info.json')|ConvertFrom-Json
  $localBuild=Get-Content -LiteralPath (Join-Path $taskRoot 'build-info.json') -Raw|ConvertFrom-Json
  $remoteVersion=Invoke-RestMethod "$Endpoint/version"
  $health=Invoke-RestMethod "$Endpoint/health"
  $inventory=Get-Content -LiteralPath (Join-Path $taskRoot 'docs\api-inventory.json') -Raw|ConvertFrom-Json
  $report=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');archive=$archive;sha256=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash;provider=$provider;buildId=$packagedBuild.buildId;archiveMatchesSource=($packagedBuild.buildId -eq $localBuild.buildId);httpMatchesSource=($remoteVersion.buildId -eq $localBuild.buildId);licensePresent=($null -ne $zip.GetEntry('GSON_LICENSE.txt'));notesClassPresent=($null -ne $zip.GetEntry('de/jextcy/bitwigmcp/Notes.class'));bitwigClassesBundled=@($zip.Entries|Where-Object{$_.FullName -like 'com/bitwig/*'}).Count;testClassesBundled=@($zip.Entries|Where-Object{$_.FullName -match 'GraphTest|NotesTest|ApiInventory\.class'}).Count;extensionInstalled=(Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'));bitwigConnected=$health.bitwigConnected;buildMatches=$health.buildMatches;latestProtocolVersion=$remoteVersion.latestProtocolVersion;reflectedMethodRows=$inventory.reflectedMethodRows;documentedMethodRows=$inventory.methodCount;serverPid=[int](Get-Content -LiteralPath (Join-Path $taskRoot 'logs\server.pid'))}
  if($provider -ne 'de.jextcy.bitwigmcp.Definition' -or !$report.archiveMatchesSource -or !$report.httpMatchesSource -or !$report.licensePresent -or $report.bitwigClassesBundled -or $report.testClassesBundled){throw 'Archiv- oder Build-Abgleich fehlgeschlagen'}
  $report.testClassesBundled=@($zip.Entries|Where-Object{$_.FullName -match '(?:Test(?:\$[^/]*)?|ApiInventory)\.class$'}).Count
  if($report.testClassesBundled){throw 'Testklasse im Laufzeitarchiv'}
  $installedArchive=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension'
  $report.installedSha256=(Get-FileHash -LiteralPath $installedArchive -Algorithm SHA256).Hash
  $report.installedArchiveMatches=($report.installedSha256 -eq $report.sha256)
  if(!$report.installedArchiveMatches){throw 'Installiertes Archiv stimmt nicht mit gebautem Archiv überein'}
  if(!$report.bitwigConnected -or !$report.buildMatches){throw 'Bitwig-Host nicht mit identischem aktuellem Build verbunden; nach Host-Reload erneut lesen'}
  $report|ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $taskRoot 'docs\BUILD_VERIFICATION.json') -Encoding utf8
  $report|ConvertTo-Json -Depth 6
}finally{$zip.Dispose()}
