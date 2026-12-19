$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json') -Raw|ConvertFrom-Json
$taskDir=Join-Path $taskRoot ('checks/device-bank-init-boundary-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskDir|Out-Null
$taskSource=Join-Path $taskDir 'DeviceBankInitBoundaryReview.java'
$taskJava=@'
package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
public final class DeviceBankInitBoundaryReview {
 public static void main(String[] args)throws Exception{
  List<Object> rows=new ArrayList<>();for(String fault:List.of("ready","transport-exists-false","transport-exists-unknown","missing-transport-flag","uninterested-device-type"))try(var f=new DeviceBankWindowTest.Fixture(false)){
   if(fault.equals("transport-exists-false"))f.h.f.base.set("transport.exists",false);
   if(fault.equals("transport-exists-unknown"))f.h.f.base.cells.get("transport.exists").throwGet=true;
   if(fault.equals("missing-transport-flag"))f.g.nodes.remove("transport.isPlaying");
   if(fault.equals("uninterested-device-type"))f.g.interestedValues.remove(f.g.nodes.get("devices.0.deviceType"));
   Map<String,Object> direct=new LinkedHashMap<>();try{var binding=new DeviceBankWindow.Binding(f.g);direct.put("bindingConstructed",true);direct.put("rows",binding.rows.size());}catch(Exception e){direct.put("bindingConstructed",false);direct.put("type",e.getClass().getSimpleName());direct.put("causeCode",e instanceof IllegalArgumentException?e.getMessage().split(":",2)[0]:"PUBLIC_GETTER_EXCEPTION");direct.put("stack",Arrays.stream(e.getStackTrace()).filter(s->s.getClassName().startsWith("de.jextcy.bitwigmcp.")).limit(5).map(s->Map.of("class",s.getClassName(),"method",s.getMethodName(),"line",s.getLineNumber())).toList());}
   f.g.deviceBankWindow=null;f.g.deviceBankWindowInitAttempted=false;DeviceBankWindow.install(f.g);
   JsonObject result=f.dispatch(DeviceBankWindowTest.request("deviceBankWindow"));
   if(fault.equals("ready")){if(!Boolean.TRUE.equals(direct.get("bindingConstructed"))||!result.get("verified").getAsBoolean())throw new AssertionError("Ready control failed");}
   else if(Boolean.TRUE.equals(direct.get("bindingConstructed"))||f.g.deviceBankWindow!=null||!result.get("state").getAsString().equals("DEVICE_BANK_BINDING_UNAVAILABLE")||result.getAsJsonObject("getterReadEvidence").get("entered").getAsInt()!=0||result.getAsJsonObject("getterReadEvidence").get("returned").getAsInt()!=0)throw new AssertionError("Init failure does not match unavailable/0/0 boundary");
   rows.add(Map.of("fault",fault,"directConstructor",direct,"installedBindingAvailable",f.g.deviceBankWindow!=null,"actualDispatcherReceipt",result,"setters",f.setters));
  }
  var out=Map.of("status","DEVICE_BANK_INIT_UNAVAILABLE_BOUNDARIES_REPRODUCED_OFFLINE","rows",rows,"source","actual_production_binding_and_dispatcher_public_api_proxies","nativeCauseProven",false,"additionalBitwigCalls",0,"nativeBitwigVerified",false,"productChanged",false,"finding","Several different init failures collapse to the same native unavailable/0/0 receipt. Missing init diagnostic evidence prevents exact native cause attribution; add bounded passive init boundary diagnostics before choosing a fix.");Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(out)+"\n");System.out.println("DEVICE_BANK_INIT_BOUNDARY_REVIEW_PASS scenarios="+rows.size()+" nativeCauseProven=false additionalBitwigCalls=0");
 }
}
'@
[IO.File]::WriteAllText($taskSource,$taskJava,[Text.UTF8Encoding]::new($false))
$taskJavac=Join-Path (Split-Path $taskRuntime.java -Parent) 'javac.exe'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskDir $taskSource
if($LASTEXITCODE){throw 'Init-Grenzprüfung kompiliert nicht'}
& $taskRuntime.java -classpath ($taskDir+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.DeviceBankInitBoundaryReview (Join-Path $taskRoot 'docs/DEVICE_BANK_INIT_BOUNDARY_REVIEW_20261014.json')
if($LASTEXITCODE){throw 'Init-Grenzprüfung fehlgeschlagen'}
