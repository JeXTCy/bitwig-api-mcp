[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts/controlled-native-install-io-20261019.ps1')
$taskCases=[Collections.Generic.List[object]]::new()
$taskTempParent=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$taskFixture=Join-Path $taskTempParent ('bitwig-install-io-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskFixture|Out-Null
$taskSource=Join-Path $taskFixture 'candidate.bin';$taskTarget=Join-Path $taskFixture 'target.bin';$taskFallback=Join-Path $taskFixture 'fallback.bin'
function Reset-Fixture {
 [IO.File]::WriteAllBytes($taskSource,[byte[]](0,1,2,255,17,9))
 [IO.File]::WriteAllBytes($taskTarget,[byte[]](7,8,9,0))
 [IO.File]::WriteAllBytes($taskFallback,[byte[]](7,8,9,0))
}
function Invoke-Fixture([scriptblock]$Environment={}) {
 Invoke-ControlledArchiveCopy -Source $taskSource -Target $taskTarget -Fallback $taskFallback -ExpectedSourceSha256 $taskSourceHash -ExpectedBeforeSha256 $taskBeforeHash -VerifyEnvironment $Environment
}
function Assert-Fixture([bool]$Condition,[string]$Code){if(!$Condition){throw $Code}}
function Assert-Case([string]$Name,[scriptblock]$Body){Reset-Fixture;& $Body;$taskCases.Add([ordered]@{name=$Name;status='PASS'})}
try{
 Reset-Fixture
 $taskSourceHash=Get-ControlledFileHash $taskSource;$taskBeforeHash=Get-ControlledFileHash $taskTarget
 Assert-Case 'Exactly one real synthetic file copy and independent byte/hash readback' {
  $taskResult=Invoke-Fixture
  Assert-Fixture ($taskResult.verified -and $taskResult.copyAttempted -and $taskResult.copyReturned) 'COPY_NOT_VERIFIED'
  Assert-Fixture (([Convert]::ToBase64String([IO.File]::ReadAllBytes($taskTarget))) -ceq ([Convert]::ToBase64String([IO.File]::ReadAllBytes($taskSource)))) 'BYTES_DIFFER'
  Assert-Fixture ((Get-ControlledFileHash $taskFallback) -ceq $taskBeforeHash) 'FALLBACK_CHANGED'
  Assert-Fixture (@(Get-ChildItem -LiteralPath $taskFixture -Force).Count -eq 3) 'EXTRA_BACKUP_CREATED'
 }
 foreach($taskCase in @(
  @{name='Changed target prehash';file=$taskTarget;code='CONTROLLED_INSTALL_TARGET_CHANGED'},
  @{name='Changed candidate bytes';file=$taskSource;code='CONTROLLED_INSTALL_ARCHIVE_CHANGED'},
  @{name='Fallback differs from target baseline';file=$taskFallback;code='CONTROLLED_INSTALL_FALLBACK_MISMATCH'}
 )){
  Assert-Case $taskCase.name {
   [IO.File]::WriteAllText($taskCase.file,'changed fixture')
   $taskUnchanged=Get-ControlledFileHash $taskTarget;$taskResult=Invoke-Fixture
   Assert-Fixture (!$taskResult.copyAttempted -and !$taskResult.verified -and $taskResult.errorCode -ceq $taskCase.code) 'EXPECTED_PRECOPY_REJECTION'
   Assert-Fixture ((Get-ControlledFileHash $taskTarget) -ceq $taskUnchanged) 'REJECTED_TARGET_CHANGED'
  }
 }
 Assert-Case 'Environment gate failure stops before copy without logging arbitrary message' {
  $taskResult=Invoke-Fixture {throw 'synthetic private exception message must not be returned'}
  Assert-Fixture (!$taskResult.copyAttempted -and !$taskResult.verified -and $null -eq $taskResult.errorCode -and $null -eq $taskResult.actualSha256) 'ENVIRONMENT_NOT_BLOCKED'
  Assert-Fixture ((Get-ControlledFileHash $taskTarget) -ceq $taskBeforeHash) 'GATE_TARGET_CHANGED'
 }
 Assert-Case 'Target revalidated after environment callback' {
  $taskResult=Invoke-Fixture {[IO.File]::WriteAllText($taskTarget,'changed by synthetic environment')}
  Assert-Fixture (!$taskResult.copyAttempted -and $taskResult.errorCode -ceq 'CONTROLLED_INSTALL_TARGET_CHANGED') 'POST_GATE_CHANGE_MISSED'
 }
 Assert-Case 'Directory cannot substitute for target file' {
  Remove-Item -LiteralPath $taskTarget
  New-Item -ItemType Directory -Path $taskTarget|Out-Null
  try{
   $taskResult=Invoke-Fixture
   Assert-Fixture (!$taskResult.copyAttempted -and $taskResult.errorCode -ceq 'CONTROLLED_INSTALL_NOT_REGULAR_FILE') 'DIRECTORY_ACCEPTED'
  }finally{Remove-Item -LiteralPath $taskTarget}
 }
 Assert-Case 'Overlapping source and target paths reject before environment callback' {
  $taskResult=Invoke-ControlledArchiveCopy -Source $taskTarget -Target $taskTarget -Fallback $taskFallback -ExpectedSourceSha256 $taskSourceHash -ExpectedBeforeSha256 $taskBeforeHash -VerifyEnvironment {throw 'callback should never be entered'}
  Assert-Fixture (!$taskResult.copyAttempted -and $taskResult.errorCode -ceq 'CONTROLLED_INSTALL_OVERLAPPING_PATHS') 'OVERLAP_ACCEPTED'
 }
 Assert-Case 'Exclusive target lock reports failed copy with no retry or rollback' {
  # Acquire lock after initial prehash checks via an intercepted copy adapter.
  $script:taskCopyCalls=0
  function Copy-Item {
   param([string]$LiteralPath,[string]$Destination,[string]$ErrorAction)
   $script:taskCopyCalls++
   $taskLock=[IO.File]::Open($Destination,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::None)
   try{Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination -ErrorAction Stop}finally{$taskLock.Dispose()}
  }
  try{
   $taskResult=Invoke-Fixture
   Assert-Fixture ($taskResult.copyAttempted -and !$taskResult.copyReturned -and !$taskResult.verified -and $script:taskCopyCalls -eq 1) 'LOCK_FAILURE_NOT_RECORDED'
   Assert-Fixture ($taskResult.actualSha256 -ceq $taskBeforeHash -and $null -ne $taskResult.errorType) 'FAILED_COPY_READBACK_MISSING'
  }finally{Remove-Item Function:\Copy-Item}
 }
 Assert-Case 'Copy return alone cannot confirm changed target bytes' {
  $script:taskCopyCalls=0
  function Copy-Item {
   param([string]$LiteralPath,[string]$Destination,[string]$ErrorAction)
   $script:taskCopyCalls++
   Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination -ErrorAction Stop
   [IO.File]::WriteAllText($Destination,'synthetic post-copy drift')
  }
  try{
   $taskResult=Invoke-Fixture
   Assert-Fixture ($taskResult.copyAttempted -and $taskResult.copyReturned -and !$taskResult.verified -and $script:taskCopyCalls -eq 1) 'WRONG_BYTES_ACCEPTED'
  }finally{Remove-Item Function:\Copy-Item}
 }
 Assert-Case 'Exception after matching bytes remains unconfirmed and is never retried' {
  $script:taskCopyCalls=0
  function Copy-Item {
   param([string]$LiteralPath,[string]$Destination,[string]$ErrorAction)
   $script:taskCopyCalls++
   Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination -ErrorAction Stop
   throw 'synthetic failure after effect'
  }
  try{
   $taskResult=Invoke-Fixture
   Assert-Fixture ($taskResult.copyAttempted -and !$taskResult.copyReturned -and !$taskResult.verified -and $script:taskCopyCalls -eq 1 -and $taskResult.actualSha256 -ceq $taskSourceHash) 'EFFECT_WITH_EXCEPTION_ACCEPTED'
  }finally{Remove-Item Function:\Copy-Item}
 }
 [ordered]@{status='CONTROLLED_INSTALL_SYNTHETIC_FILE_IO_PASS';tests=$taskCases.Count;pass=$taskCases.Count;fail=0;cases=$taskCases;syntheticFileCopyVerified=$true;actualExtensionTargetAccessed=$false;nativeInstallationExecuted=$false;processOrPortInspection=$false;nativeCalls=0;nativeVerified=$false}|ConvertTo-Json -Depth 6 -Compress
}finally{
 # Only remove the directory this test created directly below the resolved temp parent.
 $taskResolved=(Resolve-Path -LiteralPath $taskFixture -ErrorAction Stop).ProviderPath
 if([IO.Path]::GetDirectoryName($taskResolved) -cne $taskTempParent -or [IO.Path]::GetFileName($taskResolved) -notmatch '^bitwig-install-io-[a-f0-9]{32}$') {throw 'UNSAFE_FIXTURE_CLEANUP_PATH'}
 if(((Get-Item -LiteralPath $taskResolved -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'REDIRECTED_FIXTURE_CLEANUP_PATH'}
 Remove-Item -LiteralPath $taskResolved -Recurse -Force
}
