[CmdletBinding()]
param(
    [string]$ApprovalPath,
    [switch]$PlanOnly,
    [switch]$PrepareOnly
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$portableRoot = 'C:\#PortableApps\PortableApps\BitwigStudio6Portable'
$portableLauncher = Join-Path $portableRoot 'BitwigStudio6Portable.exe'
$portableAppInfo = Join-Path $portableRoot 'App\AppInfo'
$portableProgramDirectory = Join-Path $portableRoot 'App\BitwigStudio6'
$portableProgram = Join-Path $portableProgramDirectory 'Bitwig Studio.exe'
$candidateDirectory = Join-Path $repoRoot 'drafts\opencode-dynamic-tool-router-20261021\full191-isolated-test-20261023T043803877Z-d710a6f3'
$candidateMetadataPath = Join-Path $candidateDirectory 'ISOLATED_FULL191_EXTENSION_BUILD.json'
$backendBuildInfoPath = Join-Path $repoRoot 'release-candidates\note-preflight-evidence-20261010\build-info.json'
$expectedProject = 'MCP TEST OpenCode Full191 A1 20261023'
$expectedExtensionId = '9d697558-f990-473b-809a-e74f92051e1b'
$expectedExtensionBuild = 'a43e687943ec815b8b774404d1c2ca451065470e63865c14848b0477c42af485'
$expectedBackendBuild = 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'
$expectedPort = 52390
$requiredWrites = @(
    'bitwig_create_track',
    'bitwig_insert_device',
    'bitwig_create_note_clip',
    'bitwig_set_notes',
    'bitwig_edit_notes',
    'bitwig_create_cue_marker'
)
$requiredReads = @(
    'bitwig_list_tracks',
    'bitwig_get_track',
    'bitwig_find_device_files',
    'bitwig_list_devices',
    'bitwig_get_device',
    'bitwig_get_notes',
    'bitwig_get_arranger_state',
    'bitwig_list_clips',
    'bitwig_api_read',
    'bitwig_transport',
    'bitwig_cue_markers'
)
$requiredConditionalReads = @{
    bitwig_api_read = 'Only path=launcherSelection.getLoopLength and mode=normalized'
    bitwig_list_clips = 'Only track.id plus one slot (limit=1)'
    bitwig_transport = 'Only action=get'
    bitwig_cue_markers = 'Only request.action=window'
}
$requiredProhibitions = @('Arranger write', 'Save', 'Reopen')

foreach ($path in @($portableLauncher, $portableProgram, $portableAppInfo, $candidateMetadataPath, $backendBuildInfoPath)) {
    if (-not (Test-Path -LiteralPath $path)) {
        throw "PORTABLE_SANDBOX_SOURCE_MISSING:$path"
    }
}

$portableVersion = (Get-Item -LiteralPath $portableProgram).VersionInfo.ProductVersion
if ($portableVersion -ne '6.0.0') {
    throw 'PORTABLE_SANDBOX_VERSION_MISMATCH'
}
$portableLauncherInfoPath = Join-Path $portableAppInfo 'Launcher\BitwigStudio6Portable.ini'
if (-not (Test-Path -LiteralPath $portableLauncherInfoPath -PathType Leaf)) {
    throw 'PORTABLE_SANDBOX_LAUNCHER_CONFIG_MISSING'
}
$portableLauncherInfo = Get-Content -LiteralPath $portableLauncherInfoPath -Raw
if ($portableLauncherInfo -notmatch '(?m)^LOCALAPPDATA=%PAL:DataDir%\\LocalAppData\s*$' -or
    $portableLauncherInfo -match '(?m)^APPDATA=') {
    throw 'PORTABLE_SANDBOX_SOURCE_ENVIRONMENT_UNEXPECTED'
}

$candidateMetadata = Get-Content -LiteralPath $candidateMetadataPath -Raw | ConvertFrom-Json
$backendBuildInfo = Get-Content -LiteralPath $backendBuildInfoPath -Raw | ConvertFrom-Json
if ($candidateMetadata.status -ne 'OFFLINE_FULL191_EXTENSION_CANDIDATE_BUILT_AND_BYTECODE_VERIFIED' -or
    $candidateMetadata.extensionId -ne $expectedExtensionId -or
    $candidateMetadata.extensionBuildId -ne $expectedExtensionBuild -or
    $backendBuildInfo.buildId -ne $expectedBackendBuild -or
    $candidateMetadata.bridgePort -ne $expectedPort) {
    throw 'PORTABLE_SANDBOX_CANDIDATE_IDENTITY_MISMATCH'
}

$backendPaths = @(
    'src/opencode-full191-backend.mjs',
    'src/opencode-slim-bitwig-binding.mjs',
    'src/opencode-slim-live-binding.mjs'
)
$backendHashStream = [System.IO.MemoryStream]::new()
foreach ($relativePath in $backendPaths) {
    $relativeBytes = [System.Text.Encoding]::UTF8.GetBytes($relativePath)
    $backendBytes = [System.IO.File]::ReadAllBytes((Join-Path $repoRoot ($relativePath -replace '/', '\')))
    $backendHashStream.Write($relativeBytes, 0, $relativeBytes.Length)
    $backendHashStream.WriteByte(0)
    $backendHashStream.Write($backendBytes, 0, $backendBytes.Length)
    $backendHashStream.WriteByte(0)
}
$backendHash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($backendHashStream.ToArray())
$backendHashText = [System.BitConverter]::ToString($backendHash).Replace('-', '').ToLowerInvariant()
$backendHashStream.Dispose()
if ($backendHashText -ne $candidateMetadata.liveBackendSha256.ToLowerInvariant()) {
    throw 'PORTABLE_SANDBOX_BACKEND_SOURCE_HASH_MISMATCH'
}

$candidateArchive = Join-Path $repoRoot ($candidateMetadata.archive -replace '/', '\')
if (-not (Test-Path -LiteralPath $candidateArchive -PathType Leaf)) {
    throw 'PORTABLE_SANDBOX_ARCHIVE_MISSING'
}
$archiveHash = (Get-FileHash -LiteralPath $candidateArchive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($archiveHash -ne $candidateMetadata.archiveSha256.ToLowerInvariant()) {
    throw 'PORTABLE_SANDBOX_ARCHIVE_HASH_MISMATCH'
}

$tempRoot = (Resolve-Path -LiteralPath $env:TEMP).Path
$runId = '{0}-{1}' -f [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ'), ([guid]::NewGuid().ToString('N'))
$sandboxRoot = Join-Path $tempRoot "Bitwig-MCP-Full191-PortableSandbox-$runId"
if (-not $sandboxRoot.StartsWith($tempRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'PORTABLE_SANDBOX_PATH_OUTSIDE_TEMP'
}
if (Test-Path -LiteralPath $sandboxRoot) {
    throw 'PORTABLE_SANDBOX_PATH_ALREADY_EXISTS'
}

$preflightPortListeners = @(Get-NetTCPConnection -State Listen -LocalPort $expectedPort -ErrorAction SilentlyContinue)
$preflightBitwigProcesses = @(Get-CimInstance Win32_Process -Filter "name LIKE 'Bitwig%.exe'" -ErrorAction Stop)
if ($PlanOnly) {
    $preflightStatus = if ($preflightPortListeners.Count -gt 0) {
        'PORTABLE_SANDBOX_PREFLIGHT_BLOCKED_CANDIDATE_PORT_IN_USE'
    } elseif ($preflightBitwigProcesses.Count -gt 0) {
        'PORTABLE_SANDBOX_PREFLIGHT_READY_TO_PREPARE_LAUNCH_BLOCKED_BY_EXISTING_PROCESS'
    } else {
        'PORTABLE_SANDBOX_PREFLIGHT_PASS_NO_FILES_NO_START'
    }
    [pscustomobject]@{
        status = $preflightStatus
        checkedAt = [DateTime]::UtcNow.ToString('o')
        portableVersion = $portableVersion
        sourceLauncher = $portableLauncher
        sourceAppDirectory = $portableProgramDirectory
        sourceDataDirectoryUsed = $false
        sourceDataDirectoryModified = $false
        plannedSandboxRoot = $sandboxRoot
        plannedLauncherCopy = Join-Path $sandboxRoot 'BitwigStudio6Portable.exe'
        plannedAppInfoCopy = Join-Path $sandboxRoot 'App\AppInfo'
        plannedReadOnlyAppDirectoryJunction = Join-Path $sandboxRoot 'App\BitwigStudio6'
        plannedFreshDataDirectory = Join-Path $sandboxRoot 'Data'
        plannedLocalAppDataDirectory = Join-Path $sandboxRoot 'Data\LocalAppData'
        plannedRoamingAppDataDirectory = Join-Path $sandboxRoot 'Data\RoamingAppData'
        appDataAndLocalAppDataAreIsolated = $true
        extensionId = $expectedExtensionId
        extensionBuildId = $expectedExtensionBuild
        backendBuildId = $expectedBackendBuild
        bridgePort = $expectedPort
        candidatePortAvailable = $preflightPortListeners.Count -eq 0
        existingBitwigProcessCount = $preflightBitwigProcesses.Count
        existingBitwigProcessNames = @($preflightBitwigProcesses | ForEach-Object Name | Sort-Object -Unique)
        preparationAllowed = $preflightPortListeners.Count -eq 0
        launchBlockedByExistingBitwigProcess = $preflightBitwigProcesses.Count -gt 0
        expectedProjectName = $expectedProject
        candidateArchiveSha256 = $archiveHash
        backendSourceSha256 = $backendHashText
        processStarted = $false
        nativeCalls = 0
        bridgeCalls = 0
    } | ConvertTo-Json -Depth 4
    exit 0
}

if (-not $PrepareOnly) {
    throw 'PORTABLE_SANDBOX_COMPUTER_USE_LAUNCH_REQUIRED'
}

if ([string]::IsNullOrWhiteSpace($ApprovalPath)) {
    throw 'PORTABLE_SANDBOX_A1_REQUIRED'
}
$resolvedApprovalPath = (Resolve-Path -LiteralPath $ApprovalPath).Path
$docsRoot = (Resolve-Path -LiteralPath (Join-Path $repoRoot 'docs')).Path
if (-not $resolvedApprovalPath.StartsWith($docsRoot + [System.IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'PORTABLE_SANDBOX_A1_PATH_OUTSIDE_DOCS'
}
$approval = Get-Content -LiteralPath $resolvedApprovalPath -Raw | ConvertFrom-Json -DateKind String
$approvalTime = [DateTimeOffset]::Parse([string]$approval.approvalRecordedAt, [Globalization.CultureInfo]::InvariantCulture).UtcDateTime
$approvalExpiry = [DateTimeOffset]::Parse([string]$approval.executionStatus.authorizationFreshnessExpiresAt, [Globalization.CultureInfo]::InvariantCulture).UtcDateTime
$approvalDuration = $approvalExpiry - $approvalTime
$now = [DateTime]::UtcNow
if ($approval.status -ne 'A1_USER_AUTHORIZED' -or $approvalTime -gt $now -or
    ($now - $approvalTime).TotalMinutes -ge 20 -or $approvalDuration -le [TimeSpan]::Zero -or
    $approvalDuration -gt [TimeSpan]::FromMinutes(20) -or $approvalExpiry -le $now) {
    throw 'PORTABLE_SANDBOX_A1_MISSING_OR_STALE'
}
if ($approval.host.bridgePort -ne $expectedPort -or $approval.host.excludedPid -ne 81416 -or
    $approval.scope.expectedExactProjectName -ne $expectedProject -or
    $approval.scope.extensionId -ne $expectedExtensionId -or
    $approval.scope.extensionBuildId -ne $expectedExtensionBuild -or
    $approval.scope.backendBuildId -ne $expectedBackendBuild) {
    throw 'PORTABLE_SANDBOX_A1_CANDIDATE_MISMATCH'
}
if (Compare-Object $requiredWrites @($approval.approvedTools.write)) {
    throw 'PORTABLE_SANDBOX_A1_WRITE_SCOPE_MISMATCH'
}
if (Compare-Object $requiredReads @($approval.approvedTools.read)) {
    throw 'PORTABLE_SANDBOX_A1_READ_SCOPE_MISMATCH'
}
$actualConditionalNames = @($approval.approvedTools.conditionalRead.PSObject.Properties | ForEach-Object Name)
if (Compare-Object @($requiredConditionalReads.Keys) $actualConditionalNames) {
    throw 'PORTABLE_SANDBOX_A1_CONDITIONAL_READ_SCOPE_MISMATCH'
}
foreach ($condition in $requiredConditionalReads.GetEnumerator()) {
    $actualCondition = $approval.approvedTools.conditionalRead.PSObject.Properties[$condition.Key].Value
    if ($actualCondition -ne $condition.Value) {
        throw 'PORTABLE_SANDBOX_A1_CONDITIONAL_READ_SCOPE_MISMATCH'
    }
}
if (Compare-Object $requiredProhibitions @($approval.executionStatus.prohibitedOperations)) {
    throw 'PORTABLE_SANDBOX_A1_PROHIBITION_SCOPE_MISMATCH'
}
if ($approval.executionStatus.manualUiInstallationApproved -ne $true -or
    $approval.executionStatus.installationApprovalForThisArchiveRecorded -ne $true) {
    throw 'PORTABLE_SANDBOX_UI_INSTALLATION_NOT_APPROVED'
}

$candidateListeners = @(Get-NetTCPConnection -State Listen -LocalPort $expectedPort -ErrorAction SilentlyContinue)
if ($candidateListeners.Count -ne 0) {
    throw 'PORTABLE_SANDBOX_CANDIDATE_PORT_ALREADY_IN_USE'
}
$runningBitwigProcesses = @(Get-CimInstance Win32_Process -Filter "name LIKE 'Bitwig%.exe'" -ErrorAction Stop)
# This mode only stages a fresh TEMP profile; it never starts or attaches to Bitwig.
# Keep the existing process snapshot for the later @oai/sky launch decision and audit.

New-Item -ItemType Directory -Path $sandboxRoot -ErrorAction Stop | Out-Null
$sandboxAppRoot = Join-Path $sandboxRoot 'App'
$sandboxAppInfo = Join-Path $sandboxAppRoot 'AppInfo'
$sandboxProgramDirectory = Join-Path $sandboxAppRoot 'BitwigStudio6'
$sandboxData = Join-Path $sandboxRoot 'Data'
New-Item -ItemType Directory -Path $sandboxAppRoot -ErrorAction Stop | Out-Null
Copy-Item -LiteralPath $portableAppInfo -Destination $sandboxAppInfo -Recurse
New-Item -ItemType Junction -Path $sandboxProgramDirectory -Target $portableProgramDirectory -ErrorAction Stop | Out-Null
New-Item -ItemType Directory -Path (Join-Path $sandboxData 'LocalAppData') -Force -ErrorAction Stop | Out-Null
New-Item -ItemType Directory -Path (Join-Path $sandboxData 'RoamingAppData') -Force -ErrorAction Stop | Out-Null
$sandboxLauncherInfoPath = Join-Path $sandboxAppInfo 'Launcher\BitwigStudio6Portable.ini'
$launcherInfoText = [System.IO.File]::ReadAllText($sandboxLauncherInfoPath)
$localAppDataAssignment = 'LOCALAPPDATA=%PAL:DataDir%\LocalAppData'
$roamingAppDataAssignment = 'APPDATA=%PAL:DataDir%\RoamingAppData'
if (-not $launcherInfoText.Contains($localAppDataAssignment) -or $launcherInfoText -match '(?m)^APPDATA=') {
    throw 'PORTABLE_SANDBOX_COPIED_ENVIRONMENT_UNEXPECTED'
}
$launcherInfoText = $launcherInfoText.Replace(
    $localAppDataAssignment,
    $localAppDataAssignment + [Environment]::NewLine + $roamingAppDataAssignment
)
[System.IO.File]::WriteAllText($sandboxLauncherInfoPath, $launcherInfoText, [System.Text.UTF8Encoding]::new($false))
$sandboxLauncher = Join-Path $sandboxRoot 'BitwigStudio6Portable.exe'
Copy-Item -LiteralPath $portableLauncher -Destination $sandboxLauncher -ErrorAction Stop
$sandboxCompanionLauncher = Join-Path $sandboxRoot 'BitwigStudio6Portable.bat'
$sandboxCompanionLauncherText = @'
@echo off
setlocal EnableExtensions
set "BASE_DIR=%~dp0"
set "APP_DIR=%BASE_DIR%App\BitwigStudio6"
set "DATA_DIR=%BASE_DIR%Data"
set "LOCALAPPDATA=%DATA_DIR%\LocalAppData"
set "APPDATA=%DATA_DIR%\RoamingAppData"
if not exist "%LOCALAPPDATA%" mkdir "%LOCALAPPDATA%"
if not exist "%APPDATA%" mkdir "%APPDATA%"
pushd "%APP_DIR%" || exit /b 90
start "" /wait "%APP_DIR%\Bitwig Studio.exe" %*
set "APP_EXIT=%ERRORLEVEL%"
popd
exit /b %APP_EXIT%
'@
[System.IO.File]::WriteAllText($sandboxCompanionLauncher, $sandboxCompanionLauncherText, [System.Text.Encoding]::ASCII)
$sandboxCompanionLauncherHash = (Get-FileHash -LiteralPath $sandboxCompanionLauncher -Algorithm SHA256).Hash.ToLowerInvariant()
$launcherHash = (Get-FileHash -LiteralPath $sandboxLauncher -Algorithm SHA256).Hash.ToLowerInvariant()
$sourceLauncherHash = (Get-FileHash -LiteralPath $portableLauncher -Algorithm SHA256).Hash.ToLowerInvariant()
if ($launcherHash -ne $sourceLauncherHash) {
    throw 'PORTABLE_SANDBOX_LAUNCHER_COPY_HASH_MISMATCH'
}

$result = [pscustomobject]@{
    status = if ($runningBitwigProcesses.Count -gt 0) { 'PORTABLE_SANDBOX_PREPARED_COMPUTER_USE_LAUNCH_NOT_ATTEMPTED_EXISTING_PROCESS_PRESENT' } else { 'PORTABLE_SANDBOX_READY_FOR_COMPUTER_USE_LAUNCH' }
    preparedAt = [DateTime]::UtcNow.ToString('o')
    processStarted = $false
    sandboxLauncher = $sandboxLauncher
    sandboxCompanionLauncher = $sandboxCompanionLauncher
    launcherSha256 = $launcherHash
    sandboxCompanionLauncherSha256 = $sandboxCompanionLauncherHash
    sourceLauncherSha256 = $sourceLauncherHash
    portableVersion = $portableVersion
    sandboxRoot = $sandboxRoot
    sandboxDataDirectory = $sandboxData
    sandboxLocalAppDataDirectory = Join-Path $sandboxData 'LocalAppData'
    sandboxRoamingAppDataDirectory = Join-Path $sandboxData 'RoamingAppData'
    launcherConfigAppDataIsolated = $true
    sourcePortableDataDirectoryUsed = $false
    sourcePortableDataDirectoryModified = $false
    existingBitwigProcessCount = $runningBitwigProcesses.Count
    existingBitwigProcessIds = @($runningBitwigProcesses | ForEach-Object { $_.ProcessId })
    existingBitwigProcessNames = @($runningBitwigProcesses | ForEach-Object { $_.Name } | Sort-Object -Unique)
    launchRequiresComputerUse = $true
    launchBlockedByExistingBitwigProcess = $runningBitwigProcesses.Count -gt 0
    bridgePort = $expectedPort
    expectedProjectName = $expectedProject
    extensionId = $expectedExtensionId
    extensionBuildId = $expectedExtensionBuild
    extensionInstalled = $false
    projectOpened = $false
    bridgeVerified = $false
    g0Passed = $false
    nativeCalls = 0
    bridgeCalls = 0
}
$resultPath = Join-Path $sandboxRoot 'PREPARE_RESULT.json'
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $resultPath -Encoding utf8 -NoNewline
$result | ConvertTo-Json -Depth 5
