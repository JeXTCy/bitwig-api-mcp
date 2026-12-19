$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/docs/track-browser-index-runtime.json') -Raw|ConvertFrom-Json
$taskDir=Join-Path $taskRoot ('builds/track-bank-callback-order-review-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskDir|Out-Null
$taskCode=@'
package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
public final class TrackBankCallbackOrderReview {
 public static void main(String[] args)throws Exception{
  List<Object> rows=new ArrayList<>();
  for(String event:List.of("name","root","count"))for(boolean lateScope:List.of(false,true))try(var f=new TrackBankWindowTest.Fixture()){
   Runnable scope=()->{if(event.equals("name"))f.base.set("application.projectName","Renamed Fixture");else if(event.equals("root"))f.base.set(ProjectIdentity.ROOT+".channelId","new-root");else f.cells.get("tracks.itemCount").change(31);};
   if(lateScope){f.echoRows("tracks");scope.run();}else{scope.run();f.echoRows("tracks");}
   var meta=f.run("metadata-"+event+"-"+lateScope,f.state("tracks",false));if(!meta.get("verified").getAsBoolean())throw new AssertionError("Metadata unverified");
   var result=f.run("rows-"+event+"-"+lateScope,f.state("tracks",true));if(lateScope){if(result.get("verified").getAsBoolean()||!result.getAsJsonObject("error").get("code").getAsString().equals("TRACK_BANK_ROW_NOT_FRESH"))throw new AssertionError("Late-scope callback gap not exact");}else if(!result.get("verified").getAsBoolean())throw new AssertionError("Fresh callback order rejected");
   if(f.writes()!=0)throw new AssertionError("Review mutated");rows.add(Map.of("scopeEvent",event,"rowCallbacksBeforeScope",lateScope,"metadata",meta,"rowResult",result,"setterCalls",0));
  }
  var report=Map.of("status","TRACK_BANK_CALLBACK_ORDER_GAP_REPRODUCED","rows",rows,"publicApiProxiesOnly",true,"nativeBitwigVerified",false,"productChanged",false,"nativeNetworkUsed",false,"nextFixRequirement","Do not fabricate callback epochs or remove root/receiver guards. Design two later root-bound row getter frames with explicit getter-only freshness evidence where retarget callbacks do not re-emit unchanged fields; maintain ABA/window/identity mismatch/unknown barriers and independently retest native.");
  Files.writeString(Path.of(args[0]),new GsonBuilder().setPrettyPrinting().serializeNulls().create().toJson(report)+"\n");System.out.println("TRACK_BANK_CALLBACK_ORDER_GAP_REPRODUCED rows=6 setters=0 native=false");
 }
}
'@
$taskSource=Join-Path $taskDir 'TrackBankCallbackOrderReview.java'
[IO.File]::WriteAllText($taskSource,$taskCode,[Text.UTF8Encoding]::new($false))
$taskJavac=Join-Path (Split-Path $taskRuntime.java -Parent) 'javac.exe'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskDir $taskSource
if($LASTEXITCODE){throw 'Callbackreihenfolge-Review kompiliert nicht'}
& $taskRuntime.java -classpath ($taskDir+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.TrackBankCallbackOrderReview (Join-Path $taskRoot 'docs/TRACK_BANK_CALLBACK_ORDER_REVIEW_20261014.json')
if($LASTEXITCODE){throw 'Callbackreihenfolge-Review nicht reproduziert'}
