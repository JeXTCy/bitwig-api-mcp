# Installed OpenCode MCP client only. No agent/model run and no Bitwig tool call.
param([string]$OpenCodePath)
$ErrorActionPreference = 'Stop'
$report = [ordered]@{
    timestamp = [DateTime]::UtcNow.ToString('o')
    status = 'FAIL'
    endpoint = 'http://127.0.0.1:8875/mcp'
    isolatedConfig = $true
    nativeControlVerified = $false
    modelRunPerformed = $false
    openCodeE2EVerified = $false
}
try {
    $sourceConfig = Join-Path $env:USERPROFILE '.config\opencode\opencode.json'
    $config = Get-Content -LiteralPath $sourceConfig -Raw | ConvertFrom-Json
    if ($config.mcp.'bitwig-mcp'.type -ne 'remote' -or $config.mcp.'bitwig-mcp'.url -ne $report.endpoint -or $config.mcp.'bitwig-mcp'.enabled -eq $false) { throw 'SELECTED_REMOTE_ENTRY_INVALID' }
    if ($config.mcp.'bitwig-mcp'.headers -or $config.mcp.'bitwig-mcp'.oauth) { throw 'AUTHENTICATED_CONFIG_REQUIRES_SEPARATE_CHECK' }
    if (-not $OpenCodePath) {
        $command = Get-Command opencode -ErrorAction Stop
        $OpenCodePath = Join-Path (Split-Path $command.Source) 'node_modules\opencode-ai\bin\opencode.exe'
    }
    if (-not (Test-Path -LiteralPath $OpenCodePath -PathType Leaf)) { throw 'OPENCODE_EXECUTABLE_MISSING' }
    # Managed config can override the isolated selection. Inspect, never change it.
    foreach ($file in @('opencode.json','opencode.jsonc')) {
        if (Test-Path -LiteralPath (Join-Path $env:ProgramData "opencode\$file")) { throw 'MANAGED_CONFIG_REQUIRES_SEPARATE_CHECK' }
    }
    $scratch = Join-Path ([IO.Path]::GetTempPath()) ('bitwig-opencode-check-' + [Guid]::NewGuid().ToString('N'))
    $configDir = Join-Path $scratch 'config\opencode'
    New-Item -ItemType Directory -Path $configDir -Force | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $scratch '.git') | Out-Null
    $entries = [ordered]@{}
    foreach ($property in $config.mcp.PSObject.Properties) { $entries[$property.Name] = @{ enabled = $false } }
    $entries['bitwig-mcp'] = @{ type = 'remote'; url = $report.endpoint; enabled = $true; oauth = $false; timeout = 5000 }
    $isolated = @{ mcp = $entries; autoupdate = $false } | ConvertTo-Json -Depth 10 -Compress
    [IO.File]::WriteAllText((Join-Path $configDir 'opencode.json'), $isolated)
    $start = [Diagnostics.ProcessStartInfo]::new()
    $start.FileName = $OpenCodePath
    $start.Arguments = 'mcp list --pure'
    $start.WorkingDirectory = $scratch
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    foreach ($name in @('OPENCODE_CONFIG','OPENCODE_CONFIG_DIR','OPENCODE_CONFIG_CONTENT')) { $start.EnvironmentVariables.Remove($name) }
    $start.EnvironmentVariables['XDG_CONFIG_HOME'] = Join-Path $scratch 'config'
    $start.EnvironmentVariables['XDG_DATA_HOME'] = Join-Path $scratch 'data'
    $start.EnvironmentVariables['XDG_CACHE_HOME'] = Join-Path $scratch 'cache'
    $start.EnvironmentVariables['XDG_STATE_HOME'] = Join-Path $scratch 'state'
    $start.EnvironmentVariables['OPENCODE_CONFIG_CONTENT'] = $isolated
    $process = [Diagnostics.Process]::Start($start)
    $stdout = $process.StandardOutput.ReadToEndAsync()
    $stderr = $process.StandardError.ReadToEndAsync()
    if (-not $process.WaitForExit(30000)) {
        # Only this metadata-only CLI child; never a Bitwig or MCP host process.
        $process.Kill()
        throw 'OWN_METADATA_CLI_TIMEOUT'
    }
    $output = $stdout.GetAwaiter().GetResult() + $stderr.GetAwaiter().GetResult()
    $clean = [regex]::Replace($output, '\x1B\[[0-?]*[ -/]*[@-~]', '')
    $report.cliExitCode = $process.ExitCode
    $report.selectedEntryRecognized = $clean -match '\bbitwig-mcp\s+(connected|failed|disabled|needs authentication)\b'
    $report.selectedEntryConnected = $clean -match '\bbitwig-mcp\s+connected\b'
    $report.selectedEntryFailed = $clean -match '\bbitwig-mcp\s+failed\b'
    $report.otherConfiguredEntriesDisabled = $entries.Count - 1
    $report.scratchDirectory = $scratch
    $report.evidence = 'INSTALLED_OPENCODE_MCP_LIST_ONLY'
    if ($process.ExitCode -eq 0 -and $report.selectedEntryConnected) { $report.status = 'PASS_OPENCODE_CONNECTION_ONLY' }
    else { $report.reason = 'OPENCODE_NOT_CONNECTED' }
    $process.Dispose()
} catch {
    # Whitelist local errors; do not reflect CLI/config/remote exception text.
    $known = @('SELECTED_REMOTE_ENTRY_INVALID','AUTHENTICATED_CONFIG_REQUIRES_SEPARATE_CHECK','OPENCODE_EXECUTABLE_MISSING','MANAGED_CONFIG_REQUIRES_SEPARATE_CHECK','OWN_METADATA_CLI_TIMEOUT')
    $report.reason = if ($known -contains $_.Exception.Message) { $_.Exception.Message } else { 'LOCAL_OPENCODE_CHECK_FAILED' }
}
$report | ConvertTo-Json -Depth 6
if ($report.status -eq 'PASS_OPENCODE_CONNECTION_ONLY') { exit 0 } else { exit 1 }
