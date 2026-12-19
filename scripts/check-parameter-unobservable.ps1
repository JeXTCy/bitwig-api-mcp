[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskProof=Get-Content -Raw 'docs\RESET_CANDIDATE_BUILD_VERIFICATION.json'|ConvertFrom-Json
 if((Get-FileHash -LiteralPath $taskProof.archive).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Geprüftes Archiv verändert'}
 $taskOut=Join-Path (Get-Location) ('checks\build-'+[guid]::NewGuid().ToString('N'))
 New-Item -ItemType Directory -Path $taskOut|Out-Null
 $taskJdk='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10\bin'
 $taskClasspath=@($taskProof.archive,'C:\Program Files\Bitwig Studio\bin\bitwig.jar','C:\Program Files\Bitwig Studio\bin\libs.jar') -join ';'
 $taskSources=@(Get-ChildItem -LiteralPath (Join-Path $taskProof.directory 'extension\src\test') -Recurse -File -Filter '*.java'|ForEach-Object FullName)
 & (Join-Path $taskJdk 'javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskOut $taskSources 'checks\ParameterUnobservableTest.java'
 if($LASTEXITCODE){throw 'Zusätzliche API-Prüfung kompiliert nicht'}
 & (Join-Path $taskJdk 'java.exe') -classpath ($taskOut+';'+$taskClasspath) de.jextcy.bitwigmcp.ParameterUnobservableTest 'docs\PARAMETER_UNOBSERVABLE_FIXTURES.json'
 if($LASTEXITCODE){throw 'Zusätzliche API-Prüfung fehlgeschlagen'}
 if((Get-FileHash -LiteralPath $taskProof.archive).Hash.ToLowerInvariant() -ne $taskProof.archiveSha256){throw 'Archiv während Prüfung verändert'}
}finally{Pop-Location}
