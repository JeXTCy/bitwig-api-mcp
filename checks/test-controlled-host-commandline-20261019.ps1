[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path (Split-Path -Parent $PSScriptRoot) 'scripts/controlled-host-start-policy-20261019.ps1')
$taskCases=[Collections.Generic.List[object]]::new()
$taskSupportsPlanHash=(Get-Command Assert-ControlledHostReceipt).Parameters.ContainsKey('ReadinessPlanSha256')
function New-CommandFixture {
 $taskTime=[datetime]'2026-10-19T00:00:00Z'
 return @{Process=[pscustomobject]@{ProcessId=500;ExecutablePath='C:\Program Files\nodejs\node.exe';CommandLine=('"C:\Program Files\nodejs\node.exe" --experimental-import-meta-resolve "C:\SYNTHETIC\run-owned-host.mjs" --start '+('a'*64));CreationDate=$taskTime};Listeners=@([pscustomobject]@{LocalPort=8875;LocalAddress='127.0.0.1';OwningProcess=500});Version=[pscustomobject]@{buildId='cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824'};ExpectedPid=500;Node='C:/Program Files/nodejs/node.exe';Entry='C:\SYNTHETIC\run-owned-host.mjs';StartedAt=$taskTime;ReadinessPlanSha256=('a'*64)}
}
function Invoke-CommandFixture($Fixture) {
 $taskArgs=$Fixture.Clone()
 # The baseline policy predates the expected-hash parameter. Omit only that
 # new parameter when reproducing its original substring behavior.
 if(!$taskSupportsPlanHash){$taskArgs.Remove('ReadinessPlanSha256')}
 Assert-ControlledHostReceipt @taskArgs
}
function Test-CommandCase([string]$Name,[bool]$Accept,[scriptblock]$Change) {
 $taskF=New-CommandFixture;& $Change $taskF
 $taskFailure=$null
 try {Invoke-CommandFixture $taskF}catch{$taskFailure=$_.Exception.Message}
 $taskPass=if($Accept){$null -eq $taskFailure}else{$null -ne $taskFailure -and $taskFailure.StartsWith('CONTROLLED_HOST_PROCESS_IDENTITY_UNVERIFIED',[StringComparison]::Ordinal)}
 $taskCases.Add([ordered]@{name=$Name;expected=if($Accept){'ACCEPT'}else{'REJECT'};status=if($taskPass){'PASS'}else{'FAIL'};actual=if($taskFailure){'REJECT'}else{'ACCEPT'}})
}
Test-CommandCase 'Exact controlled command with fixed runtime flag start marker and hash' $true {param($f)}
Test-CommandCase 'Windows slash styles denote the same entry' $true {param($f)$f.Entry='C:/SYNTHETIC/run-owned-host.mjs'}
Test-CommandCase 'Windows path letter case is equivalent without changing flags' $true {param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace('C:\Program Files\nodejs\node.exe','c:\program files\nodejs\node.exe').Replace('C:\SYNTHETIC\run-owned-host.mjs','c:\synthetic\RUN-OWNED-HOST.MJS')}
foreach($taskCase in @(
 @{name='Entry filename suffix';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace('run-owned-host.mjs"','run-owned-host.mjs.backup"')}},
 @{name='Expected entry merely a later argument';edit={param($f)$f.Process.CommandLine='"C:\Program Files\nodejs\node.exe" "C:\OTHER.mjs" "C:\SYNTHETIC\run-owned-host.mjs"'}},
 @{name='Expected entry merely inside eval code';edit={param($f)$f.Process.CommandLine='"C:\Program Files\nodejs\node.exe" -e "C:\SYNTHETIC\run-owned-host.mjs"'}},
 @{name='Extra trailing argument';edit={param($f)$f.Process.CommandLine+=' unexpected'}},
 @{name='Wrong launch plan hash';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace(('a'*64),('b'*64))}},
 @{name='Missing start marker and hash';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace((' --start '+('a'*64)),'')}},
 @{name='Inserted inspect runtime option';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace(' --experimental',' --inspect --experimental')}},
 @{name='Missing controlled runtime flag';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace('--experimental-import-meta-resolve ','')}},
 @{name='Case changed start marker';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace('--start','--Start')}},
 @{name='Case changed hash';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace(('a'*64),('A'*64))}},
 @{name='Embedded trailing newline';edit={param($f)$f.Process.CommandLine+="`n"}},
 @{name='Command executable differs from CIM executable';edit={param($f)$f.Process.CommandLine=$f.Process.CommandLine.Replace('C:\Program Files\nodejs\node.exe','C:\OTHER\node.exe')}},
 @{name='Missing expected launch hash';edit={param($f)$f.ReadinessPlanSha256=$null}}
)) {Test-CommandCase $taskCase.name $false $taskCase.edit}
$taskFailed=@($taskCases|Where-Object {$_.status -eq 'FAIL'}).Count
[ordered]@{status=if($taskFailed){'CONTROLLED_HOST_COMMANDLINE_REGRESSION_FAILED'}else{'CONTROLLED_HOST_COMMANDLINE_REGRESSION_PASS'};tests=$taskCases.Count;pass=($taskCases.Count-$taskFailed);fail=$taskFailed;policySupportsExpectedPlanHash=$taskSupportsPlanHash;cases=$taskCases;syntheticOnly=$true;osProcessOrPortQueries=0;httpRequests=0;hostStarts=0;nativeActions=0;nativeVerified=$false}|ConvertTo-Json -Depth 6 -Compress
