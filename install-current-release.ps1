[CmdletBinding()]
param([switch]$CheckOnly)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\current-release-common.ps1')
$taskRelease=Get-CheckedCurrentRelease
$taskTarget=[IO.Path]::GetFullPath($taskRelease.extensionDestination)
$taskBefore=Get-CurrentReleaseInstalledHash $taskTarget
if($taskBefore -eq $taskRelease.archiveSha256){Write-Output 'PINNED_RELEASE_ALREADY_INSTALLED_HASH_VERIFIED';return}
if($taskBefore -ne $taskRelease.expectedInstalledBeforeSha256){throw 'Installierte Datei stimmt nicht mit dem geprüften Vorwert überein; nichts überschrieben'}
if(!(Get-BitwigProcessPresence).closedVerified){throw 'Bitwig oder zugehöriger/unklarer Prozess läuft; dieser Installer tauscht die Extension ausschließlich bei bestätigt beendetem Bitwig aus'}
if(Get-NetTCPConnection -LocalPort 8875,8876 -State Listen -ErrorAction SilentlyContinue){throw 'HTTP-/Brückenport belegt; keine Prozesse beenden und keine Installation'}
if($CheckOnly){Write-Output 'PINNED_RELEASE_INSTALL_PREFLIGHT_PASS_NO_COPY';return}
$taskBackupDir=Join-Path $PSScriptRoot ('docs\current-release-install-backups\'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))
New-Item -ItemType Directory -Path $taskBackupDir -ErrorAction Stop|Out-Null
$taskBackup=Join-Path $taskBackupDir 'Bitwig-API-MCP-before.bwextension'
Copy-Item -LiteralPath $taskTarget -Destination $taskBackup -ErrorAction Stop
if((Get-CurrentReleaseInstalledHash $taskBackup) -ne $taskBefore){throw 'Sicherung nicht hashbestätigt; kein Austausch'}
if((Get-CurrentReleaseInstalledHash $taskTarget) -ne $taskBefore){throw 'Zieldatei seit Sicherung verändert; kein Austausch'}
$taskCopied=$false;$taskError=$null
try{Copy-Item -LiteralPath $taskRelease.archive -Destination $taskTarget -ErrorAction Stop;$taskCopied=$true}catch{$taskError=$_.Exception.GetType().FullName}
$taskActual=Get-CurrentReleaseInstalledHash $taskTarget
$taskVerified=$taskCopied -and $taskActual -eq $taskRelease.archiveSha256
$taskReport=[ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status=if($taskVerified){'CURRENT_RELEASE_INSTALLED_FILE_HASH_VERIFIED'}else{'CURRENT_RELEASE_COPY_NOT_VERIFIED'};buildId=$taskRelease.buildId;target=$taskTarget;expectedSha256=$taskRelease.archiveSha256;actualSha256=$taskActual;beforeSha256=$taskBefore;backup=$taskBackup;backupSha256=Get-CurrentReleaseInstalledHash $taskBackup;copied=$taskCopied;errorType=$taskError;loadedInBitwig=$false;liveVerified=$false;processesStopped=0;securityChanged=$false;oldPackageManifestChanged=$false;oldPackageTargetIntentionallyChanged=$taskVerified}
$taskReport|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $PSScriptRoot 'docs\CURRENT_RELEASE_INSTALLATION.json') -Encoding utf8
$taskReport|ConvertTo-Json -Depth 5 -Compress
if(!$taskVerified){throw 'Reguläre Kopie nicht bestätigt; Sicherung und tatsächlicher Zielhash stehen in CURRENT_RELEASE_INSTALLATION.json'}
