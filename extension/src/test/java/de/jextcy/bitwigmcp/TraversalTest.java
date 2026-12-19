package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;
import java.util.function.Supplier;
final class TraversalTest {
 private static final class NavigationFixture {
  final Graph graph=new Graph();final Map<String,Object> objects=new LinkedHashMap<>();final List<String> calls=new ArrayList<>();
  String cursorName="Parent Container";int cursorPosition=7;boolean cursorEqualsProbe=true,cursorEqualsTarget=false;
  final String targetName="Layer One Synth",targetPath="probeChildLayers.0.devices.0",targetEqualityPath="cursorDevice.equals.probeChildLayers.0.devices.0";
  Channel targetChannel;
 }
 @SuppressWarnings("unchecked") private static <T> T navigationProxy(Class<T> type,InvocationHandler handler){
  return (T)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class<?>[]{type},(p,m,a)->{
   if(m.getDeclaringClass()==Object.class)return switch(m.getName()){
    case "toString"->"synthetic "+type.getSimpleName();case "hashCode"->System.identityHashCode(p);case "equals"->p==(a==null?null:a[0]);
    default->throw new AssertionError("Unexpected object method: "+m.getName());
   };
   return handler.invoke(p,m,a);
  });
 }
 private static <T> T navigationValue(NavigationFixture f,String path,Class<T> type,Supplier<?> current){
  T value=type.cast(navigationProxy(type,(p,m,a)->switch(m.getName()){
   case "markInterested","addValueObserver"->null;case "get"->current.get();
   default->throw new AssertionError("Unexpected "+type.getSimpleName()+" call at "+path+": "+m.getName());
  }));
  f.graph.register(path,value,0);f.graph.revisions.put(path,1L);f.objects.put(path,value);return value;
 }
 private static <T> T navigationValue(NavigationFixture f,String path,Class<T> type,Object current){return navigationValue(f,path,type,()->current);}
 private static <T> T navigationObject(NavigationFixture f,String path,Class<T> type,InvocationHandler handler){
  T object=navigationProxy(type,handler);f.graph.register(path,object,0);f.graph.revisions.put(path,1L);f.objects.put(path,object);return object;
 }
 private static <T> T navigationObject(NavigationFixture f,String path,Class<T> type,Map<String,String> valuePaths){
  return navigationObject(f,path,type,(p,m,a)->{
   String valuePath=valuePaths.get(m.getName());if(valuePath!=null)return f.graph.nodes.get(valuePath);
   throw new AssertionError("Unexpected "+type.getSimpleName()+" call at "+path+": "+m.getName());
  });
 }
 private static NavigationFixture positiveLayerNavigationFixture(){
  NavigationFixture f=new NavigationFixture();Graph g=f.graph;
  navigationValue(f,"application.projectName",StringValue.class,"Synthetic Navigation Project");
  navigationValue(f,ProjectIdentity.ROOT+".channelId",StringValue.class,"synthetic-root");
  navigationValue(f,ProjectIdentity.ROOT+".exists",BooleanValue.class,true);
  navigationValue(f,"transport.exists",BooleanValue.class,true);
  for(String path:DrumPadMix.FLAGS)navigationValue(f,path,BooleanValue.class,false);
  navigationValue(f,"cursorTrack.channelId",StringValue.class,"synthetic-root");
  navigationValue(f,"cursorTrack.name",SettableStringValue.class,"Pinned Track");
  navigationValue(f,"cursorTrack.exists",BooleanValue.class,true);
  navigationValue(f,"cursorTrack.isPinned",SettableBooleanValue.class,true);
  navigationValue(f,"cursorDevice.channel.channelId",StringValue.class,"synthetic-root");
  navigationValue(f,"cursorDevice.channel.exists",BooleanValue.class,true);
  navigationValue(f,"cursorDevice.exists",BooleanValue.class,true);
  navigationValue(f,"cursorDevice.name",SettableStringValue.class,()->f.cursorName);
  navigationValue(f,"cursorDevice.position",IntegerValue.class,()->f.cursorPosition);
  navigationValue(f,"cursorDevice.isPinned",SettableBooleanValue.class,true);
  navigationValue(f,"cursorDevice.isEnabled",SettableBooleanValue.class,true);
  navigationValue(f,"cursorDevice.isWindowOpen",SettableBooleanValue.class,false);
  navigationValue(f,"cursorDevice.isExpanded",SettableBooleanValue.class,true);
  navigationValue(f,"cursorDevice.hasNext",BooleanValue.class,true);
  navigationValue(f,"cursorDevice.hasPrevious",BooleanValue.class,false);
  navigationValue(f,"deviceProbe.channel.channelId",StringValue.class,"synthetic-root");
  navigationValue(f,"deviceProbe.channel.exists",BooleanValue.class,true);
  navigationValue(f,"deviceProbe.exists",BooleanValue.class,true);
  navigationValue(f,"deviceProbe.name",SettableStringValue.class,"Parent Container");
  navigationValue(f,"deviceProbe.position",IntegerValue.class,7);
  navigationValue(f,"deviceProbe.isPinned",SettableBooleanValue.class,true);
  navigationValue(f,CursorDeviceControls.EQUAL,BooleanValue.class,()->f.cursorEqualsProbe);
  navigationValue(f,"popupBrowser.exists",BooleanValue.class,false);

  navigationValue(f,"deviceProbe.isNested",BooleanValue.class,true);
  navigationValue(f,"deviceProbe.hasLayers",BooleanValue.class,true);
  navigationValue(f,"deviceProbe.hasDrumPads",BooleanValue.class,false);
  navigationValue(f,"deviceProbe.hasSlots",BooleanValue.class,false);
  navigationValue(f,"deviceProbe.slotNames",StringArrayValue.class,new String[0]);

  navigationValue(f,"probeChildLayers.exists",BooleanValue.class,true);
  navigationValue(f,"probeChildLayers.itemCount",IntegerValue.class,1);
  navigationValue(f,"probeChildLayers.scrollPosition",SettableIntegerValue.class,0);
  navigationValue(f,"probeChildLayers.0.exists",BooleanValue.class,true);
  navigationValue(f,"probeChildLayers.0.name",SettableStringValue.class,"Layer One");
  navigationValue(f,"probeChildLayers.0.channelId",StringValue.class,"synthetic-layer-one");
  navigationValue(f,"probeChildLayers.0.devices.exists",BooleanValue.class,true);
  navigationValue(f,"probeChildLayers.0.devices.itemCount",IntegerValue.class,1);
  navigationValue(f,"probeChildLayers.0.devices.scrollPosition",SettableIntegerValue.class,0);
  navigationValue(f,f.targetPath+".exists",BooleanValue.class,true);
  navigationValue(f,f.targetPath+".name",SettableStringValue.class,f.targetName);
  navigationValue(f,f.targetPath+".position",IntegerValue.class,0);
  navigationValue(f,f.targetEqualityPath,BooleanValue.class,()->f.cursorEqualsTarget);

  Channel rootChannel=navigationObject(f,"cursorDevice.channel",Channel.class,Map.of("channelId","cursorDevice.channel.channelId","exists","cursorDevice.channel.exists","name","deviceProbe.name"));
  navigationObject(f,"deviceProbe.channel",Channel.class,Map.of("channelId","deviceProbe.channel.channelId","exists","deviceProbe.channel.exists","name","deviceProbe.name"));
  navigationObject(f,"cursorTrack",CursorTrack.class,Map.of("channelId","cursorTrack.channelId","exists","cursorTrack.exists","isPinned","cursorTrack.isPinned","name","cursorTrack.name"));
  navigationObject(f,"popupBrowser",PopupBrowser.class,Map.of("exists","popupBrowser.exists"));
  Channel layerChannel=navigationObject(f,"probeChildLayers.0",Channel.class,Map.of("channelId","probeChildLayers.0.channelId","exists","probeChildLayers.0.exists","name","probeChildLayers.0.name"));
  f.targetChannel=layerChannel;
  navigationObject(f,"probeChildLayers",DeviceLayerBank.class,(p,m,a)->switch(m.getName()){
   case "exists"->g.nodes.get("probeChildLayers.exists");case "itemCount"->g.nodes.get("probeChildLayers.itemCount");case "scrollPosition"->g.nodes.get("probeChildLayers.scrollPosition");case "getCapacityOfBank"->8;case "getItemAt"->(int)a[0]==0?layerChannel:null;
   default->throw new AssertionError("Unexpected DeviceLayerBank call: "+m.getName());
  });
  Device target=navigationObject(f,f.targetPath,Device.class,Map.of("exists",f.targetPath+".exists","name",f.targetPath+".name","position",f.targetPath+".position"));
  navigationObject(f,"probeChildLayers.0.devices",DeviceBank.class,(p,m,a)->switch(m.getName()){
   case "exists"->g.nodes.get("probeChildLayers.0.devices.exists");case "itemCount"->g.nodes.get("probeChildLayers.0.devices.itemCount");case "scrollPosition"->g.nodes.get("probeChildLayers.0.devices.scrollPosition");case "getCapacityOfBank"->8;case "getItemAt"->(int)a[0]==0?target:null;
   default->throw new AssertionError("Unexpected DeviceBank call: "+m.getName());
  });
  PinnableCursorDevice probe=navigationObject(f,"deviceProbe",PinnableCursorDevice.class,(p,m,a)->{
   String valuePath=switch(m.getName()){
    case "channel"->"deviceProbe.channel";case "exists"->"deviceProbe.exists";case "name"->"deviceProbe.name";case "position"->"deviceProbe.position";case "isPinned"->"deviceProbe.isPinned";
    case "isNested"->"deviceProbe.isNested";case "hasLayers"->"deviceProbe.hasLayers";case "hasDrumPads"->"deviceProbe.hasDrumPads";case "hasSlots"->"deviceProbe.hasSlots";case "slotNames"->"deviceProbe.slotNames";default->null;
   };if(valuePath!=null)return g.nodes.get(valuePath);throw new AssertionError("Unexpected probe call: "+m.getName());
  });
  PinnableCursorDevice cursor=navigationObject(f,"cursorDevice",PinnableCursorDevice.class,(p,m,a)->{
   if(m.getName().equals("selectFirstInChannel")){
    if(a==null||a.length!=1||a[0]!=f.targetChannel)throw new AssertionError("Navigation did not use the observed Channel object");
    f.calls.add("selectFirstInChannel");f.cursorName=f.targetName;f.cursorPosition=0;f.cursorEqualsProbe=false;f.cursorEqualsTarget=true;
    for(String path:List.of("cursorDevice.name","cursorDevice.position",CursorDeviceControls.EQUAL,f.targetEqualityPath))g.bump(path);
    return null;
   }
   if(m.getName().equals("selectLastInChannel"))throw new AssertionError("Unexpected opposite-boundary selection");
   String valuePath=switch(m.getName()){
    case "channel"->"cursorDevice.channel";case "exists"->"cursorDevice.exists";case "name"->"cursorDevice.name";case "position"->"cursorDevice.position";case "isPinned"->"cursorDevice.isPinned";
    case "isEnabled"->"cursorDevice.isEnabled";case "isWindowOpen"->"cursorDevice.isWindowOpen";case "isExpanded"->"cursorDevice.isExpanded";case "hasNext"->"cursorDevice.hasNext";case "hasPrevious"->"cursorDevice.hasPrevious";default->null;
   };if(valuePath!=null)return g.nodes.get(valuePath);throw new AssertionError("Unexpected cursor call: "+m.getName());
  });
  f.objects.put("cursorDevice",cursor);f.objects.put("deviceProbe",probe);
  g.deviceContainerBindings=new DeviceContainerNavigation.Bindings(cursor,probe,Map.copyOf(f.objects));
  if(g.nodes.get("cursorDevice.channel")!=rootChannel)throw new AssertionError("Root cursor channel fixture mismatch");
  return f;
 }
 private static void positiveLayerContainerNavigation(){
  NavigationFixture f=positiveLayerNavigationFixture();Graph g=f.graph;JsonObject beforeRequest=new JsonObject();beforeRequest.addProperty("kind","layer");beforeRequest.addProperty("index",0);beforeRequest.addProperty("boundary","first");
  DeviceContainerNavigation.Sample before=DeviceContainerNavigation.snapshot(g,new CommandEvidence.Frame(beforeRequest),beforeRequest,false);
  JsonObject request=new JsonObject();request.addProperty("op","deviceContainerNavigation");request.addProperty("action","enter");request.addProperty("kind","layer");request.addProperty("index",0);request.addProperty("boundary","first");request.addProperty("confirm",true);request.addProperty("acknowledgeCursorRetarget",true);request.addProperty("expectedName",before.name);request.addProperty("expectedPosition",before.position);request.addProperty("context",before.context);request.addProperty("dryRun",false);
  CommandEvidence.Frame mutation=new CommandEvidence.Frame(request);g.evidence=mutation;DeviceContainerNavigation.Operation operation=new DeviceContainerNavigation.Operation(g,request,10);
  if(operation.done||mutation.entered!=1||mutation.returned!=1||!f.calls.equals(List.of("selectFirstInChannel")))throw new AssertionError("Expected exactly one completed selectFirstInChannel dispatch: "+operation.result());
  if(operation.advance(11)||!operation.advance(12))throw new AssertionError("Two later stable readback frames did not verify layer navigation: "+operation.result());
  Map<String,Object> result=operation.result();
  if(!Boolean.TRUE.equals(result.get("success"))||!Boolean.TRUE.equals(result.get("verified"))||!Boolean.TRUE.equals(result.get("targetDeviceEqualityVerified"))||!"TARGET_STATE_VERIFIED".equals(result.get("state"))||!Objects.equals(result.get("getterPasses"),2))throw new AssertionError("Positive container navigation did not reach its documented readback state: "+result);
  if(!Boolean.FALSE.equals(f.cursorEqualsProbe)||!Boolean.TRUE.equals(f.cursorEqualsTarget)||f.graph.revisions.get("cursorDevice.name")<=1||f.graph.revisions.get("cursorDevice.position")<=1||f.graph.revisions.get(f.targetEqualityPath)<=1)throw new AssertionError("Synthetic observer revisions/equality callbacks did not establish the new target: "+result);
  System.out.println("TraversalTest PASS: synthetic layer-chain entry used the exact observed Channel once and verified two later stable target frames");
 }
 static void run(){
  boolean[] navigationExists={false},navigationPinned={true};List<String> navigationCalls=new ArrayList<>();
  BooleanValue navigationExistsValue=(BooleanValue)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{BooleanValue.class},(p,m,a)->m.getName().equals("get")?navigationExists[0]:null);
  SettableBooleanValue navigationPinValue=(SettableBooleanValue)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{SettableBooleanValue.class},(p,m,a)->{if(m.getName().equals("get"))return navigationPinned[0];if(m.getName().equals("set"))navigationCalls.add("pin:"+a[0]);return null;});
  PinnableCursorDevice navigationCursor=(PinnableCursorDevice)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{PinnableCursorDevice.class},(p,m,a)->{if(m.getName().equals("exists"))return navigationExistsValue;if(m.getName().equals("isPinned"))return navigationPinValue;navigationCalls.add(m.getName());return null;});
  var navigation=Traversal.navigate(navigationCursor,navigationCursor,null);
  if(navigation.getAsBoolean()||!navigationCalls.equals(List.of("pin:false")))throw new AssertionError("Navigation did not wait for observed unpin");
  navigationPinned[0]=false;navigation.getAsBoolean();navigation.getAsBoolean();
  if(!navigationCalls.equals(List.of("pin:false","selectFirstInChannel")))throw new AssertionError("Anchor repeated or empty target selected");
  navigationExists[0]=true;navigation.getAsBoolean();navigation.getAsBoolean();
  if(!navigationCalls.equals(List.of("pin:false","selectFirstInChannel","pin:true")))throw new AssertionError("Selection did not wait for observed pin");
  navigationPinned[0]=true;if(navigation.getAsBoolean())throw new AssertionError("Selection was confirmed before independent read");
  if(!navigation.getAsBoolean()||!navigationCalls.equals(List.of("pin:false","selectFirstInChannel","pin:true","selectDevice")))throw new AssertionError("Navigation ordering or repeated command");
  Graph emptyGraph=new Graph();BooleanValue absent=(BooleanValue)GraphTest.observedValue(BooleanValue.class,false);
  PinnableCursorDevice emptyProbe=(PinnableCursorDevice)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{PinnableCursorDevice.class},(p,m,a)->m.getName().equals("exists")?absent:null);
  emptyGraph.nodes.put("deviceProbe",emptyProbe);
  emptyGraph.nodes.put("cursorDevice",emptyProbe);
  emptyGraph.register("cursorDevice.equals.deviceProbe",GraphTest.observedValue(BooleanValue.class,false),0);
  if(!Boolean.FALSE.equals(emptyGraph.read("cursorDevice.equals.deviceProbe","normalized")))throw new AssertionError("Observed false equality of empty cursor not readable");
  com.google.gson.JsonArray selectArgs=new com.google.gson.JsonArray();com.google.gson.JsonObject selectTarget=new com.google.gson.JsonObject();selectTarget.addProperty("handle","deviceProbe");selectArgs.add(selectTarget);
  if(!emptyGraph.resolveMethod("cursorDevice","selectDevice",selectArgs,"").getName().equals("selectDevice"))throw new AssertionError("Empty primary cursor cannot navigate");
  try{emptyGraph.resolveMethod("cursorDevice","deleteObject",new com.google.gson.JsonArray(),"");throw new AssertionError("Empty primary device deletion allowed");}catch(IllegalArgumentException e){if(!e.getMessage().startsWith("TARGET_NOT_FOUND"))throw e;}
  if(Traversal.probeForNavigation(emptyGraph)!=emptyProbe)throw new AssertionError("Empty probe cannot navigate");
  try{emptyGraph.require("deviceProbe");throw new AssertionError("Normal writes to absent probe allowed");}catch(IllegalArgumentException e){if(!e.getMessage().startsWith("TARGET_NOT_FOUND"))throw e;}
  Graph graph=new Graph();BooleanValue yes=(BooleanValue)GraphTest.observedValue(BooleanValue.class,true);
  IntegerValue zero=(IntegerValue)GraphTest.observedValue(IntegerValue.class,0);StringValue name=(StringValue)GraphTest.observedValue(StringValue.class,"EQ+");
  Device target=(Device)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{Device.class},(p,m,a)->switch(m.getName()){case "exists"->yes;case "position"->zero;case "name"->name;default->null;});
  Bank bank=(Bank)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{Bank.class},(p,m,a)->switch(m.getName()){case "exists"->yes;case "getCapacityOfBank"->2;default->null;});
  graph.nodes.put("bank",bank);graph.nodes.put("bank.0",target);
  graph.register("bank.itemCount",GraphTest.observedValue(IntegerValue.class,3),0);graph.register("bank.scrollPosition",zero,0);
  for(var entry:Map.of("exists",yes,"position",zero,"name",name,"deviceType",GraphTest.observedValue(StringValue.class,"audio-effect"),"isPlugin",GraphTest.observedValue(BooleanValue.class,false),"isEnabled",yes).entrySet())graph.register("bank.0."+entry.getKey(),entry.getValue(),0);
  graph.register("bank.1.exists",GraphTest.observedValue(BooleanValue.class,false),0);
  JsonObject request=new JsonObject();request.addProperty("path","bank");request.addProperty("expectedCount",3);
  Map<String,Object> result=Traversal.bankItems(graph,request);List<?> items=(List<?>)result.get("items");
  if(items.size()!=2||!((Map<?,?>)items.get(1)).get("kind").equals("empty"))throw new AssertionError("Empty bank slots were guessed or omitted");
  request.addProperty("expectedCount",2);try{Traversal.bankItems(graph,request);throw new AssertionError("Changed count accepted");}catch(IllegalArgumentException e){if(!e.getMessage().equals("SNAPSHOT_INCOMPLETE"))throw e;}
  request.addProperty("expectedCount",3);request.addProperty("ownerContext","stale");try{Traversal.bankItems(graph,request);throw new AssertionError("Changed owner accepted");}catch(IllegalArgumentException e){if(!e.getMessage().equals("STALE_TARGET"))throw e;}
  String[] ownerName={"Layer A"};StringValue dynamic=(StringValue)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{StringValue.class},(p,m,a)->m.getName().equals("get")?ownerName[0]:null);
  Channel channel=(Channel)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{Channel.class},(p,m,a)->m.getName().equals("channelId")?name:null);
  CursorDevice owner=(CursorDevice)Proxy.newProxyInstance(TraversalTest.class.getClassLoader(),new Class[]{CursorDevice.class},(p,m,a)->switch(m.getName()){case "exists"->yes;case "position"->zero;case "name"->dynamic;case "channel"->channel;default->null;});
  graph.nodes.put("cursorDevice",owner);graph.nodes.put("deviceProbe",owner);String before=graph.context("layers.0.devices.0"),anchor=graph.anchor("drumPads.0.devices.0"),primaryPin=graph.context("cursorDevice.isPinned"),probePin=graph.context("deviceProbe.isPinned");ownerName[0]="Layer B";
  if(before.equals(graph.context("layers.0.devices.0"))||anchor.equals(graph.anchor("drumPads.0.devices.0")))throw new AssertionError("Traversal owner missing from child identity");
  if(!primaryPin.equals(graph.context("cursorDevice.isPinned"))||!probePin.equals(graph.context("deviceProbe.isPinned")))throw new AssertionError("Pin target incorrectly follows device rebinding");
  graph.nodes.put("moveTarget.owner",owner);graph.nodes.put("moveTarget.layers",bank);graph.nodes.put("moveTarget.layers.0",target);
  for(var entry:new ArrayList<>(graph.nodes.entrySet()))if(entry.getKey().startsWith("bank."))graph.register(entry.getKey().replace("bank.","moveTarget.layers."),entry.getValue(),0);
  JsonObject scoped=new JsonObject();scoped.addProperty("path","moveTarget.layers");scoped.addProperty("expectedCount",3);scoped.addProperty("ownerContext",graph.context("moveTarget.owner"));
  if(((List<?>)Traversal.bankItems(graph,scoped).get("items")).size()!=2)throw new AssertionError("Scoped bank root used primary cursor owner");
  String scopedChild=graph.context("moveTarget.layers.0.devices.0");ownerName[0]="Layer C";
  if(scopedChild.equals(graph.context("moveTarget.layers.0.devices.0")))throw new AssertionError("Scoped child lost its owner identity");
  try{Traversal.bankItems(graph,scoped);throw new AssertionError("Changed scoped owner accepted");}catch(IllegalArgumentException e){if(!e.getMessage().equals("STALE_TARGET"))throw e;}
  graph.register("application.projectName",GraphTest.observedValue(StringValue.class,"Another project"),0);
  if(probePin.equals(graph.context("deviceProbe.isPinned")))throw new AssertionError("Pin target lost project identity guard");
  positiveLayerContainerNavigation();
 }
}
