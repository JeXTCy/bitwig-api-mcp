[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$ApprovalPath,
    [switch]$PlanOnly,
    [ValidateRange(1, 45)]
    [int]$ObserveSeconds = 20
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$portableRoot = 'C:\#PortableApps\PortableApps\BitwigStudio6Portable'
$program = Join-Path $portableRoot 'App\BitwigStudio6\Bitwig Studio.exe'
$candidateDirectory = Join-Path $repoRoot 'drafts\opencode-dynamic-tool-router-20261021\full191-isolated-test-20261023T043803877Z-d710a6f3'
$candidateMetadataPath = Join-Path $candidateDirectory 'ISOLATED_FULL191_EXTENSION_BUILD.json'
$candidateMetadata = Get-Content -LiteralPath $candidateMetadataPath -Raw | ConvertFrom-Json
$backendBuildInfo = Get-Content -LiteralPath (Join-Path $repoRoot 'release-candidates\note-preflight-evidence-20261010\build-info.json') -Raw | ConvertFrom-Json
$candidateArchive = Join-Path $repoRoot ($candidateMetadata.archive -replace '/', '\')
$expectedProject = 'MCP TEST OpenCode Full191 A1 20261023'
$expectedExtensionId = '9d697558-f990-473b-809a-e74f92051e1b'
$expectedExtensionBuild = 'a43e687943ec815b8b774404d1c2ca451065470e63865c14848b0477c42af485'
$expectedBackendBuild = 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'
$expectedPort = 52390

if (-not (Test-Path -LiteralPath $program -PathType Leaf)) {
    throw 'FULL191_BITWIG_PROGRAM_NOT_FOUND'
}
$version = (Get-Item -LiteralPath $program).VersionInfo.ProductVersion
if ($version -ne '6.0.0') {
    throw 'FULL191_BITWIG_VERSION_MISMATCH'
}

$resolvedApprovalPath = (Resolve-Path -LiteralPath $ApprovalPath).Path
$docsRoot = (Resolve-Path -LiteralPath (Join-Path $repoRoot 'docs')).Path
if (-not $resolvedApprovalPath.StartsWith($docsRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'FULL191_A1_PATH_OUTSIDE_DOCS'
}
$approval = Get-Content -LiteralPath $resolvedApprovalPath -Raw | ConvertFrom-Json
$approvalTime = if ($approval.approvalRecordedAt -is [DateTime]) {
    $approval.approvalRecordedAt.ToUniversalTime()
} else {
    [DateTimeOffset]::Parse([string]$approval.approvalRecordedAt, [Globalization.CultureInfo]::InvariantCulture).UtcDateTime
}
$now = [DateTime]::UtcNow
if ($approval.status -ne 'A1_USER_AUTHORIZED' -or ($now - $approvalTime).TotalMinutes -gt 30 -or $approvalTime -gt $now) {
    throw 'FULL191_A1_MISSING_OR_STALE'
}
$approvalExpiry = if ($approval.executionStatus.authorizationFreshnessExpiresAt -is [DateTime]) {
    $approval.executionStatus.authorizationFreshnessExpiresAt.ToUniversalTime()
} else {
    [DateTimeOffset]::Parse([string]$approval.executionStatus.authorizationFreshnessExpiresAt, [Globalization.CultureInfo]::InvariantCulture).UtcDateTime
}
if ($approvalExpiry -le $now) {
    throw 'FULL191_A1_EXPIRED'
}
if ($approval.host.bridgePort -ne $expectedPort -or $approval.host.excludedPid -ne 81416 -or
    $approval.scope.expectedExactProjectName -ne $expectedProject -or
    $approval.scope.extensionId -ne $expectedExtensionId -or
    $approval.scope.extensionBuildId -ne $expectedExtensionBuild -or
    $approval.scope.backendBuildId -ne $expectedBackendBuild) {
    throw 'FULL191_A1_CANDIDATE_MISMATCH'
}
$requiredWrites = @('bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes', 'bitwig_create_cue_marker')
if (Compare-Object $requiredWrites $approval.approvedTools.write) {
    throw 'FULL191_A1_WRITE_SCOPE_MISMATCH'
}
if ($approval.executionStatus.manualUiInstallationApproved -ne $true) {
    throw 'FULL191_TEST_UI_ACTIVATION_NOT_APPROVED'
}

if ($candidateMetadata.status -ne 'OFFLINE_FULL191_EXTENSION_CANDIDATE_BUILT_AND_BYTECODE_VERIFIED' -or
    $candidateMetadata.extensionId -ne $expectedExtensionId -or
    $candidateMetadata.extensionBuildId -ne $expectedExtensionBuild -or
    $backendBuildInfo.buildId -ne $expectedBackendBuild -or
    $candidateMetadata.bridgePort -ne $expectedPort) {
    throw 'FULL191_EXTENSION_CANDIDATE_IDENTITY_MISMATCH'
}
$backendPaths = @('src/opencode-full191-backend.mjs', 'src/opencode-slim-bitwig-binding.mjs', 'src/opencode-slim-live-binding.mjs')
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
    throw 'FULL191_LIVE_BACKEND_SOURCE_HASH_MISMATCH'
}
if (-not (Test-Path -LiteralPath $candidateArchive -PathType Leaf)) {
    throw 'FULL191_EXTENSION_CANDIDATE_ARCHIVE_MISSING'
}
$resolvedArchivePath = (Resolve-Path -LiteralPath $candidateArchive).Path
if (-not $resolvedArchivePath.StartsWith($repoRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'FULL191_EXTENSION_CANDIDATE_OUTSIDE_WORKSPACE'
}
$archiveHash = (Get-FileHash -LiteralPath $candidateArchive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($archiveHash -ne $candidateMetadata.archiveSha256.ToLowerInvariant()) {
    throw 'FULL191_EXTENSION_CANDIDATE_ARCHIVE_HASH_MISMATCH'
}

$portListeners = @(Get-NetTCPConnection -State Listen -LocalPort $expectedPort -ErrorAction SilentlyContinue)
if ($portListeners.Count -ne 0) {
    throw 'FULL191_CANDIDATE_PORT_ALREADY_IN_USE'
}
$runningBitwigProcesses = @(Get-CimInstance Win32_Process -Filter "name LIKE 'Bitwig%.exe'" -ErrorAction Stop)

if ($PlanOnly) {
    $preflightStatus = if ($runningBitwigProcesses.Count -gt 0) {
        'CANDIDATE_PREFLIGHT_BLOCKED_BITWIG_PROCESS_RUNNING'
    } else {
        'CANDIDATE_PREFLIGHT_PASS_NO_START'
    }
    [pscustomobject]@{
        status = $preflightStatus
        checkedAt = [DateTime]::UtcNow.ToString('o')
        processStarted = $false
        processPath = $program
        portableVersion = $version
        extensionId = $expectedExtensionId
        extensionBuildId = $expectedExtensionBuild
        backendBuildId = $backendBuildInfo.buildId
        backendSourceSha256 = $backendHashText
        archiveSha256 = $archiveHash
        bridgePortAvailable = $true
        existingBitwigProcessCount = $runningBitwigProcesses.Count
        existingBitwigProcessNames = @($runningBitwigProcesses | ForEach-Object Name | Sort-Object -Unique)
        launchBlockedByExistingBitwigProcess = $runningBitwigProcesses.Count -gt 0
        nativeCalls = 0
    } | ConvertTo-Json -Depth 4
    exit 0
}

if ($runningBitwigProcesses.Count -ne 0) {
    throw 'FULL191_BITWIG_PROCESS_ALREADY_RUNNING'
}

$profileId = [guid]::NewGuid().ToString('N')
$profileRoot = Join-Path $env:TEMP ("Bitwig-MCP-Full191-$($now.ToString('yyyyMMddTHHmmssZ'))-$profileId")
if (Test-Path -LiteralPath $profileRoot) {
    throw 'FULL191_ISOLATED_PROFILE_ALREADY_EXISTS'
}
$localAppData = Join-Path $profileRoot 'LocalAppData'
New-Item -ItemType Directory -Path $localAppData -Force | Out-Null

$startInfo = [System.Diagnostics.ProcessStartInfo]::new()
$startInfo.FileName = $program
$startInfo.WorkingDirectory = Split-Path -Parent $program
$startInfo.UseShellExecute = $false
$startInfo.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Normal
$startInfo.EnvironmentVariables['LOCALAPPDATA'] = $localAppData
$launchBitwigProcesses = @(Get-CimInstance Win32_Process -Filter "name LIKE 'Bitwig%.exe'" -ErrorAction Stop)
if ($launchBitwigProcesses.Count -ne 0) {
    throw 'FULL191_BITWIG_PROCESS_APPEARED_BEFORE_START'
}
$launchPortListeners = @(Get-NetTCPConnection -State Listen -LocalPort $expectedPort -ErrorAction SilentlyContinue)
if ($launchPortListeners.Count -ne 0) {
    throw 'FULL191_CANDIDATE_PORT_APPEARED_BEFORE_START'
}
$startedProcess = [System.Diagnostics.Process]::Start($startInfo)
if ($null -eq $startedProcess) {
    throw 'FULL191_BITWIG_START_NOT_CONFIRMED'
}

$requestProcessId = $startedProcess.Id
$observationDeadline = [DateTime]::UtcNow.AddSeconds($ObserveSeconds)
$candidateAppProcesses = @()
$candidateLauncherProcesses = @()
$candidateWindowTitles = @()
$bridgeListeners = @()
do {
    $candidateAppProcesses = @(Get-CimInstance Win32_Process -Filter "name='BitwigStudioApp.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.ExecutablePath -like "$portableRoot\App\BitwigStudio6\*" })
    $candidateLauncherProcesses = @(Get-CimInstance Win32_Process -Filter "name='Bitwig Studio.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.ExecutablePath -like "$portableRoot\App\BitwigStudio6\*" })
    $candidateWindowTitles = @($candidateAppProcesses | ForEach-Object {
        (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).MainWindowTitle
    } | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
    $bridgeListeners = @(Get-NetTCPConnection -State Listen -LocalPort $expectedPort -ErrorAction SilentlyContinue)
    if ($candidateWindowTitles.Count -gt 0 -or $bridgeListeners.Count -gt 0) {
        break
    }
    if ([DateTime]::UtcNow -lt $observationDeadline) { Start-Sleep -Milliseconds 1000 }
} while ([DateTime]::UtcNow -lt $observationDeadline)

$bridgeOwnerProcessId = if ($bridgeListeners.Count -gt 0) { $bridgeListeners[0].OwningProcess } else { $null }
$bridgeOwner = if ($null -ne $bridgeOwnerProcessId) { Get-CimInstance Win32_Process -Filter "ProcessId=$bridgeOwnerProcessId" -ErrorAction SilentlyContinue } else { $null }
$bridgeOwnerIsCandidate = $null -ne $bridgeOwner -and $bridgeOwner.Name -eq 'BitwigStudioApp.exe' -and $bridgeOwner.ExecutablePath -like "$portableRoot\App\BitwigStudio6\*"
$startStatus = if ($bridgeListeners.Count -gt 0 -and $bridgeOwnerIsCandidate) {
    'CANDIDATE_BRIDGE_LISTENER_OBSERVED_NOT_G0'
} elseif ($bridgeListeners.Count -gt 0) {
    'BRIDGE_OWNER_PROCESS_MISMATCH_NOT_CONTACTED'
} elseif ($candidateWindowTitles.Count -gt 0) {
    'BITWIG_WINDOW_OBSERVED_PROJECT_UNVERIFIED'
} elseif ($candidateAppProcesses.Count -gt 0) {
    'BITWIG_APP_PROCESS_RUNNING_WINDOW_UNVERIFIED'
} elseif ($candidateLauncherProcesses.Count -gt 0) {
    'BITWIG_LAUNCHER_RUNNING_APP_UNVERIFIED'
} else {
    'BITWIG_START_NOT_CONFIRMED'
}

[pscustomobject]@{
    status = $startStatus
    startedAt = [DateTime]::UtcNow.ToString('o')
    processStartRequestIssued = $true
    requestProcessId = $requestProcessId
    processStarted = $candidateAppProcesses.Count -gt 0
    appProcessIds = @($candidateAppProcesses | ForEach-Object ProcessId)
    launcherProcessIds = @($candidateLauncherProcesses | ForEach-Object ProcessId)
    windowTitles = $candidateWindowTitles
    portableVersion = $version
    program = $program
    profileRoot = $profileRoot
    localAppData = $localAppData
    extensionId = $expectedExtensionId
    extensionBuildId = $expectedExtensionBuild
    bridgePort = $expectedPort
    bridgeListenerObserved = $bridgeListeners.Count -gt 0
    bridgeOwnerProcessId = $bridgeOwnerProcessId
    bridgeOwnerIsCandidate = $bridgeOwnerIsCandidate
    projectNameExpected = $expectedProject
    extensionInstalled = $false
    projectOpened = $false
    bridgeVerified = $false
    g0Passed = $false
    nativeCalls = 0
    automaticRetry = $false
    projectOrExtensionUiStateVerified = $false
} | ConvertTo-Json -Depth 4
