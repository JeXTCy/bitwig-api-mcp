[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'recovered-cumulative-promotion-guards.ps1')
$guardChecks=0
function Check($Condition,[string]$Message){$script:guardChecks++;if(!$Condition){throw $Message}}
function Reject([scriptblock]$Run,[string]$Code){$script:guardChecks++;try{& $Run|Out-Null;throw 'EXPECTED_REJECTION_MISSING'}catch{if($_.Exception.Message -ne $Code){throw}}}
$rows=@(
 @{Name='Bitwig Studio.exe';ExecutablePath='C:\Program Files\Bitwig Studio\Bitwig Studio.exe';ProcessId=11},
 @{Name='BitwigStudioApp.exe';ExecutablePath='C:\Program Files\Bitwig Studio\bin\BitwigStudioApp.exe';ProcessId=12},
 @{Name='BitwigStudio.exe';ExecutablePath=$null;ProcessId=13},
 @{Name='bitwig studio.exe';ExecutablePath=$null;ProcessId=14},
 @{Name='BitwigAudioEngine-X64-AVX2.exe';ExecutablePath='C:\Program Files\Bitwig Studio\bin\engine.exe';ProcessId=15},
 @{Name='BitwigPluginHost.exe';ExecutablePath=$null;ProcessId=16},
 @{Name='unclassified-helper.exe';ExecutablePath='C:\Program Files\Bitwig Studio\bin\helper.exe';ProcessId=17}
)
foreach($row in $rows){$r=Get-BitwigProcessPresence -Processes @($row);Check (!$r.closedVerified) ('Prozess nicht erkannt: '+$row.Name);Check ($r.processes.Count -eq 1) 'Nicht eindeutiger Match';Check ($r.processesStopped -eq 0) 'Kein Prozessstop in Presence'}
$wrapperOnly=@($rows[0]);$legacy=@($wrapperOnly|Where-Object {$_.Name -in @('BitwigStudioApp.exe','BitwigStudio.exe')});Check ($legacy.Count -eq 0) 'Legacy-Lücke reproduziert';Check (!(Get-BitwigProcessPresence -Processes $wrapperOnly).closedVerified) 'Echter Wrappername schließt Legacy-Lücke'
Check ((Get-BitwigProcessPresence -Processes @()).closedVerified) 'Explizite leere vollständige Fixture'
foreach($path in @('C:\Program Files\Bitwig Studio Other\helper.exe','C:\Users\test\Bitwig Studio\helper.exe','C:\Program Files\Bitwig Studio.exe')){Check ((Get-BitwigProcessPresence -Processes @(@{Name='unrelated.exe';ExecutablePath=$path;ProcessId=20})).closedVerified) 'Pfadgrenze/same-name-fremdeOrdner'}
Check ((Get-BitwigProcessPresence -Processes @(@{Name='node.exe';ExecutablePath=$null;ProcessId=73440})).closedVerified) 'Eigener Node ist kein Bitwig-Prozess'
Reject {Get-BitwigProcessPresence -Processes @($null)} 'Bitwig-Prozessinventur enthält unbekannten Eintrag; keine Closed-Freigabe'
Reject {Get-BitwigProcessPresence -Processes @(@{Name='';ProcessId=30})} 'Bitwig-Prozessinventur enthält unbekannten Eintrag; keine Closed-Freigabe'
function Get-CimInstance {throw 'FIXTURE_CIM_QUERY_FAILED'}
Reject {Get-BitwigProcessPresence} 'FIXTURE_CIM_QUERY_FAILED'
function Get-CimInstance {return @()}
Reject {Get-BitwigProcessPresence} 'Bitwig-Prozessinventur unvollständig; Windows-Systemprozess fehlt'
Remove-Item -LiteralPath Function:\Get-CimInstance
$time='2026-10-06T04:50:37.5979500Z';$exe='C:\Program Files\nodejs\node.exe';$build='a'*64
function Fixture {return @{start=@{pid=73440;httpBuildId=$build;releaseDirectory='fixture-release';processCreation=$time;nodeExecutable=$exe};current=@{buildId=$build;releaseDirectory='fixture-release'};process=@{ProcessId=73440;ExecutablePath=$exe;CreationDate=ConvertTo-PromotionUtc $time;CommandLine='"'+$exe+'" src/server.mjs'};listeners=@(@{OwningProcess=73440;LocalAddress='127.0.0.1';LocalPort=8875});version=@{buildId=$build};health=@{pendingCommands=0;bitwigConnected=$true;state=@{pendingCommands=0}}}}
$f=Fixture;Check ((Assert-CumulativeOwnHttp -Start $f.start -Current $f.current -Process $f.process -Listeners $f.listeners -Version $f.version -Health $f.health).ToString('o') -eq $time) 'Eigene Fixtureidentität'
$mutations=@(
 @{code='OWN_START_RECORD_MISMATCH';change={param($f)$f.start.pid=77}},
 @{code='OWN_START_RECORD_MISMATCH';change={param($f)$f.start.releaseDirectory='foreign'}},
 @{code='OWN_START_TIME_MISMATCH';change={param($f)$f.start.processCreation='2026-10-06T23:07:08Z'}},
 @{code='OWN_PROCESS_IDENTITY_MISMATCH';change={param($f)$f.process.ProcessId=77}},
 @{code='OWN_PROCESS_IDENTITY_MISMATCH';change={param($f)$f.process.ExecutablePath='foreign.exe'}},
 @{code='OWN_PROCESS_IDENTITY_MISMATCH';change={param($f)$f.process.CreationDate=(ConvertTo-PromotionUtc $time).AddMilliseconds(1)}},
 @{code='OWN_PROCESS_IDENTITY_MISMATCH';change={param($f)$f.process.CommandLine+=' extra-argument'}},
 @{code='OWN_LOOPBACK_LISTENER_MISMATCH';change={param($f)$f.listeners=@()}},
 @{code='OWN_LOOPBACK_LISTENER_MISMATCH';change={param($f)$f.listeners[0].OwningProcess=77}},
 @{code='OWN_LOOPBACK_LISTENER_MISMATCH';change={param($f)$f.listeners[0].LocalAddress='0.0.0.0'}},
 @{code='OWN_LOOPBACK_LISTENER_MISMATCH';change={param($f)$f.listeners[0].LocalPort=8876}},
 @{code='OWN_HTTP_BUILD_MISMATCH';change={param($f)$f.version.buildId='b'*64}},
 @{code='OWN_HTTP_NOT_QUIET';change={param($f)$f.health.pendingCommands=1}},
 @{code='OWN_HTTP_NOT_QUIET';change={param($f)$f.health.Remove('pendingCommands')}},
 @{code='NATIVE_NOT_QUIET';change={param($f)$f.health.state.pendingCommands=1}}
)
foreach($m in $mutations){$f=Fixture;& $m.change $f;Reject {Assert-CumulativeOwnHttp -Start $f.start -Current $f.current -Process $f.process -Listeners $f.listeners -Version $f.version -Health $f.health} $m.code}
$closed=Get-BitwigProcessPresence -Processes @();$health=@{pendingCommands=0;bitwigConnected=$false}
Assert-CumulativeClosedState -Presence $closed -NativeListeners @() -Health $health;Check $true 'Bestätigter Closedzustand'
Reject {Assert-CumulativeClosedState -Presence (Get-BitwigProcessPresence -Processes $wrapperOnly) -NativeListeners @() -Health $health} 'BITWIG_NOT_CONFIRMED_CLOSED'
Reject {Assert-CumulativeClosedState -Presence @{inventoryComplete=$false;closedVerified=$true} -NativeListeners @() -Health $health} 'BITWIG_NOT_CONFIRMED_CLOSED'
Reject {Assert-CumulativeClosedState -Presence $closed -NativeListeners @(@{LocalPort=8876}) -Health $health} 'NATIVE_LISTENER_STILL_PRESENT'
Reject {Assert-CumulativeClosedState -Presence $closed -NativeListeners @() -Health @{pendingCommands=0;bitwigConnected=$null}} 'NATIVE_NOT_CONFIRMED_DISCONNECTED'
Reject {Assert-CumulativeClosedState -Presence $closed -NativeListeners @() -Health @{pendingCommands=0;bitwigConnected=$true}} 'NATIVE_NOT_CONFIRMED_DISCONNECTED'
Reject {Assert-CumulativeClosedState -Presence $closed -NativeListeners @() -Health @{pendingCommands=1;bitwigConnected=$false}} 'OWN_HTTP_NOT_QUIET'
[ordered]@{status='CUMULATIVE_PROMOTION_PURE_GUARDS_PASS';checks=$guardChecks;fixtures=$true;actualCimQueries=0;processesStopped=0;filesCopied=0;nativeBitwigVerified=$false}|ConvertTo-Json -Compress
