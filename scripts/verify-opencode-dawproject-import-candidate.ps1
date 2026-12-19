param(
  [Parameter(Mandatory = $true)]
  [string]$DawprojectPath,
  [string]$EvidencePath
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$repoRoot = Split-Path -Parent $PSScriptRoot
$allowedRoot = [IO.Path]::GetFullPath((Join-Path $repoRoot 'logs\opencode-dawproject'))
$candidatePath = [IO.Path]::GetFullPath($DawprojectPath)
$allowedPrefix = $allowedRoot.TrimEnd([IO.Path]::DirectorySeparatorChar, [IO.Path]::AltDirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
if (-not $candidatePath.StartsWith($allowedPrefix, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'DAWPROJECT_CANDIDATE_OUTSIDE_OWNED_OUTPUT_ROOT'
}
if (-not (Test-Path -LiteralPath $candidatePath -PathType Leaf)) {
  throw 'DAWPROJECT_CANDIDATE_MISSING'
}

$referenceRoot = Join-Path $repoRoot 'references\dawproject-20261018'
$projectXsd = Join-Path $referenceRoot 'Project.xsd'
$metadataXsd = Join-Path $referenceRoot 'MetaData.xsd'
foreach ($schemaPath in @($projectXsd, $metadataXsd)) {
  if (-not (Test-Path -LiteralPath $schemaPath -PathType Leaf)) { throw 'DAWPROJECT_PINNED_SCHEMA_MISSING' }
}

function Read-ZipEntryText($entry) {
  $stream = $entry.Open()
  try {
    $reader = [IO.StreamReader]::new($stream, [Text.UTF8Encoding]::new($false), $true)
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
  } finally {
    $stream.Dispose()
  }
}

function Assert-XmlSchemaValid([string]$xmlText, [string]$schemaPath) {
  $schemas = [Xml.Schema.XmlSchemaSet]::new()
  $schemas.XmlResolver = $null
  [void]$schemas.Add($null, $schemaPath)
  $schemas.Compile()
  $settings = [Xml.XmlReaderSettings]::new()
  $settings.DtdProcessing = [Xml.DtdProcessing]::Prohibit
  $settings.XmlResolver = $null
  $settings.ValidationType = [Xml.ValidationType]::Schema
  $settings.Schemas = $schemas
  $settings.add_ValidationEventHandler({
    param($sender, $eventArgs)
    throw ('DAWPROJECT_XSD_VALIDATION_FAILED line ' + $eventArgs.Exception.LineNumber + ':' + $eventArgs.Exception.LinePosition + ': ' + $eventArgs.Message)
  })
  $bytes = [Text.UTF8Encoding]::new($false).GetBytes($xmlText)
  $memory = [IO.MemoryStream]::new($bytes)
  try {
    $reader = [Xml.XmlReader]::Create($memory, $settings)
    try { while ($reader.Read()) { } } finally { $reader.Dispose() }
  } finally {
    $memory.Dispose()
  }
}

$archive = [IO.Compression.ZipFile]::OpenRead($candidatePath)
try {
  $names = @($archive.Entries | ForEach-Object FullName | Sort-Object)
  if (($names -join '|') -ne 'metadata.xml|project.xml') { throw 'DAWPROJECT_ARCHIVE_ENTRY_SET_MISMATCH' }
  if (($archive.Entries | Measure-Object Length -Sum).Sum -gt 1048576) { throw 'DAWPROJECT_ARCHIVE_SIZE_LIMIT' }
  $projectEntry = $archive.GetEntry('project.xml')
  $metadataEntry = $archive.GetEntry('metadata.xml')
  $projectText = Read-ZipEntryText $projectEntry
  $metadataText = Read-ZipEntryText $metadataEntry
} finally {
  $archive.Dispose()
}

Assert-XmlSchemaValid $projectText $projectXsd
Assert-XmlSchemaValid $metadataText $metadataXsd

$document = [Xml.XmlDocument]::new()
$document.XmlResolver = $null
$document.LoadXml($projectText)
$tracks = @($document.SelectNodes('/Project/Structure/Track'))
$lanes = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes'))
$clips = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes/Clips/Clip'))
$markers = @($document.SelectNodes('/Project/Arrangement/Markers/Marker'))
$notes = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes/Clips/Clip/Notes/Note'))
if ($tracks.Count -ne 4 -or $lanes.Count -ne 4 -or $clips.Count -ne 20 -or $notes.Count -ne 648 -or $markers.Count -ne 5) {
  throw 'DAWPROJECT_INDEPENDENT_CONTENT_COUNTS_MISMATCH'
}

$expectedTracks = @('MCP Import Test Drums', 'MCP Import Test Bass', 'MCP Import Test Chords', 'MCP Import Test Melody')
$actualTracks = @($tracks | ForEach-Object { $_.GetAttribute('name') })
if (($actualTracks -join '|') -ne ($expectedTracks -join '|')) { throw 'DAWPROJECT_TRACK_ORDER_OR_NAME_MISMATCH' }
$expectedSections = @(
  @{ name = 'Intro'; beat = 0; length = 16 },
  @{ name = 'Build'; beat = 16; length = 16 },
  @{ name = 'Break'; beat = 32; length = 16 },
  @{ name = 'Drop'; beat = 48; length = 64 },
  @{ name = 'Outro'; beat = 112; length = 16 }
)
$actualMarkers = @($markers | ForEach-Object { '{0}@{1}' -f $_.GetAttribute('name'), $_.GetAttribute('time') })
$expectedMarkerNames = @($expectedSections | ForEach-Object { '{0}@{1}' -f $_.name, $_.beat })
if (($actualMarkers -join '|') -ne ($expectedMarkerNames -join '|')) { throw 'DAWPROJECT_SECTION_MARKER_MISMATCH' }

$clipEvidence = [Collections.Generic.List[object]]::new()
foreach ($trackName in $expectedTracks) {
  $track = $tracks | Where-Object { $_.GetAttribute('name') -eq $trackName } | Select-Object -First 1
  $trackId = $track.GetAttribute('id')
  $laneMatches = @($lanes | Where-Object { $_.GetAttribute('track') -eq $trackId })
  if ($laneMatches.Count -ne 1) { throw 'DAWPROJECT_TRACK_LANE_REFERENCE_MISMATCH' }
  $trackClips = @($laneMatches[0].SelectNodes('Clips/Clip'))
  if ($trackClips.Count -ne 5) { throw 'DAWPROJECT_TRACK_CLIP_COUNT_MISMATCH' }
  for ($clipIndex = 0; $clipIndex -lt $trackClips.Count; $clipIndex += 1) {
    $clip = $trackClips[$clipIndex]
    $clipStart = [double]::Parse($clip.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture)
    $clipLength = [double]::Parse($clip.GetAttribute('duration'), [Globalization.CultureInfo]::InvariantCulture)
    $expectedSection = $expectedSections[$clipIndex]
    if ($clipStart -ne $expectedSection.beat -or $clipLength -ne $expectedSection.length -or $clip.GetAttribute('name') -ne "$trackName $($expectedSection.name)") {
      throw 'DAWPROJECT_CLIP_POSITION_LENGTH_OR_NAME_MISMATCH'
    }
    $clipNotes = @($clip.SelectNodes('Notes/Note'))
    foreach ($note in $clipNotes) {
      $noteStart = [double]::Parse($note.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture)
      $noteLength = [double]::Parse($note.GetAttribute('duration'), [Globalization.CultureInfo]::InvariantCulture)
      $velocity = [double]::Parse($note.GetAttribute('vel'), [Globalization.CultureInfo]::InvariantCulture)
      $pitch = [int]$note.GetAttribute('key')
      $channel = [int]$note.GetAttribute('channel')
      if ($noteStart -lt 0 -or $noteLength -le 0 -or ($noteStart + $noteLength) -gt ($clipLength + 0.000001) -or $velocity -lt 0 -or $velocity -gt 1 -or $pitch -lt 0 -or $pitch -gt 127 -or $channel -lt 0 -or $channel -gt 15) {
        throw 'DAWPROJECT_NOTE_RANGE_OR_MIDI_VALUE_INVALID'
      }
    }
    $clipEvidence.Add([ordered]@{
      track = $trackName
      name = $clip.GetAttribute('name')
      startBeat = $clipStart
      lengthBeats = $clipLength
      notes = $clipNotes.Count
    })
  }
}

$fileHash = (Get-FileHash -LiteralPath $candidatePath -Algorithm SHA256).Hash.ToLowerInvariant()
$schemaHashes = [ordered]@{
  projectXsdSha256 = (Get-FileHash -LiteralPath $projectXsd -Algorithm SHA256).Hash.ToLowerInvariant()
  metadataXsdSha256 = (Get-FileHash -LiteralPath $metadataXsd -Algorithm SHA256).Hash.ToLowerInvariant()
}
$evidence = [ordered]@{
  status = 'OFFLINE_PASS_DAWPROJECT_XSD_AND_INDEPENDENT_CONTENT_READBACK'
  evidenceClass = 'OFFLINE_PASS'
  artifactPath = $candidatePath
  artifactBytes = (Get-Item -LiteralPath $candidatePath).Length
  artifactSha256 = $fileHash
  zipEntries = $names
  schemas = $schemaHashes
  tracks = $actualTracks
  trackCount = $tracks.Count
  clipCount = $clips.Count
  noteCount = $notes.Count
  markers = $expectedMarkerNames
  clipEvidence = @($clipEvidence)
  endBeat = 128
  bitwigImportVerified = $false
  bitwigSaveReopenVerified = $false
  nativeBitwigCalls = 0
}
$evidenceRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\drafts\opencode-dawproject-arranger-20261022'))
if (-not $EvidencePath) { $EvidencePath = Join-Path $evidenceRoot 'DAWPROJECT_OFFLINE_VERIFICATION_STDIO_20261022.json' }
$evidencePath = [IO.Path]::GetFullPath($EvidencePath)
if (-not $evidencePath.StartsWith(($evidenceRoot.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar), [StringComparison]::OrdinalIgnoreCase)) {
  throw 'DAWPROJECT_EVIDENCE_OUTSIDE_OWNED_DRAFT_ROOT'
}
if (Test-Path -LiteralPath $evidencePath) { throw 'DAWPROJECT_OFFLINE_EVIDENCE_ALREADY_EXISTS' }
[IO.Directory]::CreateDirectory((Split-Path -Parent $evidencePath)) | Out-Null
[IO.File]::WriteAllText($evidencePath, ($evidence | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
($evidence | ConvertTo-Json -Depth 8 | ConvertFrom-Json) | Select-Object status, evidenceClass, artifactPath, artifactBytes, artifactSha256, trackCount, clipCount, noteCount, markers, bitwigImportVerified, nativeBitwigCalls | ConvertTo-Json -Depth 5
