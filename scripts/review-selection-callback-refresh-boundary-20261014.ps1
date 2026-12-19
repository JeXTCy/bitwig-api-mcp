$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskDev=Join-Path $taskRoot 'release-candidates\note-preflight-evidence-20261010'
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskDev 'docs/master-window-runtime.json') -Raw|ConvertFrom-Json
$taskDir=Join-Path $taskRoot ('checks/callback-refresh-boundary-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskDir|Out-Null
$taskSource=Join-Path $taskDir 'CallbackRefreshBoundaryReview.java'
$taskJava=@'
package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
public final class CallbackRefreshBoundaryReview {
 public static void main(String[] args)throws Exception{List<Object> rows=new ArrayList<>();for(String fault:List.of("editor","mixer"))try(var f=new SelectionWindowTest.Fixture(16,16,5)){f.f.aba("tracks.itemCount");f.f.echoRows("tracks");var q=f.request();q.addProperty("primaryFreshness","stableGetters");q.addProperty("callbackRefresh","ifMissing");f.registrationHooks.put("tracks.0:"+fault,()->{throw new IllegalStateException("PRIVATE_BOUNDARY");});var out=f.run("boundary-"+fault,q);rows.add(Map.of("fault",fault,"guardEntered",out.getAsJsonObject("guardCallEvidence").get("entered").getAsInt(),"guardReturned",out.getAsJsonObject("guardCallEvidence").get("returned").getAsInt(),"editorObservers",f.editor.get("tracks.0").size(),"mixerObservers",f.mixer.get("tracks.0").size(),"result",out));}Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(Map.of("source","production_public_api_fixtures_native_bank_dimensions_only","rows",rows,"nativeBitwigVerified",false,"additionalNativeRpc",0))+"\n");for(Object row:rows)System.out.println(new Gson().toJson(row).substring(0,Math.min(180,new Gson().toJson(row).length())));}
}
'@
[IO.File]::WriteAllText($taskSource,$taskJava,[Text.UTF8Encoding]::new($false))
$taskJavac=Join-Path (Split-Path $taskRuntime.java -Parent) 'javac.exe'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskDir $taskSource
if($LASTEXITCODE){throw 'Boundaryreview kompiliert nicht'}
& $taskRuntime.java -classpath ($taskDir+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.CallbackRefreshBoundaryReview (Join-Path $taskRoot 'docs/SELECTION_CALLBACK_REFRESH_BOUNDARY_REVIEW_20261014.json')
if($LASTEXITCODE){throw 'Boundaryreview fehlgeschlagen'}
