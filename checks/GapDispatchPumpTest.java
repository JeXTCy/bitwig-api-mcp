package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Proxy;import java.net.Socket;import java.util.*;

/** Actual Extension.pump with public API/host proxies. Never binds a native port. */
public final class GapDispatchPumpTest {
 static int checks;static void need(boolean ok,String why){checks++;if(!ok)throw new AssertionError(why);}
 static final class Fixture implements AutoCloseable {
  final List<Runnable> tasks=new ArrayList<>();
  final ControllerHost host=(ControllerHost)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{ControllerHost.class},(p,m,a)->{if(m.getName().equals("scheduleTask"))tasks.add((Runnable)a[0]);return null;});
  final Extension e=new Extension(new Definition(),host);final Graph g=e.graph;
  final TransportAutomationTest.Cell root=new TransportAutomationTest.Cell(StringValue.class,"root-a"),value=new TransportAutomationTest.Cell(SettableBooleanValue.class,false);
  Fixture(){e.network.client=new Socket();e.eventConnection=e.network.client;e.buildId="a".repeat(64);e.running=true;
   g.register(ProjectIdentity.ROOT+".channelId",root.proxy,0);g.register(ProjectIdentity.ROOT+".exists",GraphTest.observedValue(BooleanValue.class,true),0);
   StringValue projectName=(StringValue)GraphTest.observedValue(StringValue.class,"Gap Pump Fixture");
   g.register("application.projectName",projectName,0);g.register("fixture.enabled",value.proxy,0);
   e.application=(Application)Proxy.newProxyInstance(getClass().getClassLoader(),new Class[]{Application.class},(p,m,a)->m.getName().equals("projectName")?projectName:null);
   g.changed.clear();g.eventObservationGap=false;
  }
  void overflow(){for(int i=0;i<2049;i++)g.bump("fixture.pending."+i);need(g.eventObservationGap,"burst did not signal gap");}
  JsonObject setter(){JsonObject r=new JsonObject();r.addProperty("id","gap-pump-setter");r.addProperty("op","set");r.addProperty("path","fixture.enabled");r.addProperty("confirm",true);r.addProperty("value",true);r.addProperty("context",g.context("fixture.enabled"));r.addProperty("deadline",System.currentTimeMillis()+10000);return r;}
  void tick(){long now=System.currentTimeMillis();e.lastState=now;e.lastEvents=now;e.lastSelectionEvents=now;e.pump();}
  List<JsonObject> responses(){List<JsonObject> result=new ArrayList<>();for(String s;e.network.output.peek()!=null;){s=e.network.output.poll();JsonObject j=JsonParser.parseString(s).getAsJsonObject();if(j.has("id"))result.add(j);}return result;}
  public void close(){e.exit();}
 }
 public static void main(String[] args)throws Exception{
  boolean old=args.length==1&&args[0].equals("--original-baseline");
  try(Fixture f=new Fixture()){
   f.e.network.commands.add(f.setter());f.overflow();f.tick();
   if(old){need(f.value.sets==1&&f.e.network.commands.isEmpty(),"original did not dispatch during gap: sets="+f.value.sets+" queued="+f.e.network.commands.size()+" responses="+f.responses());System.out.println("GapDispatchPumpTest ORIGINAL_REPRODUCED: queued setter entered during known preexisting gap");return;}
   need(f.value.sets==0&&f.e.network.commands.size()==1,"known gap dequeued or dispatched new request");
   need(!f.g.eventObservationGap,"existing gap maintenance did not run");
   need(f.responses().isEmpty(),"deferred undispatched request got fabricated response");
   f.tick();need(f.value.sets==1&&f.e.network.commands.isEmpty(),"same queued request not dispatched once after maintenance");
   for(int i=0;i<3;i++)f.tick();need(f.value.sets==1,"setter retried");
   List<JsonObject> r=f.responses();need(r.size()==1,"request response missing or duplicated");
   need(r.getFirst().getAsJsonObject("result").get("verified").getAsBoolean(),"later target getter verification missing");
  }
  try(Fixture f=new Fixture()){
   JsonObject r=f.setter();r.addProperty("deadline",0);f.e.network.commands.add(r);f.overflow();f.tick();f.tick();
   need(f.value.sets==0,"expired deferred setter entered API");var out=f.responses();need(out.size()==1,"expired request response count");
   need(out.getFirst().getAsJsonObject("result").getAsJsonObject("error").get("code").getAsString().equals("TIMEOUT"),"deadline was renewed");
  }
  try(Fixture f=new Fixture()){
   f.e.network.commands.add(f.setter());f.overflow();f.tick();f.root.change("root-b");f.tick();
   need(f.value.sets==0,"deferred request reanchored across project change");var out=f.responses();need(out.size()==1,"stale response count");
   need(out.getFirst().getAsJsonObject("result").getAsJsonObject("error").get("code").getAsString().equals("STALE_TARGET"),"stale context accepted");
  }
  try(Fixture f=new Fixture()){
   int[] checksRun={0};JsonObject r=f.setter();CommandEvidence.Frame frame=CommandEvidence.start(r);frame.enter("fixture.enabled","Fixture.returnedSetter");frame.returned();
   f.e.pending=new Extension.Pending("pending-known-write",System.currentTimeMillis()+10000,()->{checksRun[0]++;need(f.g.eventObservationGap,"pending check ran after gap clearing");throw new IllegalArgumentException("OBSERVATION_GAP");},()->Map.of("success",false),frame,f.e.network.client);
   f.e.network.commands.add(f.setter());f.overflow();f.tick();need(checksRun[0]==1,"pending verification skipped or repeated");
   need(f.value.sets==0&&f.e.network.commands.size()==1,"pending failure allowed another dispatch in gap tick");var out=f.responses();need(out.size()==1,"pending failure response missing");
   var result=out.getFirst().getAsJsonObject("result");need(!result.get("verified").getAsBoolean()&&result.get("executed").getAsBoolean(),"known pending API execution promoted or erased");
  }
  try(Fixture f=new Fixture()){
   f.e.network.commands.add(f.setter());f.overflow();f.e.exit();f.tick();need(f.value.sets==0&&f.e.network.commands.size()==1,"closed lifecycle consumed queued request");
  }
  System.out.println("GapDispatchPumpTest PASS checks="+checks+" actualPump=true nativeBitwigVerified=false");
 }
}
