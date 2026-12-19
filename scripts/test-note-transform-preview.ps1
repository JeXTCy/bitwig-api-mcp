[CmdletBinding()]
param([string]$JdkHome='C:\Users\JeXTCy-Razer\.jdks\dragonwell-ex-21.0.10',[string]$BitwigHome='C:\Program Files\Bitwig Studio')
$ErrorActionPreference='Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
 $taskPreview=Get-Content -LiteralPath 'docs\NOTE_TRANSFORM_PREVIEW_PREPARATION.json' -Raw|ConvertFrom-Json
 $taskDir=Join-Path (Get-Location) $taskPreview.directory
 $taskOriginal=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Extension.java'
 $taskOriginalGraph=Join-Path (Get-Location) 'extension\src\main\java\de\jextcy\bitwigmcp\Graph.java'
 if((Get-FileHash -LiteralPath $taskOriginal).Hash.ToLower() -ne $taskPreview.originalExtensionSha256 -or (Get-FileHash -LiteralPath $taskOriginalGraph).Hash.ToLower() -ne $taskPreview.originalGraphSha256){throw 'Source stimmt nicht mit Preview-Basis überein.'}
 $taskClasses=Join-Path $taskDir 'classes';New-Item -ItemType Directory -Path $taskClasses|Out-Null
 $taskClasspath=@((Join-Path $BitwigHome 'bin\bitwig.jar'),(Join-Path $BitwigHome 'bin\libs.jar'),(Join-Path $BitwigHome 'bin')) -join ';'
 $taskSources=@(Get-ChildItem 'extension\src\main' -Recurse -File -Filter '*.java'|Where-Object {$_.FullName -ne $taskOriginal -and $_.FullName -ne $taskOriginalGraph}|ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem 'extension\src\test' -Recurse -File -Filter '*.java'|ForEach-Object FullName)
 $taskSources+=@(Get-ChildItem -LiteralPath $taskDir -File -Filter '*.java'|ForEach-Object FullName)
 & (Join-Path $JdkHome 'bin\javac.exe') -proc:none --release 21 -encoding UTF-8 -classpath $taskClasspath -d $taskClasses $taskSources
 if($LASTEXITCODE){throw 'Noten-Transform-Kopie kompiliert nicht.'}
 foreach($taskClass in @('GraphTest','NotesTest','ScopedEventsTest')){& (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) ('de.jextcy.bitwigmcp.'+$taskClass);if($LASTEXITCODE){throw "Java-Test $taskClass fehlgeschlagen."}}
 $taskFixtures=[ordered]@{}
 foreach($taskClass in @('NoteGridScopesTest','NativeEventsTest','NoteTransformsTest')){
  $taskFile=Join-Path $taskDir ($taskClass+'-fixtures.json')
  & (Join-Path $JdkHome 'bin\java.exe') -classpath ($taskClasses+';'+$taskClasspath) ('de.jextcy.bitwigmcp.'+$taskClass) $taskFile
  if($LASTEXITCODE){throw "Java-Test $taskClass fehlgeschlagen."}
  $taskFixtures[$taskClass]=[ordered]@{path=$taskFile;sha256=(Get-FileHash -LiteralPath $taskFile).Hash.ToLower()}
 }
 $taskFiles=@(Get-ChildItem -LiteralPath $taskDir -File -Filter '*.java'|ForEach-Object {[ordered]@{path=$_.FullName;sha256=(Get-FileHash -LiteralPath $_.FullName).Hash.ToLower()}})
 [ordered]@{timestamp=[DateTime]::UtcNow.ToString('o');status='NOTE_TRANSFORM_PUBLIC_JAVA_PREVIEW_PASS';directory=$taskPreview.directory;classes=$taskClasses;fixtures=$taskFixtures;files=$taskFiles;sourceIntegrated=$false;liveBitwigVerified=$false;scope='Combined copied Java with public note move/velocityScale/transpose/quantize; Graph/Notes/grid/events/transform interface mocks against installed API25/JDK21. No published Source/archive/install or DAW mutation.'}|ConvertTo-Json -Depth 7|Set-Content 'docs\NOTE_TRANSFORM_JAVA_PREVIEW_VERIFICATION.json' -Encoding utf8
}finally{Pop-Location}
