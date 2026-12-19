# Pure ownership receipt check. Does not inspect OS processes or send HTTP.
function Test-ControlledHostPath {
 param($Observed,$Expected)
 if($Observed -isnot [string] -or $Expected -isnot [string] -or
    [string]::IsNullOrWhiteSpace($Observed) -or [string]::IsNullOrWhiteSpace($Expected) -or
    $Observed.IndexOfAny([char[]]@([char]0,[char]10,[char]13,[char]34)) -ge 0 -or
    $Expected.IndexOfAny([char[]]@([char]0,[char]10,[char]13,[char]34)) -ge 0){return $false}
 try {
  $taskObserved=$Observed.Replace([char]47,[char]92)
  $taskExpected=$Expected.Replace([char]47,[char]92)
  # Only fully qualified local Windows paths from the controlled launcher.
  if($taskObserved -cnotmatch '\A[A-Za-z]:\\' -or $taskExpected -cnotmatch '\A[A-Za-z]:\\'){return $false}
  return [string]::Equals([IO.Path]::GetFullPath($taskObserved),[IO.Path]::GetFullPath($taskExpected),[StringComparison]::OrdinalIgnoreCase)
 } catch {return $false}
}
function Test-ControlledHostCommandLine {
 param($CommandLine,[string]$Node,[string]$Entry,[string]$ReadinessPlanSha256)
 if($CommandLine -isnot [string] -or $ReadinessPlanSha256 -cnotmatch '\A[a-f0-9]{64}\z'){return $false}
 # Match the exact known Start-Process template, not an arbitrary shell grammar.
 # Flags and digest are case-sensitive; only Windows paths ignore letter case.
 $taskCommand=[regex]::Match($CommandLine,'\A"(?<node>[^\r\n"]+)" --experimental-import-meta-resolve "(?<entry>[^\r\n"]+)" --start (?<hash>[a-f0-9]{64})\z',[Text.RegularExpressions.RegexOptions]::CultureInvariant)
 return ($taskCommand.Success -and
  (Test-ControlledHostPath $taskCommand.Groups['node'].Value $Node) -and
  (Test-ControlledHostPath $taskCommand.Groups['entry'].Value $Entry) -and
  [string]::Equals($taskCommand.Groups['hash'].Value,$ReadinessPlanSha256,[StringComparison]::Ordinal))
}
function Assert-ControlledHostReceipt {
 [CmdletBinding()]
 param($Process,$Listeners,$Version,[int]$ExpectedPid,[string]$Node,[string]$Entry,[datetime]$StartedAt,[string]$ReadinessPlanSha256)
 if($null -eq $Process -or $Process.ProcessId -ne $ExpectedPid -or
    !(Test-ControlledHostPath $Process.ExecutablePath $Node) -or
    $Process.CreationDate -isnot [datetime] -or
    !(Test-ControlledHostCommandLine $Process.CommandLine $Node $Entry $ReadinessPlanSha256) -or
    [Math]::Abs(($Process.CreationDate.ToUniversalTime()-$StartedAt.ToUniversalTime()).TotalSeconds) -gt 2){
  throw 'CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED'
 }
 $taskOwned=@($Listeners|Where-Object {$_.LocalPort -eq 8875 -and $_.LocalAddress -eq '127.0.0.1' -and $_.OwningProcess -eq $ExpectedPid})
 if($taskOwned.Count -ne 1 -or @($Listeners|Where-Object {$_.LocalPort -eq 8875}).Count -ne 1){throw 'CONTROLLED_HOST_LISTENER_OWNER_UNVERIFIED'}
 if($Version.buildId -cne 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'){throw 'CONTROLLED_HOST_HTTP_BUILD_UNVERIFIED'}
}
