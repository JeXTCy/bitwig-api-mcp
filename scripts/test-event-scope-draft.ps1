[CmdletBinding()]
param([string]$JdkHome='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',[string]$BitwigHome='C:\Program Files\Bitwig Studio')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskClasses=Join-Path (Get-Location) ('build\event-scope-'+[guid]::NewGuid().ToString('N'))
 New-Item -ItemType Directory -Path $taskClasses | Out-Null
 $taskClasspath=@((Join-Path $BitwigHome 'bin\bitwig.jar'),(Join-Path $BitwigHome 'bin\libs.jar'),(Join-Path $BitwigHome 'bin')) -join ';'
 $taskSources=@(Get-ChildItem -LiteralPath 'extension\src\main' -Recurse -File -Filter '*.java' | ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem -LiteralPath 'extension\src\test' -Recurse -File -Filter '*.java' | ForEach-Object FullName)
 $taskSources+=@('drafts\realtime-events\ScopedEvents.java','drafts\realtime-events\ScopedEventsTest.java')
 & (Join-Path $JdkHome 'bin\javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskClasses $taskSources
 if($LASTEXITCODE){throw 'Isolierte Java-Ereignisprüfung konnte nicht kompiliert werden.'}
 & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) de.jextcy.bitwigmcp.ScopedEventsTest
 if($LASTEXITCODE){throw 'Java-Ereignisprüfung fehlgeschlagen.'}
 [pscustomobject]@{timestamp=(Get-Date).ToUniversalTime().ToString('o');status='DRAFT_EVENT_SCOPE_JAVA_PASS';classes=$taskClasses;publishedArchiveChanged=$false;liveBitwigVerified=$false} | ConvertTo-Json | Set-Content -LiteralPath 'docs\DRAFT_EVENT_SCOPE_JAVA_VERIFICATION.json' -Encoding utf8
} finally {Pop-Location}
