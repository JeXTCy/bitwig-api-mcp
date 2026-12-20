[CmdletBinding()]
param(
  [string]$JdkHome = 'C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',
  [string]$BitwigHome = 'C:\Program Files\Bitwig Studio',
  [string]$TemplateArchive = '',
  [string]$OutputDirectory = ''
)

$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$allowedBuildRoot = [IO.Path]::GetFullPath((Join-Path $root 'builds'))
$compiler = Join-Path $JdkHome 'bin\javac.exe'
$java = Join-Path $JdkHome 'bin\java.exe'
$bitwigBin = Join-Path $BitwigHome 'bin'
$bitwigApiJar = Join-Path $bitwigBin 'bitwig.jar'
$bitwigLibrariesJar = Join-Path $bitwigBin 'libs.jar'
$buildInfoPath = Join-Path $root 'build-info.json'
$packageLockPath = Join-Path $root 'package-lock.json'

if ([string]::IsNullOrWhiteSpace($TemplateArchive)) {
  $TemplateArchive = Join-Path $root 'drafts\strict-pressure-note-evidence-20261021\runtime\Bitwig-API-MCP.bwextension'
}
$TemplateArchive = [IO.Path]::GetFullPath($TemplateArchive)
$expectedTemplateHash = 'dea084d4a46251db5445e259239adcb7d04b4537cd0eba243bf0105c9d2e794d'

foreach ($path in @($compiler, $java, $bitwigApiJar, $bitwigLibrariesJar, $TemplateArchive, $packageLockPath)) {
  if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw "Required build input is missing: $path" }
}

if (!(Test-Path -LiteralPath $buildInfoPath -PathType Leaf)) { throw 'build-info.json is missing.' }
$previousBuildMetadataBytes = [IO.File]::ReadAllBytes($buildInfoPath)
$templateHash = (Get-FileHash -LiteralPath $TemplateArchive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($templateHash -ne $expectedTemplateHash) { throw "Unexpected API-25 template archive hash: $templateHash" }

& node (Join-Path $root 'scripts\build-info.mjs')
if ($LASTEXITCODE -ne 0) { throw "Build identity calculation failed: $LASTEXITCODE" }
$buildInfo = Get-Content -LiteralPath $buildInfoPath -Raw | ConvertFrom-Json
if ($buildInfo.requiredApiVersion -ne 25) { throw 'Source metadata does not require Bitwig API 25.' }
if ($buildInfo.nativeExtensionBuildId -ne $buildInfo.buildId) { throw 'Source and native extension build identities differ.' }
if ($buildInfo.nodePatchNativeAcceptancePassed -ne $false) { throw 'Offline build must not set native acceptance.' }

if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
  $OutputDirectory = Join-Path $allowedBuildRoot ('main-full191-' + $buildInfo.buildId + '-' + [guid]::NewGuid().ToString('N'))
} else {
  $OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
}
$OutputDirectory = [IO.Path]::GetFullPath($OutputDirectory)
$buildRootPrefix = $allowedBuildRoot + [IO.Path]::DirectorySeparatorChar
if (!$OutputDirectory.StartsWith($buildRootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Build output must stay inside the project builds directory.'
}
if (Test-Path -LiteralPath $OutputDirectory) { throw "Build output already exists: $OutputDirectory" }
New-Item -ItemType Directory -Path $OutputDirectory -ErrorAction Stop | Out-Null
[IO.File]::WriteAllBytes((Join-Path $OutputDirectory 'build-info.before.json'), $previousBuildMetadataBytes)

$classesRoot = Join-Path $OutputDirectory 'classes'
$mainClasses = Join-Path $classesRoot 'main'
$testClasses = Join-Path $classesRoot 'test'
$dist = Join-Path $OutputDirectory 'dist'
$logPath = Join-Path $OutputDirectory 'build.log'
New-Item -ItemType Directory -Path $mainClasses, $testClasses, $dist -ErrorAction Stop | Out-Null
$buildStartedAt = [DateTime]::UtcNow.ToString('o')
$sourceManifestPath = Join-Path $OutputDirectory 'source-manifest.json'
$sourceManifest = & node (Join-Path $root 'scripts\full192-source-identity.mjs') --verify
if ($LASTEXITCODE -ne 0) { throw 'Source identity changed before the build started.' }
$sourceManifest | Set-Content -LiteralPath $sourceManifestPath -Encoding utf8
$buildClassPath = @($bitwigApiJar, $bitwigLibrariesJar, $TemplateArchive) -join [IO.Path]::PathSeparator

$mainSources = @(Get-ChildItem -LiteralPath (Join-Path $root 'extension\src\main\java') -Recurse -File -Filter '*.java' | ForEach-Object FullName)
$testSources = @(Get-ChildItem -LiteralPath (Join-Path $root 'extension\src\test\java') -Recurse -File -Filter '*.java' | ForEach-Object FullName)
$inspectReceiptTestSource = Join-Path $root 'checks\full192-inspect-receipt-production-20261102\InspectApplicationReceiptProductionTest.java'
if (!(Test-Path -LiteralPath $inspectReceiptTestSource -PathType Leaf)) { throw 'Full192 Inspect production regression source is missing.' }
$testSources += $inspectReceiptTestSource
if ($mainSources.Count -lt 100) { throw "Full API-25 source set is incomplete: $($mainSources.Count) main Java sources." }
if ($testSources.Count -lt 15) { throw "Full API-25 test set is incomplete: $($testSources.Count) Java test sources." }

$audioToolRoot = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0-full_build\bin'
$audioFfprobe = Join-Path $audioToolRoot 'ffprobe.exe'
$audioFfmpeg = Join-Path $audioToolRoot 'ffmpeg.exe'
$expectedFfprobeSha256 = '51e0780cd881f83749b029ed716cbb841c2eac6289f418050f2f2961b158896b'
$expectedFfmpegSha256 = '05f4251bce9293c2ab492cb17ca7724a0ffd0d06c881ba2ee83b82a89c2fc740'
foreach ($audioTool in @(
  @{ Path = $audioFfprobe; Sha256 = $expectedFfprobeSha256 },
  @{ Path = $audioFfmpeg; Sha256 = $expectedFfmpegSha256 }
)) {
  if (!(Test-Path -LiteralPath $audioTool.Path -PathType Leaf)) { throw "Pinned local Full192 audio test tool is missing: $($audioTool.Path)" }
  if ((Get-FileHash -LiteralPath $audioTool.Path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $audioTool.Sha256) {
    throw "Pinned local Full192 audio test tool hash mismatch: $($audioTool.Path)"
  }
}
$previousAudioFfprobe = $env:FULL192_AUDIO_HTTP_FFPROBE
$previousAudioFfmpeg = $env:FULL192_AUDIO_HTTP_FFMPEG
try {
  $env:FULL192_AUDIO_HTTP_FFPROBE = $audioFfprobe
  $env:FULL192_AUDIO_HTTP_FFMPEG = $audioFfmpeg
  & npm run check:integration 2>&1 | Tee-Object -FilePath $logPath
  if ($LASTEXITCODE -ne 0) { throw "Full191 offline HTTP integration failed: $LASTEXITCODE" }
} finally {
  $env:FULL192_AUDIO_HTTP_FFPROBE = $previousAudioFfprobe
  $env:FULL192_AUDIO_HTTP_FFMPEG = $previousAudioFfmpeg
}
& npm run test:handlers:core 2>&1 | Tee-Object -FilePath $logPath -Append
if ($LASTEXITCODE -ne 0) { throw "Full191 core handler tests failed: $LASTEXITCODE" }

& $compiler -proc:none --release 21 -encoding UTF-8 -classpath $buildClassPath -d $mainClasses $mainSources 2>&1 | Tee-Object -FilePath $logPath -Append
if ($LASTEXITCODE -ne 0) { throw "API-25 Java production compilation failed: $LASTEXITCODE" }
$testClassPath = @($mainClasses, $buildClassPath) -join [IO.Path]::PathSeparator
& $compiler -proc:none --release 21 -encoding UTF-8 -classpath $testClassPath -d $testClasses $testSources 2>&1 | Tee-Object -FilePath $logPath -Append
if ($LASTEXITCODE -ne 0) { throw "API-25 Java test compilation failed: $LASTEXITCODE" }

$testRunClassPath = @($testClasses, $testClassPath) -join [IO.Path]::PathSeparator
$javaTestEntrypoints = @(
  'de.jextcy.bitwigmcp.GraphTest',
  'de.jextcy.bitwigmcp.InspectApplicationReceiptProductionTest',
  'de.jextcy.bitwigmcp.ClipPlaybackSettingsSafetyTest',
  'de.jextcy.bitwigmcp.SendValueStateSafetyTest',
  'de.jextcy.bitwigmcp.MasterRecordingSafetyTest',
  'de.jextcy.bitwigmcp.LauncherFileImportSafetyTest',
  'de.jextcy.bitwigmcp.LauncherFileImportPositiveSafetyTest',
  'de.jextcy.bitwigmcp.MidiNoteLifecycleSafetyTest',
  'de.jextcy.bitwigmcp.GrooveProfileSafetyTest',
  'de.jextcy.bitwigmcp.DeviceParentNavigationPositiveSafetyTest',
  'de.jextcy.bitwigmcp.SiblingCommitChainPositiveSafetyTest',
  'de.jextcy.bitwigmcp.ProjectMixSafetyTest',
  'de.jextcy.bitwigmcp.ProjectMixPositiveApi25ProxyTest',
  'de.jextcy.bitwigmcp.PunchRecordingRegionSafetyTest',
  'de.jextcy.bitwigmcp.CueStructurePositiveSafetyTest',
  'de.jextcy.bitwigmcp.CueLaunchPositiveSafetyTest',
  'de.jextcy.bitwigmcp.WorkspaceUiPositiveSafetyTest',
  'de.jextcy.bitwigmcp.TransportAutomationPositiveSafetyTest',
  'de.jextcy.bitwigmcp.ParameterAutomationSafetyTest',
  'de.jextcy.bitwigmcp.TransportControlTest',
  'de.jextcy.bitwigmcp.TransportPreferencesPositiveSafetyTest',
  'de.jextcy.bitwigmcp.NotesTest',
  'de.jextcy.bitwigmcp.WriteNotesApi25ProxyTest',
  'de.jextcy.bitwigmcp.NoteEditApi25ProxyTest',
  'de.jextcy.bitwigmcp.NoteDeleteApi25ProxyTest',
  'de.jextcy.bitwigmcp.DevicePresetsApi25ProxyTest',
  'de.jextcy.bitwigmcp.CursorDeviceControlsApi25ProxyTest',
  'de.jextcy.bitwigmcp.NoteInputTranslationApi25ProxyTest',
  'de.jextcy.bitwigmcp.ConfigureSendApi25ProxyTest',
  'de.jextcy.bitwigmcp.CreateTrackApi25ProxyTest',
  'de.jextcy.bitwigmcp.SendValueApi25ProxyTest',
  'de.jextcy.bitwigmcp.TrackPropertyApi25ProxyTest',
  'de.jextcy.bitwigmcp.SetDirectParameterApi25ProxyTest',
  'de.jextcy.bitwigmcp.CancelBrowserApi25ProxyTest',
  'de.jextcy.bitwigmcp.SetArrangerLoopApi25ProxyTest',
  'de.jextcy.bitwigmcp.ActionsApi25ProxyTest',
  'de.jextcy.bitwigmcp.ClipPlaybackSettingApi25ProxyTest',
  'de.jextcy.bitwigmcp.SendBankStateApi25ProxyTest',
  'de.jextcy.bitwigmcp.SelectNoteApi25ProxyTest',
  'de.jextcy.bitwigmcp.GetClipPlaybackSettingsApi25ProxyTest',
  'de.jextcy.bitwigmcp.ClipPlayheadApi25ProxyTest',
  'de.jextcy.bitwigmcp.LauncherActivityApi25ProxyTest',
  'de.jextcy.bitwigmcp.LauncherDefaultsApi25ProxyTest',
  'de.jextcy.bitwigmcp.CreateSceneApi25ProxyTest',
  'de.jextcy.bitwigmcp.CreateNoteClipApi25ProxyTest',
  'de.jextcy.bitwigmcp.TransportPreferencesRecordingApi25ProxyTest',
  'de.jextcy.bitwigmcp.PerformanceMixStateApi25ProxyTest',
  'de.jextcy.bitwigmcp.TrackMonitoringApi25ProxyTest',
  'de.jextcy.bitwigmcp.NetworkEventEnvelopeTest',
  'de.jextcy.bitwigmcp.ScopeProbeReceiptTest',
  'de.jextcy.bitwigmcp.TimeSignatureStatePositiveSafetyTest',
  'de.jextcy.bitwigmcp.ApplicationPanelLayoutInvokePositiveSafetyTest',
  'de.jextcy.bitwigmcp.MidiBindingsPositiveSafetyTest',
  'de.jextcy.bitwigmcp.NoteInputConfigurationPositiveSafetyTest',
  'de.jextcy.bitwigmcp.SessionSnapshotApi25ProxyTest'
)
$scopeProbeReceiptPath = Join-Path $OutputDirectory 'scope-probe-java-receipts.json'
$inspectReceiptPath = Join-Path $OutputDirectory 'inspect-java-receipts.json'
foreach ($testClass in $javaTestEntrypoints) {
  $javaArguments = @('-ea', '-classpath', $testRunClassPath, $testClass)
  if ($testClass -eq 'de.jextcy.bitwigmcp.ScopeProbeReceiptTest') { $javaArguments += $scopeProbeReceiptPath }
  if ($testClass -eq 'de.jextcy.bitwigmcp.InspectApplicationReceiptProductionTest') { $javaArguments += $inspectReceiptPath }
  $testOutput = & $java $javaArguments 2>&1
  $testOutput | Tee-Object -FilePath $logPath -Append
  if ($LASTEXITCODE -ne 0) { throw "Java offline test failed: $testClass ($LASTEXITCODE)" }
}
$previousScopeReceiptEnvironment = $env:FULL192_SCOPE_RECEIPT_JSON
try {
  $env:FULL192_SCOPE_RECEIPT_JSON = $scopeProbeReceiptPath
  & node --test --test-reporter=spec (Join-Path $root 'checks\full192-java-scope-receipt.test.mjs') 2>&1 | Tee-Object -FilePath $logPath -Append
  if ($LASTEXITCODE -ne 0) { throw 'Real Java-to-Node scope receipt contract failed.' }
} finally {
  $env:FULL192_SCOPE_RECEIPT_JSON = $previousScopeReceiptEnvironment
}
$inspectReceipts = Get-Content -Raw -LiteralPath $inspectReceiptPath | ConvertFrom-Json
if ($inspectReceipts.proposalAppliedToProduction -ne $true -or $inspectReceipts.checks -ne 112 -or $inspectReceipts.genericInspectSuccess.success -ne $true -or $inspectReceipts.genericRootGetterUnknown.executionUnknown -ne $true -or $inspectReceipts.genericSwallowedGetterUnknown.executionUnknown -ne $true) {
  throw 'Production Inspect regression did not report the complete expected Java outcomes.'
}
$previousInspectReceiptEnvironment = $env:FULL192_INSPECT_PRODUCTION_RECEIPTS_JSON
try {
  $env:FULL192_INSPECT_PRODUCTION_RECEIPTS_JSON = $inspectReceiptPath
  & node --test --test-reporter=spec --test-concurrency=1 (Join-Path $root 'checks\full192-inspect-node-contract-20261102.test.mjs') 2>&1 | Tee-Object -FilePath $logPath -Append
  if ($LASTEXITCODE -ne 0) { throw 'Full192 Inspect Java-to-Node/MCP contract failed.' }
} finally {
  $env:FULL192_INSPECT_PRODUCTION_RECEIPTS_JSON = $previousInspectReceiptEnvironment
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
function Get-ArchiveFileHashes([string]$Path) {
  $zip = [IO.Compression.ZipFile]::OpenRead($Path)
  $hashes = @{}
  try {
    foreach ($entry in $zip.Entries) {
      if ($entry.FullName.EndsWith('/')) { continue }
      $stream = $entry.Open()
      $sha = [Security.Cryptography.SHA256]::Create()
      try { $hashes[$entry.FullName] = ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
      finally { $sha.Dispose(); $stream.Dispose() }
    }
  } finally { $zip.Dispose() }
  return ,$hashes
}
function Get-CompiledClassHashes([string]$Directory) {
  $hashes = @{}
  foreach ($file in Get-ChildItem -LiteralPath $Directory -Recurse -File -Filter '*.class') {
    $relative = $file.FullName.Substring($Directory.Length + 1).Replace('\', '/')
    $hashes[$relative] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  }
  return ,$hashes
}

$referenceEntries = Get-ArchiveFileHashes $TemplateArchive
$compiledClasses = Get-CompiledClassHashes $mainClasses
$expectedClassDelta = @(
  'de/jextcy/bitwigmcp/ChannelMeterBinding.class',
  'de/jextcy/bitwigmcp/ChannelMeterBinding$Binding.class',
  'de/jextcy/bitwigmcp/ChannelMeterBinding$ScopeUnknown.class',
  'de/jextcy/bitwigmcp/AbsoluteMidiNote.class',
  'de/jextcy/bitwigmcp/AbsoluteMidiNote$Target.class',
  'de/jextcy/bitwigmcp/CommandEvidence.class',
  'de/jextcy/bitwigmcp/CommandEvidence$Frame.class',
  'de/jextcy/bitwigmcp/DeviceContainerNavigation.class',
  'de/jextcy/bitwigmcp/DrumPadMix.class',
  'de/jextcy/bitwigmcp/Extension.class',
  'de/jextcy/bitwigmcp/Extension$Pending.class',
  'de/jextcy/bitwigmcp/Graph.class',
  'de/jextcy/bitwigmcp/MidiBindings.class',
  'de/jextcy/bitwigmcp/NoteGridScopes.class',
  'de/jextcy/bitwigmcp/NoteGridScopes$Cell.class',
  'de/jextcy/bitwigmcp/NoteGridScopes$KeyOrigin.class',
  'de/jextcy/bitwigmcp/NoteGridScopes$Readback.class',
  'de/jextcy/bitwigmcp/NoteOwnerScope.class',
  'de/jextcy/bitwigmcp/NoteOwnerScope$Binding.class',
  'de/jextcy/bitwigmcp/NoteOwnerScope$Selection.class',
  'de/jextcy/bitwigmcp/SelectionCallbackRefresh.class',
  'de/jextcy/bitwigmcp/SelectionCallbackRefresh$Ticket.class',
  'de/jextcy/bitwigmcp/SelectionCallbackRefresh$UncertaintyStage.class',
  # 2026-12-20: init aliases launcherSelection.clipLauncherSlot.* for the inspect receipt.
  'de/jextcy/bitwigmcp/SelectionNoteBinding.class',
  'de/jextcy/bitwigmcp/SelectionWindow.class',
  'de/jextcy/bitwigmcp/SiblingCommitChain.class',
  'de/jextcy/bitwigmcp/TrackBankWindow.class',
  'de/jextcy/bitwigmcp/TrackBankWindow$Operation.class',
  'de/jextcy/bitwigmcp/TrackBankWindow$Operation$1.class',
  'de/jextcy/bitwigmcp/TrackBankWindow$Sample.class',
  'de/jextcy/bitwigmcp/TrackBankWindow$Stamp.class',
  'de/jextcy/bitwigmcp/TrackScopes.class',
  'de/jextcy/bitwigmcp/TransportAutomation$Operation.class'
) | Sort-Object
$expectedAddedClasses = @(
  'de/jextcy/bitwigmcp/AbsoluteMidiNote.class',
  'de/jextcy/bitwigmcp/AbsoluteMidiNote$Target.class',
  'de/jextcy/bitwigmcp/NoteGridScopes$KeyOrigin.class',
  'de/jextcy/bitwigmcp/SelectionCallbackRefresh$UncertaintyStage.class'
)
$referenceProjectClasses = @($referenceEntries.Keys | Where-Object { $_.StartsWith('de/jextcy/bitwigmcp/') -and $_.EndsWith('.class') } | Sort-Object)
$compiledProjectClasses = @($compiledClasses.Keys | Where-Object { $_.StartsWith('de/jextcy/bitwigmcp/') } | Sort-Object)
if ($referenceProjectClasses.Count + $expectedAddedClasses.Count -ne $compiledProjectClasses.Count) {
  throw "Project class inventory differs from the reviewed addition allowlist: archive=$($referenceProjectClasses.Count), expectedAdded=$($expectedAddedClasses.Count), source=$($compiledProjectClasses.Count)."
}
$classDifferences = @()
foreach ($name in @($referenceProjectClasses + $compiledProjectClasses | Sort-Object -Unique)) {
  if (!$compiledClasses.ContainsKey($name) -or !$referenceEntries.ContainsKey($name) -or $compiledClasses[$name] -ne $referenceEntries[$name]) {
    $classDifferences += $name
  }
}
$classDeltaMismatch = @(Compare-Object -ReferenceObject $expectedClassDelta -DifferenceObject @($classDifferences | Sort-Object) -SyncWindow 0)
if ($classDeltaMismatch.Count -ne 0) {
  throw "Compiled API-25 class delta does not match the reviewed allowlist: $($classDifferences -join ', ')"
}

$archive = Join-Path $dist 'Bitwig-API-MCP.bwextension'
Copy-Item -LiteralPath $TemplateArchive -Destination $archive
$archiveStream = [IO.File]::Open($archive, [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
try {
  $zip = [IO.Compression.ZipArchive]::new($archiveStream, [IO.Compression.ZipArchiveMode]::Update, $false)
  try {
    foreach ($className in $classDifferences) {
      $oldClass = $zip.GetEntry($className)
      if ($oldClass) { $oldClass.Delete() }
      elseif ($className -notin $expectedAddedClasses) { throw "API-25 template is missing compiled class: $className" }
      $newClass = $zip.CreateEntry($className, [IO.Compression.CompressionLevel]::Optimal)
      $sourceDate = [DateTimeOffset]::Parse($buildInfo.buildDate, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::AssumeUniversal)
      $sourceDate = $sourceDate.AddSeconds(-($sourceDate.Second % 2)).AddMilliseconds(-$sourceDate.Millisecond)
      $newClass.LastWriteTime = $sourceDate
      $classPath = Join-Path $mainClasses ($className.Replace('/', '\'))
      $classInput = [IO.File]::OpenRead($classPath)
      $classOutput = $newClass.Open()
      try { $classInput.CopyTo($classOutput) }
      finally { $classOutput.Dispose(); $classInput.Dispose() }
    }
    $metadata = $zip.GetEntry('build-info.json')
    if (!$metadata) { throw 'API-25 template has no build-info.json.' }
    $metadata.Delete()
    $newMetadata = $zip.CreateEntry('build-info.json', [IO.Compression.CompressionLevel]::Optimal)
    $sourceDate = [DateTimeOffset]::Parse($buildInfo.buildDate, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::AssumeUniversal)
    $sourceDate = $sourceDate.AddSeconds(-($sourceDate.Second % 2)).AddMilliseconds(-$sourceDate.Millisecond)
    $newMetadata.LastWriteTime = $sourceDate
    $metadataBytes = [Text.UTF8Encoding]::new($false).GetBytes(($buildInfo | ConvertTo-Json -Depth 8) + "`n")
    $metadataStream = $newMetadata.Open()
    try { $metadataStream.Write($metadataBytes, 0, $metadataBytes.Length) }
    finally { $metadataStream.Dispose() }
  } finally { $zip.Dispose() }
} finally { $archiveStream.Dispose() }

$archiveEntries = Get-ArchiveFileHashes $archive
if ($referenceEntries.Count + $expectedAddedClasses.Count -ne $archiveEntries.Count) { throw 'Packaged archive entry count differs from the reviewed class-addition allowlist.' }
$allEntryNames = @($referenceEntries.Keys + $archiveEntries.Keys | Sort-Object -Unique)
$changedEntries = @($allEntryNames | Where-Object { !$referenceEntries.ContainsKey($_) -or !$archiveEntries.ContainsKey($_) -or $referenceEntries[$_] -ne $archiveEntries[$_] })
$expectedArchiveDelta = @($expectedClassDelta + 'build-info.json' | Sort-Object)
if ((Compare-Object $expectedArchiveDelta ($changedEntries | Sort-Object) -SyncWindow 0 | Measure-Object).Count -ne 0) {
  throw "Unexpected packaged entry changes: $($changedEntries -join ', ')"
}
$packagedEntries = Get-ArchiveFileHashes $archive
foreach ($className in $compiledProjectClasses) {
  if ($packagedEntries[$className] -ne $compiledClasses[$className]) { throw "Packaged class does not match API-25 compilation: $className" }
}
$toolCatalogOutput = & node -e "import('./src/server.mjs').then(m => {const names=m.definitions.map(d=>d.name); if(names.length!==192 || new Set(names).size!==192 || !names.includes('bitwig_set_absolute_midi_note')) throw new Error('FULL192_CATALOG_MISMATCH'); process.stdout.write(JSON.stringify(names));}).catch(error => { console.error(error); process.exitCode = 1; })"
if ($LASTEXITCODE -ne 0) { throw 'Source catalog must contain exactly 192 unique tools including absolute MIDI-note support.' }
$toolCatalog = @($toolCatalogOutput | ConvertFrom-Json)
$mcpToolDefinitionCount = $toolCatalog.Count
$toolCatalogPath = Join-Path $OutputDirectory 'tool-catalog.json'
$toolCatalog | ConvertTo-Json | Set-Content -LiteralPath $toolCatalogPath -Encoding utf8
$archiveZipForMetadata = [IO.Compression.ZipFile]::OpenRead($archive)
try {
  $archiveMetadataEntry = $archiveZipForMetadata.GetEntry('build-info.json')
  if (!$archiveMetadataEntry) { throw 'Packaged archive has no build-info.json.' }
  $metadataReader = [IO.StreamReader]::new($archiveMetadataEntry.Open())
  try { $archiveInfo = $metadataReader.ReadToEnd() | ConvertFrom-Json }
  finally { $metadataReader.Dispose() }
} finally { $archiveZipForMetadata.Dispose() }
if ($archiveInfo.buildId -ne $buildInfo.buildId -or $archiveInfo.nativeExtensionBuildId -ne $buildInfo.buildId -or $archiveInfo.requiredApiVersion -ne 25) {
  throw 'Packaged build identity or API-25 metadata does not match source.'
}
if ($archiveInfo.nodeSourceSha256 -ne $buildInfo.nodeSourceSha256 -or ($archiveInfo | ConvertTo-Json -Depth 8 -Compress) -ne ($buildInfo | ConvertTo-Json -Depth 8 -Compress)) {
  throw 'Packaged metadata does not exactly match the source build metadata.'
}
$finalSourceManifest = & node (Join-Path $root 'scripts\full192-source-identity.mjs') --verify
if ($LASTEXITCODE -ne 0 -or ($finalSourceManifest -join '') -ne ($sourceManifest -join '')) {
  throw 'Source changed during build; this archive must not be installed.'
}

$report = [ordered]@{
  schemaVersion = 1
  status = 'MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING'
  buildStartedAtUtc = $buildStartedAt
  buildId = $buildInfo.buildId
  sourceIdentityAlgorithm = $buildInfo.sourceIdentityAlgorithm
  legacySourceBuildId = $buildInfo.legacySourceBuildId
  buildDate = $buildInfo.buildDate
  requiredApiVersion = 25
  sourceBuildId = $buildInfo.buildId
  archiveBuildId = $archiveInfo.buildId
  nativeExtensionBuildId = $archiveInfo.nativeExtensionBuildId
  nodeSourceSha256 = $buildInfo.nodeSourceSha256
  sourceManifest = $sourceManifestPath
  sourceUnchangedDuringBuild = $true
  sourceManifestSha256 = (Get-FileHash -LiteralPath $sourceManifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
  buildScriptSha256 = (Get-FileHash -LiteralPath $PSCommandPath -Algorithm SHA256).Hash.ToLowerInvariant()
  identityScriptSha256 = (Get-FileHash -LiteralPath (Join-Path $root 'scripts\build-info.mjs') -Algorithm SHA256).Hash.ToLowerInvariant()
  sourceIdentityScriptSha256 = (Get-FileHash -LiteralPath (Join-Path $root 'scripts\full192-source-identity.mjs') -Algorithm SHA256).Hash.ToLowerInvariant()
  packageLockSha256 = (Get-FileHash -LiteralPath $packageLockPath -Algorithm SHA256).Hash.ToLowerInvariant()
  compilerSha256 = (Get-FileHash -LiteralPath $compiler -Algorithm SHA256).Hash.ToLowerInvariant()
  bitwigApiJarSha256 = (Get-FileHash -LiteralPath $bitwigApiJar -Algorithm SHA256).Hash.ToLowerInvariant()
  bitwigLibrariesJarSha256 = (Get-FileHash -LiteralPath $bitwigLibrariesJar -Algorithm SHA256).Hash.ToLowerInvariant()
  toolCatalog = $toolCatalogPath
  mcpUniqueToolDefinitionCount = $mcpToolDefinitionCount
  archiveMetadataExactlyMatchesSource = $true
  sdkVersion = $buildInfo.sdkVersion
  productionJavaSourceCount = $mainSources.Count
  javaTestSourceCount = $testSources.Count
  javaTestEntrypoints = $javaTestEntrypoints
  inspectReceiptJson = $inspectReceiptPath
  inspectReceiptJavaAssertions = $inspectReceipts.checks
  inspectReceiptNodeContractVerified = $true
  scopeProbeReceiptJson = $scopeProbeReceiptPath
  scopeProbeJavaNodeContractVerified = $true
  mcpToolDefinitionCount = $mcpToolDefinitionCount
  compiledProductionClassCount = $compiledClasses.Count
  referenceArchive = $TemplateArchive
  referenceArchiveSha256 = $templateHash
  referenceArchiveEntryCount = $referenceEntries.Count
  referenceProjectClassCount = $referenceProjectClasses.Count
  compiledClassMismatches = 0
  compiledProjectClassCount = $compiledProjectClasses.Count
  compiledClassDelta = $classDifferences
  archiveChangedEntries = $changedEntries
  archive = $archive
  archiveSha256 = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
  nativeAcceptancePassed = $false
  installed = $false
  bitwigStarted = $false
}
$reportPath = Join-Path $OutputDirectory 'build-report.json'
$report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $reportPath -Encoding utf8
$report | ConvertTo-Json -Depth 8
