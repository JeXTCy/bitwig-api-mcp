// Prepares one separate full offline build; no install/start or dependency changes.
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),work=resolve(root,'builds/project-save-integration-workspace-20261019');
for(const name of ['ProjectSaveDispatcherTest.java','ProjectSaveObservationTest.java']){
 const file=resolve(work,'extension/src/test/java/de/jextcy/bitwigmcp',name);let text=await readFile(file,'utf8');
 const anchor='BUILD="cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824"';assert.equal(text.split(anchor).length,2);
 text=text.replace(anchor,'BUILD=System.getProperty("bitwig.testBuild","cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824")');await writeFile(file,text);
}
await mkdir(resolve(work,'build'),{recursive:true});await copyFile(resolve(root,'release-candidates/note-preflight-evidence-20261010/build/gson-2.13.2.jar'),resolve(work,'build/gson-2.13.2.jar'));
let source=await readFile(resolve(work,'build.ps1'),'utf8');
function replace(a,b){assert.equal(source.split(a).length,2,a);source=source.replace(a,b);}
replace("  & node scripts/inventory.mjs; if($LASTEXITCODE){throw 'API-Inventur fehlgeschlagen'}","  # Reuse exact copied installed-API inventory; source and dependency bytes verified separately.");
replace("  & npm.cmd ci --ignore-scripts --no-audit --no-fund; if($LASTEXITCODE){throw 'npm ci fehlgeschlagen'}","  # Existing exact project dependencies are shared through a local junction. Never run npm ci here.");
replace("  $gson=Join-Path $taskBuild 'gson-2.13.2.jar'",`  $saveRun=Join-Path $PSScriptRoot ('docs/save-release-fixtures-'+[guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $saveRun | Out-Null
  $saveInfo=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'build-info.json') -Raw | ConvertFrom-Json
  & (Join-Path $JdkHome 'bin\\java.exe') ('-Dbitwig.testBuild='+$saveInfo.buildId) -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.ProjectSaveObservationTest (Join-Path $saveRun 'component.json')
  if($LASTEXITCODE){throw 'ProjectSaveObservationTest failed'}
  & (Join-Path $JdkHome 'bin\\java.exe') ('-Dbitwig.testBuild='+$saveInfo.buildId) -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.ProjectSaveDispatcherTest (Join-Path $saveRun 'dispatcher.json')
  if($LASTEXITCODE){throw 'ProjectSaveDispatcherTest failed'}
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'docs/project-save-test-runtime.json'),([ordered]@{java=(Join-Path $JdkHome 'bin\\java.exe');classpath=($testClasses+';'+$classes+';'+$cp);mainClass='de.jextcy.bitwigmcp.ProjectSaveStdioFixture';buildId=$saveInfo.buildId;fixtureDirectory=$saveRun} | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
  foreach($runtimeFile in (Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'docs') -File -Filter '*-runtime.json')) {
    $runtimeData=Get-Content -LiteralPath $runtimeFile.FullName -Raw | ConvertFrom-Json
    if($runtimeData.classpath -is [string]) {
      $runtimeData.classpath=$testClasses+';'+$classes+';'+$cp
      if($runtimeData.java -is [string]) {$runtimeData.java=Join-Path $JdkHome 'bin\\java.exe'}
      [IO.File]::WriteAllText($runtimeFile.FullName,($runtimeData | ConvertTo-Json -Depth 30),[Text.UTF8Encoding]::new($false))
    }
  }
  $gson=Join-Path $taskBuild 'gson-2.13.2.jar'`);
replace("  if(!(Test-Path -LiteralPath $gson)){Invoke-WebRequest 'https://repo.maven.apache.org/maven2/com/google/code/gson/gson/2.13.2/gson-2.13.2.jar' -OutFile $gson}","  if(!(Test-Path -LiteralPath $gson)){throw 'Verified existing Gson dependency missing; no download in this offline build'}");
replace("  if(!(Test-Path -LiteralPath 'docs\\GSON_LICENSE.txt')){Invoke-WebRequest 'https://raw.githubusercontent.com/google/gson/main/LICENSE' -OutFile 'docs\\GSON_LICENSE.txt'}","  if(!(Test-Path -LiteralPath 'docs\\GSON_LICENSE.txt')){throw 'Copied Gson license missing'}");
await writeFile(resolve(work,'build-offline-save.ps1'),source,{flag:'wx'});
console.log('Separate full build script prepared; no npm install/download, native process or provider action.');
