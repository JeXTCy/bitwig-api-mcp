package de.jextcy.bitwigmcp;
import com.google.gson.*;
import java.nio.file.*;
import java.util.*;
/** Independent probe of a root getter failing at the helper-read boundary. */
public final class CueLaunchRootGuardProbe {
 public static void main(String[] args)throws Exception{try(var f=new CueLaunchPipelineTest.Fixture()){
  var request=f.launch();int[] rootCalls={0};var root=f.cells.get(ProjectIdentity.ROOT+".channelId");root.onGet=()->{if(++rootCalls[0]==2)root.throwGet=true;};
  var response=f.runLaunch("root-second-read-throws",request);Map<String,Object> out=new LinkedHashMap<>();out.put("source","independent_actual_extension_dispatcher_public_api_proxy_probe");out.put("rootGetterCalls",rootCalls[0]);out.put("nativeLaunches",f.calls);out.put("request",request);out.put("result",response);out.put("nativeBitwigVerified",false);Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(out));System.out.println("ROOT_HELPER_PROBE rootCalls="+rootCalls[0]+" nativeLaunches="+f.calls+" guardUnknown="+response.get("guardExecutionUnknown")+" code="+response.getAsJsonObject("error").get("code"));
 }}
}
