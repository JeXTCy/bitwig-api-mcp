$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$handles = @()
function Send-Receipt($value) { [Console]::Out.WriteLine(($value | ConvertTo-Json -Depth 12 -Compress)); [Console]::Out.Flush() }
function Receive-Command { $line = [Console]::In.ReadLine(); if ($null -eq $line) { throw 'Parent closed the recovery protocol' }; return ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json) }
function Hash-Bytes([byte[]]$bytes) { return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant() }
function Read-Handle($handle) { $handle.Position = 0; $bytes = [byte[]]::new($handle.Length); $read = 0; while ($read -lt $bytes.Length) { $count = $handle.Read($bytes, $read, $bytes.Length - $read); if ($count -eq 0) { throw 'Partial file snapshot' }; $read += $count }; return ,$bytes }
function Process-Identity($item) { return @{ pid = [int]$item.ProcessId; processStart = $item.CreationDate.ToUniversalTime().ToString('O'); executable = $item.ExecutablePath; name = $item.Name; commandLine = $item.CommandLine } }
try {
  $configuration = Receive-Command
  if ($configuration.action -eq 'identity') {
    $item = Get-CimInstance -ClassName Win32_Process -Filter ('ProcessId = ' + [int]$configuration.pid)
    if ($null -eq $item -or $null -eq $item.CreationDate -or [string]::IsNullOrWhiteSpace($item.ExecutablePath)) { throw 'OS identity unavailable' }
    $identity = Process-Identity $item
    Send-Receipt @{ phase = 'identity'; identity = @{ pid = $identity.pid; processStart = $identity.processStart; executable = $identity.executable } }
    exit 0
  }
  if ($configuration.action -ne 'reconcile') { throw 'Unsupported helper action' }
  $directory = [IO.Path]::GetFullPath($configuration.directory)
  $directoryInfo = Get-Item -LiteralPath $directory -Force
  if (-not $directoryInfo.PSIsContainer -or ($directoryInfo.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Ledger directory must be a regular directory' }
  $names = @('native-scope-quarantine.jsonl', '.native-scope-quarantine.initialized', '.native-scope-quarantine.lock')
  $lockPath = [IO.Path]::Combine($directory, $names[2])
  foreach ($name in $names) { $item = Get-Item -LiteralPath ([IO.Path]::Combine($directory, $name)) -Force; if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Recovery requires regular ledger/marker/lock files' } }
  try { $lockHandle = [IO.File]::Open($lockPath, [IO.FileMode]::Open, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None) }
  catch { Send-Receipt @{ phase = 'error'; code = 'WRITER_LOCKED'; message = 'Exclusive OS handle unavailable; a writer or other file user may still own the lock' }; exit 1 }
  $handles += $lockHandle
  $lockBytes = Read-Handle $lockHandle
  if ((Hash-Bytes $lockBytes) -ne $configuration.expectedLockSha256) { Send-Receipt @{ phase = 'error'; code = 'WRITER_LOCK_CHANGED'; message = 'Lock changed before exclusive inspection' }; exit 1 }
  $ledgerHandle = [IO.File]::Open([IO.Path]::Combine($directory, $names[0]), [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  $handles += $ledgerHandle
  $markerHandle = [IO.File]::Open([IO.Path]::Combine($directory, $names[1]), [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  $handles += $markerHandle
  $fileHandles = @($ledgerHandle, $markerHandle, $lockHandle)
  $snapshots = @()
  for ($index = 0; $index -lt $names.Length; $index++) { $bytes = Read-Handle $fileHandles[$index]; $snapshots += @{ name = $names[$index]; sha256 = (Hash-Bytes $bytes); length = $bytes.Length; bytesBase64 = [Convert]::ToBase64String($bytes) } }
  # Query the complete census; missing process birth identities fail closed in JS.
  $processes = @(Get-CimInstance -ClassName Win32_Process | ForEach-Object { if ($null -eq $_.CreationDate) { throw 'Incomplete process birth identity' }; Process-Identity $_ })
  Send-Receipt @{ phase = 'locked'; files = $snapshots; processes = $processes }
  $command = Receive-Command
  if ($command.action -ne 'adopt') { throw 'No adoption instruction' }
  for ($index = 0; $index -lt $names.Length; $index++) { if ((Hash-Bytes (Read-Handle $fileHandles[$index])) -ne $snapshots[$index].sha256) { throw 'Snapshot changed while exclusively inspected' } }
  $replacement = [Convert]::FromBase64String($command.lockTokenBase64)
  if ($replacement.Length -lt 64 -or $replacement.Length -gt 8192) { throw 'Invalid replacement metadata length' }
  $lockHandle.Position = 0
  $lockHandle.Write($replacement, 0, $replacement.Length)
  $lockHandle.SetLength($replacement.Length)
  $lockHandle.Flush($true)
  $newHash = Hash-Bytes (Read-Handle $lockHandle)
  if ($newHash -ne (Hash-Bytes $replacement)) { throw 'Adopted lock readback differs' }
  if ((Hash-Bytes (Read-Handle $ledgerHandle)) -ne $snapshots[0].sha256 -or (Hash-Bytes (Read-Handle $markerHandle)) -ne $snapshots[1].sha256) { throw 'Ledger or marker changed' }
  Send-Receipt @{ phase = 'adopted'; lockSha256 = $newHash; ledgerAndMarkerUnchanged = $true }
} catch {
  Send-Receipt @{ phase = 'error'; code = 'WRITER_OWNER_UNKNOWN'; message = 'Exclusive writer-lock evidence or adoption could not be completed: ' + $_.Exception.Message }
  exit 1
} finally { foreach ($handle in $handles) { $handle.Dispose() } }
