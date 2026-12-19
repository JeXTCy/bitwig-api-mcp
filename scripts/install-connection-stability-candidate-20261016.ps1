$ErrorActionPreference='Stop'
$stabilityProof=Get-Content -LiteralPath 'docs/CONNECTION_STABILITY_AUTHORIZED_PRESWITCH_20261016.json' -Raw | ConvertFrom-Json
$stabilityRetired=Get-Content -LiteralPath 'docs/CONNECTION_STABILITY_OLD_HOST_RETIRED_20261016.json' -Raw | ConvertFrom-Json
if(!$stabilityRetired.ownedProcessAbsent -or !$stabilityRetired.ports8875And8876Free){throw 'Owned host retirement not verified'}
if(@(Get-CimInstance Win32_Process | Where-Object {$_.Name -like '*Bitwig*'}).Count){throw 'Bitwig active; no installation'}
if(@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object {$_.LocalPort -in @(8875,8876)}).Count){throw 'Bridge ports occupied'}
function Get-StabilityHash([string]$path){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([IO.File]::ReadAllBytes($path))).ToLowerInvariant()}
if((Get-StabilityHash $stabilityProof.archive) -ne $stabilityProof.archiveSha256){throw 'Candidate archive changed'}
if((Get-StabilityHash $stabilityProof.installedPath) -ne $stabilityProof.installedHashBefore){throw 'Installed archive changed'}
if((Get-StabilityHash $stabilityProof.installedBackup) -ne $stabilityProof.installedHashBefore){throw 'Verified fallback changed'}
foreach($stabilitySaved in @($stabilityProof.file,$stabilityProof.sourceBackup)){if((Get-StabilityHash $stabilitySaved.path) -ne $stabilitySaved.sha256){throw 'TEST or backup changed'}}
$stabilityReportPath='docs/CONNECTION_STABILITY_INSTALLATION_20261016.json'
if(Test-Path -LiteralPath $stabilityReportPath){throw 'Installation receipt exists; no implicit retry'}
$stabilityReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='AUTHORIZED_CANDIDATE_INSTALLATION_STARTED';buildId=$stabilityProof.buildId;archiveSha256=$stabilityProof.archiveSha256;archiveBytes=$stabilityProof.archiveBytes;target=$stabilityProof.installedPath;previousArchiveSha256=$stabilityProof.installedHashBefore;fallback=$stabilityProof.installedBackup;dataWriteAttempts=0;installedHashVerified=$false;nativeLoadedVerified=$false;semanticNativeWritesAuthorized=$false;method='existing_file_exclusive_readwrite_stream_no_acl_or_attribute_change';authorization='docs/CONNECTION_STABILITY_NATIVE_AUTHORIZATION_APPROVED_20261016.json';fullGoalComplete=$false;secondBrainSynced=$false}
[IO.File]::WriteAllText($stabilityReportPath,($stabilityReport|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))
try {
  $stabilityPayload=[IO.File]::ReadAllBytes($stabilityProof.archive)
  $stabilityStream=[IO.File]::Open($stabilityProof.installedPath,[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
  try {
    $stabilityPrevious=[IO.MemoryStream]::new()
    try {$stabilityStream.CopyTo($stabilityPrevious);$stabilityPriorHash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stabilityPrevious.ToArray())).ToLowerInvariant()}finally{$stabilityPrevious.Dispose()}
    if($stabilityPriorHash -ne $stabilityProof.installedHashBefore){throw 'Installed file changed under exclusive lock'}
    $stabilityReport.dataWriteAttempts=1
    [IO.File]::WriteAllText($stabilityReportPath,($stabilityReport|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))
    $stabilityStream.Position=0;$stabilityStream.Write($stabilityPayload,0,$stabilityPayload.Length);$stabilityStream.SetLength($stabilityPayload.Length);$stabilityStream.Flush($true)
  }finally{$stabilityStream.Dispose()}
  if((Get-StabilityHash $stabilityProof.installedPath) -ne $stabilityProof.archiveSha256){throw 'Installed candidate hash mismatch; no automatic retry/rollback'}
  $stabilityReport.status='AUTHORIZED_CANDIDATE_INSTALLED_ARCHIVE_HASH_VERIFIED';$stabilityReport.installedHashVerified=$true
}catch{$stabilityReport.status='INSTALLATION_UNVERIFIED_STOP';throw}finally{[IO.File]::WriteAllText($stabilityReportPath,($stabilityReport|ConvertTo-Json -Depth 8),[Text.UTF8Encoding]::new($false))}
$stabilityReport|ConvertTo-Json -Depth 8
