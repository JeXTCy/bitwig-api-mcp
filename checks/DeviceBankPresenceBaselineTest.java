package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.nio.file.*;import java.util.*;
public final class DeviceBankPresenceBaselineTest {
 public static void main(String[] args)throws Exception{try(var f=new DeviceBankWindowTest.Fixture(false,x->{x.count=1;x.cells.get("devices.itemCount").value=1;})){
  f.cells.get("devices.1.deviceType").value="ABSENT_FIXTURE_ENUM";var q=DeviceBankWindowTest.request("devices");q.addProperty("rowFreshness","stableGetters");var r=f.dispatch(q);
  if(!r.get("state").getAsString().equals("DEVICE_BANK_CALLBACK_MISMATCH")||!r.get("lastObservationPath").getAsString().equals("devices.1.deviceType"))throw new AssertionError("Expected absent enum mismatch: "+r.get("state"));
  Files.writeString(Path.of(args[0]),new GsonBuilder().setPrettyPrinting().create().toJson(Map.of("source","actual_production_dispatcher_public_api_proxy_fixture","nativeExactEnumDifferenceClaimed",false,"callbackValue",f.g.deviceBankWindow.rows.get(1).fields().get("deviceType").value,"fixtureGetterValue",f.cells.get("devices.1.deviceType").value,"actualAbsentExists",f.cells.get("devices.1.exists").value,"result",r))+"\n");System.out.println("DeviceBankPresenceBaselineTest PASS absentRowTypeMismatchReproduced=true nativeExactEnumDifferenceClaimed=false");
 }}
}