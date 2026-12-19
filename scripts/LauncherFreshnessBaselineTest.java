package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
/** Read-only reproduction against the unchanged c438 production classes. */
public final class LauncherFreshnessBaselineTest {
 public static void main(String[] args)throws Exception{List<Object> cases=new ArrayList<>();try(var f=new LauncherWindowTest.Fixture(3,3,3,true)){
  f.f.aba("application.projectName");JsonObject request=f.request("clips","tracks.2");request.addProperty("op","launcherWindow");
  for(String stage:List.of("owner-exists-fenced","owner-channelId-fenced","owner-both-fresh")){if(stage.equals("owner-channelId-fenced")){var cell=f.f.cells.get("tracks.2.exists");cell.change(cell.value);}if(stage.equals("owner-both-fresh")){var cell=f.f.cells.get("tracks.2.channelId");cell.change(cell.value);}
   var bank=f.f.g.launcherWindows.banks.get("tracks.2.clipLauncherSlotBank");Map<String,Object> before=new LinkedHashMap<>();for(var entry:bank.ownerValues.entrySet()){var o=entry.getValue();before.put(entry.getKey(),Map.of("epoch",o.epoch,"minimum",bank.minimum.get(o.path),"revision",f.f.g.revisions.get(o.path),"receiverMatches",f.f.g.nodes.get(o.path)==o.ref,"callbackValue",o.value));}
   JsonObject result=f.run(stage,request.deepCopy());boolean expected=stage.equals("owner-both-fresh");if(result.get("verified").getAsBoolean()!=expected)throw new AssertionError(stage+": wrong result");if(!expected){int wanted=stage.equals("owner-exists-fenced")?37:38;if(!result.get("state").getAsString().equals("LAUNCHER_CALLBACK_NOT_FRESH")||result.getAsJsonObject("guardCallEvidence").get("entered").getAsInt()!=wanted||result.getAsJsonObject("guardCallEvidence").get("returned").getAsInt()!=wanted)throw new AssertionError(stage+": wrong guard boundary");}cases.add(Map.of("case",stage,"beforeOwnerValues",before,"result",result));
  }
 }Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(Map.of("status","UNCHANGED_C438_LAUNCHER_OWNER_FRESHNESS_BOUNDARY_REPRODUCED","nativeBitwigVerified",false,"source","actual_production_dispatcher_public_api_proxy_fixture","cases",cases))+"\n");System.out.println("UNCHANGED_C438_LAUNCHER_BASELINE_PASS cases=3 firstExistsCalls=37 nextChannelIdCalls=38");}
}
