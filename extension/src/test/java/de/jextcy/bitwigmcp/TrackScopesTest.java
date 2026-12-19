package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.Proxy;
import java.util.*;
final class TrackScopesTest {
 static void put(Graph g,String path,Class<?> type,Object value){g.nodes.remove(path);g.depths.remove(path);g.revisions.remove(path);g.register(path,GraphTest.observedValue(type,value),0);}
 static void rejects(Graph g,JsonObject r,String code){try{TrackScopes.window(g,r);throw new AssertionError("Unsafe track window accepted: "+code);}catch(IllegalArgumentException e){if(!e.getMessage().equals(code))throw e;}}
 static void run(){
  int[] invokes={0};boolean[] throwsAfterInvoke={false};
  Action action=(Action)Proxy.newProxyInstance(TrackScopesTest.class.getClassLoader(),new Class[]{Action.class},(p,m,a)->{if(m.getName().equals("getId"))return "Create Group Track";if(m.getName().equals("invoke")){invokes[0]++;if(throwsAfterInvoke[0])throw new IllegalStateException("after dispatch");}return null;});
  Application app=(Application)Proxy.newProxyInstance(TrackScopesTest.class.getClassLoader(),new Class[]{Application.class},(p,m,a)->m.getName().equals("getAction")?action:null);
  Graph actionGraph=new Graph();put(actionGraph,"application.projectName",StringValue.class,"Project");
  JsonObject request=new JsonObject();request.addProperty("actionId","Create Group Track");request.addProperty("confirm",true);request.add("preconditions",com.google.gson.JsonParser.parseString("[{\"path\":\"application.projectName\",\"value\":\"Other\"}]"));
  if(!Boolean.FALSE.equals(Extension.invokeAction(actionGraph,app,request).get("executed"))||invokes[0]!=0)throw new AssertionError("Stale action guard dispatched");
  request.remove("preconditions");request.addProperty("dryRun",true);if(!Boolean.FALSE.equals(Extension.invokeAction(actionGraph,app,request).get("executed"))||invokes[0]!=0)throw new AssertionError("Dry action dispatched");
  request.addProperty("dryRun",false);var accepted=Extension.invokeAction(actionGraph,app,request);if(!Boolean.TRUE.equals(accepted.get("executed"))||!Boolean.FALSE.equals(accepted.get("verified"))||invokes[0]!=1)throw new AssertionError("Action claimed unproven target success");
  throwsAfterInvoke[0]=true;var uncertain=Extension.invokeAction(actionGraph,app,request);if(uncertain.get("executed")!=null||!Boolean.TRUE.equals(uncertain.get("executionUnknown"))||invokes[0]!=2)throw new AssertionError("Ambiguous action outcome hidden or retried");
  Graph focus=new Graph();put(focus,"application.projectName",StringValue.class,"Project");put(focus,"tracks.itemCount",IntegerValue.class,18);put(focus,"tracks.scrollPosition",IntegerValue.class,16);put(focus,"tracks.1.channelId",StringValue.class,"child-id");
  put(focus,"cursorTrack.exists",BooleanValue.class,true);put(focus,"cursorTrack.channelId",StringValue.class,"child-id");put(focus,"cursorTrack.name",StringValue.class,"Bass");put(focus,"cursorTrack.trackType",StringValue.class,"Audio");put(focus,"cursorTrack.isGroup",BooleanValue.class,false);put(focus,"trackParent.exists",BooleanValue.class,true);put(focus,"trackParent.channelId",StringValue.class,"group-id");
  JsonObject select=new JsonObject();select.addProperty("trackId","child-id");select.addProperty("expectedName","Bass");select.addProperty("expectedType","Audio");select.addProperty("expectedIsGroup",false);select.addProperty("expectedParentTrackId","group-id");select.add("preconditions",com.google.gson.JsonParser.parseString("[{\"path\":\"application.projectName\",\"value\":\"Project\"},{\"path\":\"tracks.itemCount\",\"value\":18},{\"path\":\"tracks.scrollPosition\",\"value\":16},{\"path\":\"tracks.1.channelId\",\"value\":\"child-id\"}]"));
  var focused=TrackScopes.focusedState(focus,select);if(!Boolean.TRUE.equals(focused.get("verified"))||!focused.get("observedParentTrackId").equals("group-id"))throw new AssertionError("Observed parent identity not returned");
  put(focus,"trackParent.channelId",StringValue.class,"old-parent");if(!Boolean.FALSE.equals(TrackScopes.focusedState(focus,select).get("verified")))throw new AssertionError("Old parent proxy accepted during cursor rebind");put(focus,"trackParent.channelId",StringValue.class,"group-id");
  for(String field:List.of("channelId","name","trackType")){String path="cursorTrack."+field;Object previous=focus.nodes.get(path);put(focus,path,StringValue.class,"wrong");if(!Boolean.FALSE.equals(TrackScopes.focusedState(focus,select).get("verified")))throw new AssertionError("Wrong cursor field accepted: "+field);focus.nodes.put(path,previous);}
  put(focus,"tracks.itemCount",IntegerValue.class,19);var changed=TrackScopes.focusedState(focus,select);if(!Boolean.FALSE.equals(changed.get("verified"))||!((Map<?,?>)changed.get("error")).get("code").equals("CONCURRENT_CHANGE"))throw new AssertionError("Changed bank count accepted after selection");put(focus,"tracks.itemCount",IntegerValue.class,18);
  focus.revisions.put("trackParent.channelId",0L);if(!Boolean.FALSE.equals(TrackScopes.focusedState(focus,select).get("verified")))throw new AssertionError("Unobserved parent accepted");
  Graph g=new Graph();put(g,"application.projectName",StringValue.class,"Project");
  put(g,"cursorTrack.exists",BooleanValue.class,true);put(g,"cursorTrack.channelId",StringValue.class,"parent");put(g,"cursorTrack.isGroup",BooleanValue.class,true);
  Object exists=GraphTest.observedValue(BooleanValue.class,true);
  TrackBank bank=(TrackBank)Proxy.newProxyInstance(TrackScopesTest.class.getClassLoader(),new Class[]{TrackBank.class},(p,m,a)->switch(m.getName()){case "getSizeOfBank","getCapacityOfBank"->2;case "exists"->exists;default->null;});g.nodes.put("trackChildren",bank);
  put(g,"trackChildren.itemCount",IntegerValue.class,2);put(g,"trackChildren.scrollPosition",IntegerValue.class,16);
  for(int i=0;i<2;i++)for(String field:TrackScopes.FIELDS){String path="trackChildren."+i+"."+field;
   if(Set.of("channelId","name","trackType","monitorMode").contains(field))put(g,path,StringValue.class,field.equals("channelId")?"child"+i:field.equals("trackType")?"Audio":"same name");
   else if(field.equals("position")||field.equals("volume")||field.equals("pan"))put(g,path,IntegerValue.class,i);
   else if(field.equals("color"))put(g,path,ColorValue.class,null);else put(g,path,BooleanValue.class,true);
  }
  // A scrolled page has global count 18 but only the two observed tail slots.
  put(g,"trackChildren.itemCount",IntegerValue.class,18);
  JsonObject r=new JsonObject();r.addProperty("scope","trackChildren");r.addProperty("project","Project");r.addProperty("parentTrackId","parent");r.addProperty("expectedCount",18);r.addProperty("expectedOffset",16);
  var result=TrackScopes.window(g,r);var items=(List<?>)result.get("items");if(items.size()!=2||!((Map<?,?>)items.get(1)).get("index").equals(17)||!result.get("parentTrackId").equals("parent"))throw new AssertionError("Paged group children lost identity");
  r.addProperty("parentTrackId","other");rejects(g,r,"STALE_TARGET");r.addProperty("parentTrackId","parent");
  r.addProperty("project","Other");rejects(g,r,"STALE_TARGET");r.addProperty("project","Project");
  r.addProperty("expectedCount",17);rejects(g,r,"SNAPSHOT_INCOMPLETE");r.addProperty("expectedCount",18);
  r.addProperty("expectedOffset",0);rejects(g,r,"SNAPSHOT_INCOMPLETE");r.addProperty("expectedOffset",16);
  put(g,"trackChildren.1.exists",BooleanValue.class,false);rejects(g,r,"SNAPSHOT_INCOMPLETE");put(g,"trackChildren.1.exists",BooleanValue.class,true);
  put(g,"trackChildren.1.channelId",StringValue.class,"child0");rejects(g,r,"SNAPSHOT_INCOMPLETE");put(g,"trackChildren.1.channelId",StringValue.class,"child1");
  g.revisions.remove("trackChildren.1.name");try{TrackScopes.window(g,r);throw new AssertionError("Unobserved track metadata accepted");}catch(IllegalArgumentException expected){}
 }
}
