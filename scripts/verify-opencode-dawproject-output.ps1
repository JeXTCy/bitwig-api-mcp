param(
  [Parameter(Mandatory = $true)]
  [string]$DawprojectPath,
  [Parameter(Mandatory = $true)]
  [string]$ExpectedSha256,
  [Parameter(Mandatory = $true)]
  [string]$ExpectedProjectName,
  [Parameter(Mandatory = $true)]
  [string[]]$ExpectedTrackNames,
  [Parameter(Mandatory = $true)]
  [double[]]$ExpectedClipTimes,
  [Parameter(Mandatory = $true)]
  [string[]]$ExpectedMarkerNames,
  [Parameter(Mandatory = $true)]
  [double[]]$ExpectedMarkerBeats,
  [Parameter(Mandatory = $true)]
  [int]$ExpectedClipCount,
  [Parameter(Mandatory = $true)]
  [int]$ExpectedNoteCount,
  [double]$ExpectedClipDurationBeats = 16,
  [int]$ExpectedNotesPerClip = 0,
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
if (-not (Test-Path -LiteralPath $candidatePath -PathType Leaf)) { throw 'DAWPROJECT_CANDIDATE_MISSING' }
if ($ExpectedTrackNames.Count -lt 1 -or $ExpectedClipTimes.Count -lt 1 -or $ExpectedMarkerNames.Count -ne $ExpectedMarkerBeats.Count) {
  throw 'DAWPROJECT_EXPECTATION_ARRAYS_INVALID'
}
if ($ExpectedSha256 -notmatch '^[0-9a-fA-F]{64}$') { throw 'DAWPROJECT_EXPECTED_SHA_INVALID' }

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
  } finally { $stream.Dispose() }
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
  } finally { $memory.Dispose() }
}

$evidence = [ordered]@{
  status = 'OFFLINE_VALIDATION_FAILED'
  classification = 'OFFLINE_FAIL'
  file = $candidatePath
  expectedSha256 = $ExpectedSha256.ToLowerInvariant()
  schemaValidated = $false
  projectName = $null
  trackNames = @()
  clips = 0
  notes = 0
  notesPerClip = @()
  markers = @()
  clipTimesByTrack = @{}
  nativeBitwigImportVerified = $false
  nativeBitwigCalls = 0
}

$actualSha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $candidatePath).Hash.ToLowerInvariant()
if ($actualSha256 -ne $ExpectedSha256.ToLowerInvariant()) { throw 'DAWPROJECT_FILE_SHA256_MISMATCH' }

$archive = [IO.Compression.ZipFile]::OpenRead($candidatePath)
try {
  $names = @($archive.Entries | ForEach-Object FullName | Sort-Object)
  if (($names -join '|') -ne 'metadata.xml|project.xml') { throw 'DAWPROJECT_ARCHIVE_ENTRY_SET_MISMATCH' }
  if (($archive.Entries | Measure-Object Length -Sum).Sum -gt 1048576) { throw 'DAWPROJECT_ARCHIVE_SIZE_LIMIT' }
  $projectText = Read-ZipEntryText $archive.GetEntry('project.xml')
  $metadataText = Read-ZipEntryText $archive.GetEntry('metadata.xml')
} finally { $archive.Dispose() }

Assert-XmlSchemaValid $projectText $projectXsd
Assert-XmlSchemaValid $metadataText $metadataXsd
$evidence['schemaValidated'] = $true

$document = [Xml.XmlDocument]::new()
$document.XmlResolver = $null
$document.LoadXml($projectText)
$tracks = @($document.SelectNodes('/Project/Structure/Track'))
$lanes = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes'))
$clips = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes/Clips/Clip'))
$notes = @($document.SelectNodes('/Project/Arrangement/Lanes/Lanes/Clips/Clip/Notes/Note'))
$markers = @($document.SelectNodes('/Project/Arrangement/Markers/Marker'))
$trackNames = @($tracks | ForEach-Object { $_.GetAttribute('name') })
$metadata = [Xml.XmlDocument]::new()
$metadata.XmlResolver = $null
$metadata.LoadXml($metadataText)
$evidence['projectName'] = $metadata.SelectSingleNode('/MetaData/Title').InnerText
$evidence['trackNames'] = $trackNames
$evidence['clips'] = $clips.Count
$evidence['notes'] = $notes.Count
$evidence['markers'] = @($markers | ForEach-Object { [ordered]@{ name = $_.GetAttribute('name'); beat = [double]::Parse($_.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture) } })

if ($evidence['projectName'] -ne $ExpectedProjectName) { throw 'DAWPROJECT_PROJECT_NAME_MISMATCH' }
if ($tracks.Count -ne $ExpectedTrackNames.Count -or $lanes.Count -ne $ExpectedTrackNames.Count) { throw 'DAWPROJECT_TRACK_OR_LANE_COUNT_MISMATCH' }
if (@((Compare-Object $ExpectedTrackNames $trackNames)).Count -ne 0) { throw 'DAWPROJECT_TRACK_NAME_SET_MISMATCH' }
if ($clips.Count -ne $ExpectedClipCount) { throw 'DAWPROJECT_CLIP_COUNT_MISMATCH' }
if ($notes.Count -ne $ExpectedNoteCount) { throw 'DAWPROJECT_NOTE_COUNT_MISMATCH' }
if ($markers.Count -ne $ExpectedMarkerNames.Count) { throw 'DAWPROJECT_MARKER_COUNT_MISMATCH' }

for ($i = 0; $i -lt $ExpectedMarkerNames.Count; $i++) {
  $marker = $markers | Where-Object { $_.GetAttribute('name') -eq $ExpectedMarkerNames[$i] }
  if (@($marker).Count -ne 1) { throw 'DAWPROJECT_EXPECTED_MARKER_MISSING_OR_DUPLICATED' }
  $beat = [double]::Parse($marker.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture)
  if ([Math]::Abs($beat - $ExpectedMarkerBeats[$i]) -gt 0.000001) { throw 'DAWPROJECT_MARKER_POSITION_MISMATCH' }
}

$expectedTimes = @($ExpectedClipTimes | Sort-Object)
$notesPerClip = @()
foreach ($lane in $lanes) {
  $trackRef = $lane.GetAttribute('track')
  $trackId = $trackRef -replace '^track-', ''
  $trackRows = @($tracks | Where-Object { $_.GetAttribute('id') -eq ('track-' + $trackId) })
  if ($trackRows.Count -ne 1) { throw 'DAWPROJECT_LANE_TRACK_REFERENCE_INVALID' }
  $laneClips = @($lane.SelectNodes('./Clips/Clip'))
  if ($laneClips.Count -ne $expectedTimes.Count) { throw 'DAWPROJECT_CLIPS_PER_TRACK_MISMATCH' }
  $times = @($laneClips | ForEach-Object { [double]::Parse($_.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture) } | Sort-Object)
  if (@((Compare-Object $expectedTimes $times -SyncWindow 0)).Count -ne 0) { throw 'DAWPROJECT_CLIP_START_POSITION_MISMATCH' }
  foreach ($clip in $laneClips) {
    $duration = [double]::Parse($clip.GetAttribute('duration'), [Globalization.CultureInfo]::InvariantCulture)
    if ([Math]::Abs($duration - $ExpectedClipDurationBeats) -gt 0.000001) { throw 'DAWPROJECT_CLIP_DURATION_MISMATCH' }
    $clipNoteCount = @($clip.SelectNodes('./Notes/Note')).Count
    $notesPerClip += [ordered]@{
      track = $trackRows[0].GetAttribute('name')
      clip = $clip.GetAttribute('name')
      startBeat = [double]::Parse($clip.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture)
      noteCount = $clipNoteCount
    }
    if ($ExpectedNotesPerClip -gt 0 -and $clipNoteCount -ne $ExpectedNotesPerClip) {
      throw 'DAWPROJECT_NOTE_COUNT_PER_CLIP_MISMATCH'
    }
  }
  $evidence['clipTimesByTrack'][$trackRows[0].GetAttribute('name')] = $times
}
$evidence['notesPerClip'] = $notesPerClip

foreach ($note in $notes) {
  $pitch = [int]::Parse($note.GetAttribute('key'), [Globalization.CultureInfo]::InvariantCulture)
  $start = [double]::Parse($note.GetAttribute('time'), [Globalization.CultureInfo]::InvariantCulture)
  $duration = [double]::Parse($note.GetAttribute('duration'), [Globalization.CultureInfo]::InvariantCulture)
  $velocity = [double]::Parse($note.GetAttribute('vel'), [Globalization.CultureInfo]::InvariantCulture)
  if ($pitch -lt 0 -or $pitch -gt 127 -or $start -lt 0 -or $duration -le 0 -or $start + $duration -gt 16.000001 -or $velocity -lt 0 -or $velocity -gt 1) {
    throw 'DAWPROJECT_NOTE_VALUE_OR_RANGE_INVALID'
  }
}

$evidence['status'] = 'OFFLINE_PASS_DAWPROJECT_XSD_AND_INDEPENDENT_CONTENT_READBACK'
$evidence['classification'] = 'OFFLINE_PASS'
$evidence['sha256'] = $actualSha256

if ($EvidencePath) {
  $parent = Split-Path -Parent $EvidencePath
  if (-not (Test-Path -LiteralPath $parent -PathType Container)) { throw 'DAWPROJECT_EVIDENCE_PARENT_MISSING' }
  $json = $evidence | ConvertTo-Json -Depth 8
  $stream = [IO.FileStream]::new($EvidencePath, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
  try {
    $bytes = [Text.UTF8Encoding]::new($false).GetBytes($json + "`n")
    $stream.Write($bytes, 0, $bytes.Length)
    $stream.Flush($true)
  } finally { $stream.Dispose() }
}

$evidence | ConvertTo-Json -Depth 8
