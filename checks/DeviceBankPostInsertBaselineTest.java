package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
public final class DeviceBankPostInsertBaselineTest {
 public static void main(String[] args)throws Exception{try(var f=new DeviceBankWindowTest.Fixture(false,x->{x.count=0;x.cells.get("devices.itemCount").value=0;})){
  var initial=f.dispatch(DeviceBankWindowTest.request("devices"));if(!initial.get("verified").getAsBoolean())throw new AssertionError(initial);
  f.count=1;f.cells.get("devices.0.exists").change(true);f.cells.get("devices.0.name").change("Polysynth");f.cells.get("devices.0.position").change(0);f.cells.get("devices.itemCount").change(1);
  var failed=f.dispatch(DeviceBankWindowTest.request("devices"));if(!failed.get("state").getAsString().equals("DEVICE_BANK_ROW_NOT_FRESH"))throw new AssertionError(failed);
  var rows=new ArrayList<Object>();for(var row:f.g.deviceBankWindow.rows)for(var o:row.fields().values())rows.add(Map.of("path",o.path,"epoch",o.epoch,"minimum",f.g.deviceBankWindow.minimum.get(o.path),"positiveCallback",o.epoch>0));
  Files.writeString(Path.of(args[0]),new GsonBuilder().setPrettyPrinting().create().toJson(Map.of("source","actual_production_dispatcher_public_api_proxy_fixture","nativeCauseConfirmed",false,"initial",initial,"failed",failed,"rowFences",rows,"order","actual row callbacks before changed itemCount; no fabricated callback echo"))+"\n");System.out.println("DeviceBankPostInsertBaselineTest PASS reproduced="+failed.get("state").getAsString()+" getterCalls="+failed.getAsJsonObject("getterReadEvidence").get("entered")+" nativeCauseConfirmed=false");
 }}
}