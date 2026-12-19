$ErrorActionPreference='Stop'
$g5Root=Split-Path $PSScriptRoot -Parent
$g5Proof=Get-Content -LiteralPath (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json') -Raw | ConvertFrom-Json
$g5Pre=Get-Content -LiteralPath (Join-Path $g5Root 'docs/G5_SEND_GUARD_FULL_BUILD_PRESTART_20261015.json') -Raw | ConvertFrom-Json
if(!$g5Proof.fullBuildPassed -or !$g5Proof.completeValidationPassed){throw 'Vollständige Buildfreigabe fehlt'}
if($g5Proof.buildId -ne $g5Pre.expectedCandidateSourceDigest){throw 'Falscher Kandidat'}
if($g5Proof.buildId -ne 'b89a9a1d0154f947d4e0f0067cb95e5cfe50bc7bd86f471a1b343ac6eb5d693b'){throw 'Dieser Installer ist ausschließlich für den geprüften Send-Schutzstand'}
$g5Out=Join-Path $g5Root 'docs/G5_SEND_GUARD_INSTALLATION_20261015.json'
if(Test-Path -LiteralPath $g5Out){throw 'Installationsreceipt existiert; nicht erneut kopieren'}
$g5Archive=[IO.Path]::GetFullPath($g5Proof.archive)
$g5Target=[IO.Path]::GetFullPath('C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension')
if($g5Target -ne [IO.Path]::GetFullPath($g5Proof.installed.path)){throw 'Installationsziel weicht vom geprüften Bestand ab'}
function Assert-Hash([string]$g5Path,[string]$g5Hash){if((Get-FileHash -LiteralPath $g5Path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $g5Hash){throw ('Hashabweichung: '+$g5Path)}}
foreach($g5File in $g5Pre.manifest){if(!$g5File.path.EndsWith('/build-info.json')){Assert-Hash (Join-Path $g5Root $g5File.path) $g5File.sha256}}
Assert-Hash $g5Archive $g5Proof.archiveSha256
Assert-Hash $g5Target $g5Proof.installed.sha256
Assert-Hash (Join-Path $g5Root $g5Pre.previousArchiveBackup) $g5Pre.previousArchiveSha256
Assert-Hash (Join-Path $g5Root $g5Proof.cleanProject.path) $g5Proof.cleanProject.sha256
Assert-Hash $g5Proof.changedMainPreserved.actual.path $g5Proof.changedMainPreserved.actual.sha256
Assert-Hash (Join-Path $g5Root $g5Proof.changedMainPreserved.preservedCopy.path) $g5Proof.changedMainPreserved.actual.sha256
foreach($g5File in $g5Proof.protectedFiles){Assert-Hash $g5File.path $g5File.sha256}
$g5Listeners=@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue|Where-Object{$_.LocalPort -in @(8875,8876)})
if($g5Listeners.Count){throw 'Bridge-/MCP-Port belegt; keinen fremden Host oder unsicheren Altprozess übernehmen'}
$g5Processes=@(Get-CimInstance Win32_Process)
$g5Native=@($g5Processes|Where-Object{$_.Name -match '^Bitwig' -or $_.ExecutablePath -like 'C:\Program Files\Bitwig Studio\*'})
if($g5Native.Count){throw 'Bitwig ist aktiv; kein Extensiontausch'}
$g5Audit=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='SEND_GUARD_INSTALLATION_STARTED';buildId=$g5Proof.buildId;source=$g5Archive;target=$g5Target;archiveSha256=$g5Proof.archiveSha256;previousArchiveSha256=$g5Proof.installed.sha256;previousArchiveBackup=$g5Pre.previousArchiveBackup;processInventoryComplete=$true;bitwigProcessCount=0;portsFree=$true;copyAttempts=0;installedHashVerified=$false;nativeLoadedVerified=$false;cleanBaselineOpened=$false;fullGoalComplete=$false;secondBrainSynced=$false}
$g5Bytes=[Text.UTF8Encoding]::new($false).GetBytes(($g5Audit|ConvertTo-Json -Depth 10))
$g5Stream=[IO.File]::Open($g5Out,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$g5Stream.Write($g5Bytes,0,$g5Bytes.Length)}finally{$g5Stream.Dispose()}
try{
 $g5Audit.copyAttempts=1
 [IO.File]::WriteAllText($g5Out,($g5Audit|ConvertTo-Json -Depth 10),[Text.UTF8Encoding]::new($false))
 [IO.File]::Copy($g5Archive,$g5Target,$true)
 Assert-Hash $g5Target $g5Proof.archiveSha256
 foreach($g5File in $g5Proof.protectedFiles){Assert-Hash $g5File.path $g5File.sha256}
 $g5Audit.installedHashVerified=$true
 $g5Audit.status='SEND_GUARD_INSTALLED_HASH_VERIFIED_NOT_NATIVE_LOADED'
}catch{$g5Audit.status='SEND_GUARD_INSTALLATION_STOP_NO_RETRY';$g5Audit.failure=$_.Exception.Message;throw}
finally{$g5Audit.finishedAt=[DateTime]::UtcNow.ToString('o');[IO.File]::WriteAllText($g5Out,($g5Audit|ConvertTo-Json -Depth 10),[Text.UTF8Encoding]::new($false))}
Write-Output ($g5Audit|ConvertTo-Json -Compress -Depth 10)
