# File-only primitive. The caller owns consent, environment checks and journaling.
function Assert-ControlledRegularPath([string]$Path){
 $taskEntry=Get-Item -LiteralPath $Path -Force -ErrorAction Stop
 if($taskEntry.PSIsContainer){throw 'CONTROLLED_INSTALL_NOT_REGULAR_FILE'}
 while($null -ne $taskEntry){
  if(($taskEntry.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'CONTROLLED_INSTALL_REPARSE_PATH'}
  if($taskEntry -is [IO.FileInfo]){$taskEntry=$taskEntry.Directory}else{$taskEntry=$taskEntry.Parent}
 }
}
function Get-ControlledFileHash([string]$Path){
 Assert-ControlledRegularPath $Path
 return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Invoke-ControlledArchiveCopy {
 [CmdletBinding()]
 param(
  [Parameter(Mandatory)][string]$Source,
  [Parameter(Mandatory)][string]$Target,
  [Parameter(Mandatory)][string]$Fallback,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{64}$')][string]$ExpectedSourceSha256,
  [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{64}$')][string]$ExpectedBeforeSha256,
  [Parameter(Mandatory)][scriptblock]$VerifyEnvironment
 )
 $taskAttempted=$false;$taskReturned=$false;$taskActual=$null;$taskError=$null;$taskCode=$null
 try{
  $taskPaths=@($Source,$Target,$Fallback)|ForEach-Object {[IO.Path]::GetFullPath($_).ToLowerInvariant()}
  if(@($taskPaths|Select-Object -Unique).Count -ne 3){throw 'CONTROLLED_INSTALL_OVERLAPPING_PATHS'}
  & $VerifyEnvironment|Out-Null
  if((Get-ControlledFileHash $Target) -cne $ExpectedBeforeSha256){throw 'CONTROLLED_INSTALL_TARGET_CHANGED'}
  if((Get-ControlledFileHash $Fallback) -cne $ExpectedBeforeSha256){throw 'CONTROLLED_INSTALL_FALLBACK_MISMATCH'}
  if((Get-ControlledFileHash $Source) -cne $ExpectedSourceSha256){throw 'CONTROLLED_INSTALL_ARCHIVE_CHANGED'}
  $taskAttempted=$true
  Copy-Item -LiteralPath $Source -Destination $Target -ErrorAction Stop
  $taskReturned=$true
 }catch{
  $taskError=$_.Exception.GetType().FullName
  # Do not persist arbitrary exception messages, paths or environment contents.
  if($_.Exception.Message -cmatch '^CONTROLLED_INSTALL_[A-Z_]+$'){$taskCode=$_.Exception.Message}
 }
 if($taskAttempted){
  try{$taskActual=Get-ControlledFileHash $Target}catch{if(!$taskError){$taskError=$_.Exception.GetType().FullName}}
 }
 [pscustomobject]@{copyAttempted=$taskAttempted;copyReturned=$taskReturned;actualSha256=$taskActual;verified=($taskReturned -and $taskActual -ceq $ExpectedSourceSha256);errorType=$taskError;errorCode=$taskCode}
}
