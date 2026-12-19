package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.Parameter;
import com.google.gson.*;
import java.lang.reflect.*;
import java.nio.file.*;
import java.util.*;
/** Existing packaged Extension entry point; API mocks, never a Bitwig runtime proof. */
public final class ParameterUnobservableTest {
 static int checks;
 static final List<Object> fixtures=new ArrayList<>();
 static void check(boolean ok,String message){checks++;if(!ok)throw new AssertionError(message);}
 static final class Fixture {
  final ParameterAutomationTest.Fixture base=new ParameterAutomationTest.Fixture(false);
  final Extension e=base.e;
  int calls;Object argument;boolean throwAfter;
  Fixture(){
   Parameter parameter=(Parameter)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Parameter.class},(p,m,a)->{
    if(Set.of("touch","setIndication","setLabel").contains(m.getName())){calls++;argument=a[0];if(throwAfter)throw new IllegalStateException("after public method entry");return null;}
    try{return m.invoke(base.parameter,a);}catch(InvocationTargetException ex){throw ex.getCause();}
   });
   e.graph.nodes.remove(base.path);e.graph.depths.remove(base.path);e.graph.register(base.path,parameter,1);
  }
  JsonObject request(String method){
   JsonObject r=base.core.request("invoke");r.addProperty("path",base.path);r.addProperty("method",method);r.addProperty("confirm",true);
   JsonArray args=new JsonArray();if(method.equals("setLabel"))args.add("Mapped label");else args.add(true);r.add("args",args);
   r.addProperty("context",e.graph.context(base.path));r.addProperty("verifyPath",base.path);r.addProperty("expected",0.5);return r;
  }
  JsonObject execute(JsonObject r){e.execute(r);return base.core.immediate();}
 }
 static void run(){
  for(String method:List.of("touch","setIndication","setLabel")){
   for(String scenario:List.of("unrelated_equal_value","no_readback","dry_run","no_confirm","invalid_argument","stale_context","throw_after_entry")){
    Fixture f=new Fixture();JsonObject r=f.request(method);
    switch(scenario){
     case "no_readback"->{r.remove("verifyPath");r.remove("expected");}
     case "dry_run"->r.addProperty("dryRun",true);
     case "no_confirm"->r.addProperty("confirm",false);
     case "invalid_argument"->{JsonArray args=new JsonArray();if(method.equals("setLabel"))args.add(123);else args.add("true");r.add("args",args);}
     case "stale_context"->r.addProperty("context","old-context");
     case "throw_after_entry"->f.throwAfter=true;
    }
    JsonObject out=f.execute(r);
    boolean returned=Set.of("unrelated_equal_value","no_readback").contains(scenario),dry=scenario.equals("dry_run"),unknown=scenario.equals("throw_after_entry");
    check(!out.get("verified").getAsBoolean()&&out.get("success").getAsBoolean()==dry&&f.e.pending==null&&f.calls==(returned||unknown?1:0),method+" false verification or wrong dispatch: "+out);
    check(unknown?out.get("executed").isJsonNull():out.get("executed").getAsBoolean()==returned,method+" execution evidence: "+out);
    if(returned)check(out.get("state").getAsString().equals("COMMAND_EXECUTED")&&Objects.equals(f.argument,method.equals("setLabel")?"Mapped label":true),"Returned method was hidden/replaced");
    if(unknown)check(out.getAsJsonObject("error").get("code").getAsString().equals("EXECUTION_UNKNOWN"),"Unknown method receipt was erased");
    fixtures.add(Map.of("scenario",scenario,"request",r,"result",out));
   }
  }
  check(fixtures.size()==21,"Fixture count");
 }
 public static void main(String[] args)throws Exception{run();Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(fixtures));System.out.println("ParameterUnobservableTest PASS checks="+checks+" fixtures="+fixtures.size()+"; packaged Extension with public interface mocks; no live Bitwig");}
}
