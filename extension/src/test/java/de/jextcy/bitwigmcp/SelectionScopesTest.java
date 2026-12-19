package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.bitwig.extension.callback.BooleanValueChangedCallback;
import com.google.gson.*;
import java.lang.reflect.Proxy;
import java.util.*;
final class SelectionScopesTest {
 static void put(Graph graph,String path,Class<?> type,Object value){TrackScopesTest.put(graph,path,type,value);}
 static void run(){
  SelectionScopes selections=new SelectionScopes();SelectionScopes.Observation observation=new SelectionScopes.Observation();
  uncertaintyLatch();
  callbackRefreshObserverRegistrationFailure(true);
  callbackRefreshObserverRegistrationFailure(false);
  callbackRefreshSuccessfulRebind();
  observation.owner("own");if(observation.ready("own"))throw new AssertionError("Invented initial selection flags");
  observation.update("own","editor",true);if(observation.ready("own"))throw new AssertionError("Missing mixer observation accepted");
  observation.update("own","mixer",false);if(!observation.ready("own"))throw new AssertionError("Actual callback values lost");
  observation.owner("foreign");if(observation.ready("foreign")||observation.editor!=null||observation.mixer!=null)throw new AssertionError("Selection from old channel transferred");
  observation.update("own","editor",false);observation.update("own","mixer",false);selections.observations.put("tracks.0",observation);
  int[] calls={0};boolean[] throwing={false};Object exists=GraphTest.observedValue(BooleanValue.class,true),id=GraphTest.observedValue(StringValue.class,"own");
  Channel channel=(Channel)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Channel.class},(p,m,a)->switch(m.getName()){case "exists"->exists;case "channelId"->id;case "selectInEditor","selectInMixer"->{calls[0]++;if(throwing[0])throw new IllegalStateException();yield null;}default->null;});
  Graph graph=new Graph();graph.nodes.put("tracks.0",channel);put(graph,"selectedTrack.exists",BooleanValue.class,true);put(graph,"selectedTrack.channelId",StringValue.class,"other");put(graph,"application.projectName",StringValue.class,"Project");
  JsonObject request=JsonParser.parseString("{\"path\":\"tracks.0\",\"trackId\":\"own\",\"selectionMode\":\"editor\",\"preconditions\":[{\"path\":\"application.projectName\",\"value\":\"Project\"}]}").getAsJsonObject();
  long before=observation.editorRevision;
  if(!Boolean.FALSE.equals(selections.targetState(graph,request,before,false).get("verified")))throw new AssertionError("Unselected track accepted");
  observation.update("own","editor",true);if(!Boolean.FALSE.equals(selections.targetState(graph,request,before,false).get("verified")))throw new AssertionError("Wrong primary editor track accepted");
  put(graph,"selectedTrack.channelId",StringValue.class,"own");if(!Boolean.TRUE.equals(selections.targetState(graph,request,before,false).get("verified")))throw new AssertionError("Selection callback + independent primary ID not accepted");
  if(!Boolean.FALSE.equals(selections.targetState(graph,request,observation.editorRevision,false).get("verified")))throw new AssertionError("Unchanged revision accepted after dispatch");
  if(!Boolean.TRUE.equals(selections.targetState(graph,request,observation.editorRevision,true).get("verified")))throw new AssertionError("Already observed selection not accepted");
  put(graph,"application.projectName",StringValue.class,"Other");if(!((Map<?,?>)selections.targetState(graph,request,before,false).get("error")).get("code").equals("CONCURRENT_CHANGE"))throw new AssertionError("Changed project accepted");
  observation.owner("foreign");try{selections.read(graph,"tracks.0");throw new AssertionError("Stale callback owner accepted");}catch(IllegalArgumentException expected){}
  if(!Boolean.TRUE.equals(SelectionScopes.dispatch(channel,"editor").get("executed"))||calls[0]!=1)throw new AssertionError("Selection dispatch failed");
  throwing[0]=true;var uncertain=SelectionScopes.dispatch(channel,"mixer");if(uncertain.get("executed")!=null||!Boolean.TRUE.equals(uncertain.get("executionUnknown"))||calls[0]!=2)throw new AssertionError("Unknown selection dispatch hidden or repeated");
  actionGuards();
 }
 static void callbackRefreshObserverRegistrationFailure(boolean failEditor){
  final String build="a".repeat(64),instance="00000000-0000-4000-8000-000000000001";
  Graph graph=new Graph();
  int[] editorAttempts={0},mixerAttempts={0};
  Object projectName=registrationValue(Application.class,"projectName","Offline Selection Registration Test");
  Application application=(Application)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Application.class},(p,m,a)->m.getName().equals("projectName")?projectName:null);
  Object projectExists=registrationValue(Project.class,"exists",true);
  Project project=(Project)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Project.class},(p,m,a)->m.getName().equals("exists")?projectExists:null);
  Track target=registrationTrack(Track.class,"target-track","Target",editorAttempts,mixerAttempts,failEditor,!failEditor);
  Track root=registrationTrack(Track.class,"root-track","Root",null,null,false,false);
  Track master=registrationTrack(Track.class,"master-track","Master",null,null,false,false);
  CursorTrack cursor=registrationTrack(CursorTrack.class,"cursor-track","Cursor",null,null,false,false);
  TrackScopes.track(graph,"selectedTrack",target);TrackScopes.track(graph,"master",master);TrackScopes.track(graph,ProjectIdentity.ROOT,root);TrackScopes.track(graph,"cursorTrack",cursor);
  graph.register("application",application,0);graph.register("application.projectName",projectName,0);
  graph.register("project",project,0);graph.register("project.exists",projectExists,0);
  Transport transport=registrationTransport(graph);
  registrationBank(graph,"tracks",target);registrationBank(graph,"trackRoots",root);registrationBank(graph,"trackChildren",cursor);
  TrackBankWindow.install(graph);if(graph.trackBankWindows==null)throw new AssertionError("Track-bank window fixture failed: "+graph.initializationWarnings);
  JsonObject windowRequest=JsonParser.parseString("{\"action\":\"state\",\"scope\":\"tracks\",\"profile\":\"identity\",\"includeItems\":true,\"rowFreshness\":\"stableGetters\"}").getAsJsonObject();
  TrackBankWindow.Operation window=new TrackBankWindow.Operation(graph,windowRequest,10,build,instance);
  if(window.failure!=null)throw new AssertionError("Selection registration fixture could not obtain a stable scope: "+window.failure);

  SelectionScopes selections=new SelectionScopes();
  selections.bind("tracks.0",target);selections.bind("master",master);
  SelectionScopes.Observation observation=selections.observations.get("tracks.0");
  int initialEditorAttempts=editorAttempts[0],initialMixerAttempts=mixerAttempts[0];
  if(initialEditorAttempts!=1||initialMixerAttempts!=1)throw new AssertionError("Init-time selection observer fixture did not register exactly once");
  selections.installFreshness(graph);
  if(!selections.freshnessAvailable)throw new AssertionError("Selection freshness fixture unavailable");

  SelectionCallbackRefresh refresh=selections.callbackRefresh;
  observation.invalidate();
  JsonObject selectionRequest=new JsonObject();selectionRequest.addProperty("expectedCount",window.before.count());selectionRequest.addProperty("expectedOffset",window.before.offset());selectionRequest.add("preconditions",new JsonArray());selectionRequest.addProperty("primaryFreshness","stableGetters");selectionRequest.addProperty("callbackRefresh","ifMissing");selectionRequest.addProperty("rowFreshness","stableGetters");
  SelectionWindow selection=new SelectionWindow(graph,selections,selectionRequest,11,build,instance);
  Map<String,Object> receipt=selection.result();
  String expectedStage=failEditor?"EDITOR_OBSERVER_REGISTRATION":"MIXER_OBSERVER_REGISTRATION";
  String expectedCause=failEditor?"IllegalStateException":"SecurityException";
  if(!"GUARD_READ_UNKNOWN".equals(receipt.get("state"))||!Boolean.TRUE.equals(receipt.get("guardExecutionUnknown"))||!Boolean.FALSE.equals(receipt.get("preconditionHelperReadUnknown")))throw new AssertionError("SelectionWindow conflated callback-registration uncertainty with an unknown precondition-helper read: "+receipt);
  if(!Boolean.FALSE.equals(receipt.get("selectionValuesVerified")))throw new AssertionError("Unknown selection callback state was reported verified");
  Map<?,?> error=(Map<?,?>)receipt.get("error");if(!"GUARD_READ_UNKNOWN".equals(error.get("code"))||!expectedCause.equals(error.get("causeType")))throw new AssertionError("SelectionWindow receipt omitted the guard code or allowlisted cause type: "+receipt);
  Map<?,?> uncertainty=(Map<?,?>)receipt.get("callbackRefreshUncertainty");if(!Map.of("active",true,"stage",expectedStage,"causeType",expectedCause).equals(uncertainty))throw new AssertionError("SelectionWindow receipt lost callback uncertainty evidence: "+receipt);
  if(receipt.toString().contains("PRIVATE_EDITOR_OBSERVER_FAILURE")||receipt.toString().contains("PRIVATE_MIXER_OBSERVER_FAILURE")||receipt.toString().contains("StackTrace"))throw new AssertionError("Private exception text or stack escaped in selection receipt");
  if(editorAttempts[0]!=initialEditorAttempts+1||mixerAttempts[0]!=initialMixerAttempts+(failEditor?0:1)||refresh.registrations!=1)throw new AssertionError("Dynamic observer failure retried or proceeded past the failing registration");
  SelectionWindow laterSelection=new SelectionWindow(graph,selections,selectionRequest,12,build,instance);Map<String,Object> laterReceipt=laterSelection.result();if(!"SELECTION_CALLBACK_REFRESH_UNCERTAIN".equals(laterReceipt.get("state"))||!Boolean.FALSE.equals(laterReceipt.get("preconditionHelperReadUnknown"))||Boolean.TRUE.equals(laterReceipt.get("guardExecutionUnknown")))throw new AssertionError("Later latch rejection was misreported as an unknown precondition-helper read or getter call: "+laterReceipt);
  try{refresh.obtain(graph,window,"tracks.0","target-track",observation);throw new AssertionError("Latched editor observer registration was retried");}
  catch(IllegalArgumentException expected){if(!expected.getMessage().equals("SELECTION_CALLBACK_REFRESH_UNCERTAIN"))throw expected;}
  if(editorAttempts[0]!=initialEditorAttempts+1||mixerAttempts[0]!=initialMixerAttempts+(failEditor?0:1)||refresh.registrations!=1)throw new AssertionError("Latched retry reached an observer registration");
 }
 static void callbackRefreshSuccessfulRebind(){
  final String build="a".repeat(64),instance="00000000-0000-4000-8000-000000000001";
  Graph graph=new Graph();int[] editorAttempts={0},mixerAttempts={0};
  Object projectName=registrationValue(Application.class,"projectName","Offline Selection Registration Test");
  Application application=(Application)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Application.class},(p,m,a)->m.getName().equals("projectName")?projectName:null);
  Object projectExists=registrationValue(Project.class,"exists",true);
  Project project=(Project)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Project.class},(p,m,a)->m.getName().equals("exists")?projectExists:null);
  Track target=registrationTrack(Track.class,"target-track","Target",editorAttempts,mixerAttempts,false,false);
  Track root=registrationTrack(Track.class,"root-track","Root",null,null,false,false);
  Track master=registrationTrack(Track.class,"master-track","Master",null,null,false,false);
  CursorTrack cursor=registrationTrack(CursorTrack.class,"cursor-track","Cursor",null,null,false,false);
  TrackScopes.track(graph,"selectedTrack",target);TrackScopes.track(graph,"master",master);TrackScopes.track(graph,ProjectIdentity.ROOT,root);TrackScopes.track(graph,"cursorTrack",cursor);
  graph.register("application",application,0);graph.register("application.projectName",projectName,0);graph.register("project",project,0);graph.register("project.exists",projectExists,0);
  registrationTransport(graph);registrationBank(graph,"tracks",target);registrationBank(graph,"trackRoots",root);registrationBank(graph,"trackChildren",cursor);
  TrackBankWindow.install(graph);if(graph.trackBankWindows==null)throw new AssertionError("Selection refresh success fixture could not install track-bank windows: "+graph.initializationWarnings);
  JsonObject windowRequest=JsonParser.parseString("{\"action\":\"state\",\"scope\":\"tracks\",\"profile\":\"identity\",\"includeItems\":true,\"rowFreshness\":\"stableGetters\"}").getAsJsonObject();
  TrackBankWindow.Operation window=new TrackBankWindow.Operation(graph,windowRequest,10,build,instance);if(window.failure!=null)throw new AssertionError("Selection refresh success fixture could not obtain a stable scope: "+window.failure);
  SelectionScopes selections=new SelectionScopes();selections.bind("tracks.0",target);selections.bind("master",master);SelectionScopes.Observation observation=selections.observations.get("tracks.0");
  if(editorAttempts[0]!=1||mixerAttempts[0]!=1)throw new AssertionError("Selection refresh success fixture did not register initialization observers exactly once");
  selections.installFreshness(graph);if(!selections.freshnessAvailable)throw new AssertionError("Selection refresh success fixture has no freshness scope");observation.invalidate();
  JsonObject selectionRequest=new JsonObject();selectionRequest.addProperty("expectedCount",window.before.count());selectionRequest.addProperty("expectedOffset",window.before.offset());selectionRequest.add("preconditions",new JsonArray());selectionRequest.addProperty("primaryFreshness","stableGetters");selectionRequest.addProperty("callbackRefresh","ifMissing");selectionRequest.addProperty("rowFreshness","stableGetters");
  SelectionWindow selection=new SelectionWindow(graph,selections,selectionRequest,11,build,instance);
  if(selection.window.failure!=null)throw new AssertionError("Controlled callback refresh failed before later verification frames: "+selection.window.failure);
  if(selection.advance(12))throw new AssertionError("One stable frame was treated as a two-frame verification");
  if(!selection.advance(13))throw new AssertionError("Two stable callback frames did not verify the controlled refresh");
  Map<String,Object> receipt=selection.result();if(!Boolean.TRUE.equals(receipt.get("selectionValuesVerified"))||!Boolean.TRUE.equals(receipt.get("success"))||receipt.get("data")==null)throw new AssertionError("Successful public callback rebind was not reported as verified: "+receipt);
  Map<?,?> evidence=(Map<?,?>)receipt.get("callbackRefreshEvidence"),proof=(Map<?,?>)evidence.get("tracks.0");
  if(!"PUBLIC_SELECTION_CALLBACK_REBIND".equals(proof.get("source"))||!Boolean.TRUE.equals(proof.get("editorRegistrationReturned"))||!Boolean.TRUE.equals(proof.get("mixerRegistrationReturned"))||!Boolean.TRUE.equals(proof.get("ready")))throw new AssertionError("Verified refresh lacks complete public callback proof: "+proof);
  if(((Number)proof.get("editorCallbacks")).longValue()<1||((Number)proof.get("mixerCallbacks")).longValue()<1||editorAttempts[0]!=2||mixerAttempts[0]!=2||selections.callbackRefresh.registrations!=1)throw new AssertionError("Successful rebind did not use exactly one bounded editor/mixer pair: "+proof);
  Map<?,?> data=(Map<?,?>)receipt.get("data");Map<?,?> item=(Map<?,?>)((List<?>)data.get("items")).get(0);if(!Boolean.FALSE.equals(item.get("editorSelected"))||!Boolean.FALSE.equals(item.get("mixerSelected")))throw new AssertionError("Refreshed values did not come from the public callbacks: "+item);
 }
 @SuppressWarnings("unchecked") static <T extends Track> T registrationTrack(Class<T> api,String id,String name,int[] editorAttempts,int[] mixerAttempts,boolean failEditor,boolean failMixer){
  Map<String,Object> values=new HashMap<>();values.put("exists",registrationValue(Track.class,"exists",true));values.put("channelId",registrationValue(Track.class,"channelId",id));values.put("name",registrationValue(Track.class,"name",name));values.put("trackType",registrationValue(Track.class,"trackType","Instrument"));values.put("position",registrationValue(Track.class,"position",0));values.put("isGroup",registrationValue(Track.class,"isGroup",false));
  return (T)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{api},(p,m,a)->{
    if(m.getName().equals("addIsSelectedInEditorObserver")){if(editorAttempts!=null){editorAttempts[0]++;if(failEditor&&editorAttempts[0]>1)throw new IllegalStateException("PRIVATE_EDITOR_OBSERVER_FAILURE");}if(a!=null&&a.length==1&&a[0] instanceof BooleanValueChangedCallback callback)callback.valueChanged(false);return null;}
    if(m.getName().equals("addIsSelectedInMixerObserver")){if(mixerAttempts!=null){mixerAttempts[0]++;if(failMixer&&mixerAttempts[0]>1)throw new SecurityException("PRIVATE_MIXER_OBSERVER_FAILURE");}if(a!=null&&a.length==1&&a[0] instanceof BooleanValueChangedCallback callback)callback.valueChanged(false);return null;}
   return values.get(m.getName());
  });
 }
 static Transport registrationTransport(Graph graph){
  Map<String,Object> values=new LinkedHashMap<>();for(String field:List.of("exists","isPlaying","isArrangerRecordEnabled","isArrangerAutomationWriteEnabled","isClipLauncherAutomationWriteEnabled")){Object value=registrationValue(Transport.class,field,field.equals("exists"));values.put(field,value);graph.register("transport."+field,value,0);}
  Transport transport=(Transport)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Transport.class},(p,m,a)->values.get(m.getName()));graph.register("transport",transport,0);return transport;
 }
 static void registrationBank(Graph graph,String path,Track item){
  Object exists=registrationValue(TrackBank.class,"exists",true),count=registrationValue(TrackBank.class,"itemCount",1),offset=registrationValue(TrackBank.class,"scrollPosition",0);
  TrackBank bank=(TrackBank)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{TrackBank.class},(p,m,a)->switch(m.getName()){case "getSizeOfBank","getCapacityOfBank"->1;case "getItemAt"->item;case "exists"->exists;case "itemCount"->count;case "scrollPosition"->offset;default->null;});
  graph.register(path,bank,0);graph.register(path+".exists",exists,0);graph.register(path+".itemCount",count,0);graph.register(path+".scrollPosition",offset,0);TrackScopes.track(graph,path+".0",item);
 }
 static Object registrationValue(Class<?> owner,String method,Object value){try{return GraphTest.observedValue(owner.getMethod(method).getReturnType(),value);}catch(ReflectiveOperationException error){throw new AssertionError("Missing public API fixture method: "+owner.getSimpleName()+"."+method,error);}}
 static void uncertaintyLatch(){
  var refresh=new SelectionCallbackRefresh(new SelectionScopes());
  if(!Map.of("active",false,"stage","NONE").equals(refresh.uncertaintyEvidence()))throw new AssertionError("Initial callback uncertainty evidence is not clear");
  refresh.markUncertain(SelectionCallbackRefresh.UncertaintyStage.EDITOR_OBSERVER_REGISTRATION,new IllegalStateException("PRIVATE_EXCEPTION_TEXT"));
  Map<String,Object> expectedEvidence=Map.of("active",true,"stage","EDITOR_OBSERVER_REGISTRATION","causeType","IllegalStateException");
  if(!expectedEvidence.equals(refresh.uncertaintyEvidence())||refresh.uncertaintyEvidence().toString().contains("PRIVATE_EXCEPTION_TEXT"))throw new AssertionError("Safe editor callback failure evidence was not retained");
  refresh.markUncertain(SelectionCallbackRefresh.UncertaintyStage.MIXER_OBSERVER_REGISTRATION,new SecurityException("PRIVATE_SECOND_EXCEPTION_TEXT"));
  if(!expectedEvidence.equals(refresh.uncertaintyEvidence()))throw new AssertionError("First uncertainty stage or cause type was overwritten");
  Map<String,Object> receipt=new LinkedHashMap<>();receipt.put("error",Map.of("code","GUARD_READ_UNKNOWN","message","Bounded diagnostic."));SelectionCallbackRefresh.attachReceiptCauseType(receipt,refresh.uncertaintyCauseType(),true);
  if(!"IllegalStateException".equals(((Map<?,?>)receipt.get("error")).get("causeType")))throw new AssertionError("Allowlisted cause type missing from native receipt error");
  Map<String,Object> laterReceipt=new LinkedHashMap<>();laterReceipt.put("error",Map.of("code","SELECTION_CALLBACK_REFRESH_UNCERTAIN"));SelectionCallbackRefresh.attachReceiptCauseType(laterReceipt,refresh.uncertaintyCauseType(),false);
  if(((Map<?,?>)laterReceipt.get("error")).containsKey("causeType"))throw new AssertionError("Original latch cause was attached to a later non-UNKNOWN error");
  var opaqueRefresh=new SelectionCallbackRefresh(new SelectionScopes());opaqueRefresh.markUncertain(SelectionCallbackRefresh.UncertaintyStage.EDITOR_OBSERVER_REGISTRATION,new RuntimeException("PRIVATE_EXCEPTION_TEXT"));
  if(!"PublicApiException".equals(opaqueRefresh.uncertaintyCauseType())||opaqueRefresh.uncertaintyEvidence().toString().contains("PRIVATE_EXCEPTION_TEXT"))throw new AssertionError("Unrecognized native exception was not safely classified");
  Map<String,Object> opaqueReceipt=new LinkedHashMap<>();opaqueReceipt.put("error",Map.of("code","GUARD_READ_UNKNOWN"));SelectionCallbackRefresh.attachReceiptCauseType(opaqueReceipt,opaqueRefresh.uncertaintyCauseType(),true);
  if(!"PublicApiException".equals(((Map<?,?>)opaqueReceipt.get("error")).get("causeType"))||opaqueReceipt.toString().contains("PRIVATE_EXCEPTION_TEXT"))throw new AssertionError("Unrecognized cause type escaped the allowlist or leaked its message");
  try{refresh.obtain(null,null,null,null,null);throw new AssertionError("Latched callback refresh was allowed");}catch(IllegalArgumentException expected){if(!"SELECTION_CALLBACK_REFRESH_UNCERTAIN".equals(expected.getMessage()))throw expected;}
 }
 static void actionGuards(){
  Graph graph=new Graph();SelectionScopes selections=new SelectionScopes();
  put(graph,"application.projectName",StringValue.class,"Project");put(graph,"tracks.itemCount",IntegerValue.class,2);put(graph,"tracks.scrollPosition",IntegerValue.class,0);put(graph,"selectedTrack.exists",BooleanValue.class,true);put(graph,"selectedTrack.channelId",StringValue.class,"own");
  for(int i=0;i<2;i++){String path="tracks."+i,cid=i==0?"own":"foreign";Object channelId=GraphTest.observedValue(StringValue.class,cid),exists=GraphTest.observedValue(BooleanValue.class,true);Channel channel=(Channel)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Channel.class},(p,m,a)->m.getName().equals("channelId")?channelId:m.getName().equals("exists")?exists:null);graph.nodes.put(path,channel);put(graph,path+".exists",BooleanValue.class,true);put(graph,path+".channelId",StringValue.class,cid);var observation=new SelectionScopes.Observation();observation.update(cid,"editor",i==0);observation.update(cid,"mixer",false);selections.observations.put(path,observation);}
  JsonObject request=JsonParser.parseString("{\"confirm\":true,\"actionId\":\"Group\",\"editorSelectionGuard\":{\"projectName\":\"Project\",\"expectedCount\":2,\"primaryTrackId\":\"own\",\"trackIds\":[\"own\"]}}").getAsJsonObject();
  int[] invoked={0};boolean[] failAfter={false};Action action=(Action)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Action.class},(p,m,a)->{if(m.getName().equals("getId"))return "Group";if(m.getName().equals("invoke")){invoked[0]++;if(failAfter[0])throw new IllegalStateException();}return null;});Application app=(Application)Proxy.newProxyInstance(SelectionScopesTest.class.getClassLoader(),new Class[]{Application.class},(p,m,a)->m.getName().equals("getAction")?action:null);
  selections.actionGuard(graph,request.getAsJsonObject("editorSelectionGuard"));
  request.addProperty("dryRun",true);var dry=Extension.invokeAction(graph,app,request,selections);if(!Boolean.TRUE.equals(dry.get("success"))||!dry.containsKey("selectionGuard")||invoked[0]!=0)throw new AssertionError("Selection-guarded dry run failed: "+dry);
  request.addProperty("dryRun",false);
  selections.observations.get("tracks.1").update("foreign","editor",true);assertBlocked(graph,app,request,selections,invoked,"SELECTION_CHANGED");selections.observations.get("tracks.1").update("foreign","editor",false);
  selections.observations.get("tracks.1").owner("old");assertBlocked(graph,app,request,selections,invoked,"OBSERVATION_NOT_READY");selections.observations.get("tracks.1").update("foreign","editor",false);selections.observations.get("tracks.1").update("foreign","mixer",false);
  put(graph,"tracks.itemCount",IntegerValue.class,17);request.getAsJsonObject("editorSelectionGuard").addProperty("expectedCount",17);assertBlocked(graph,app,request,selections,invoked,"SELECTION_SCOPE_INCOMPLETE");put(graph,"tracks.itemCount",IntegerValue.class,2);request.getAsJsonObject("editorSelectionGuard").addProperty("expectedCount",2);
  put(graph,"tracks.scrollPosition",IntegerValue.class,1);assertBlocked(graph,app,request,selections,invoked,"CONCURRENT_CHANGE");put(graph,"tracks.scrollPosition",IntegerValue.class,0);
  put(graph,"selectedTrack.channelId",StringValue.class,"foreign");assertBlocked(graph,app,request,selections,invoked,"SELECTION_CHANGED");put(graph,"selectedTrack.channelId",StringValue.class,"own");
  request.getAsJsonObject("editorSelectionGuard").addProperty("projectName","Other");assertBlocked(graph,app,request,selections,invoked,"CONCURRENT_CHANGE");request.getAsJsonObject("editorSelectionGuard").addProperty("projectName","Project");
  var result=Extension.invokeAction(graph,app,request,selections);if(!Boolean.TRUE.equals(result.get("executed"))||!Boolean.FALSE.equals(result.get("verified"))||invoked[0]!=1)throw new AssertionError("Guarded action dispatch is not target proof");
  failAfter[0]=true;var unknown=Extension.invokeAction(graph,app,request,selections);if(unknown.get("executed")!=null||!Boolean.TRUE.equals(unknown.get("executionUnknown"))||invoked[0]!=2)throw new AssertionError("Guarded unknown action retried");
 }
 static void assertBlocked(Graph graph,Application app,JsonObject request,SelectionScopes selections,int[] invokes,String code){var r=Extension.invokeAction(graph,app,request,selections);if(!Boolean.FALSE.equals(r.get("executed"))||!((Map<?,?>)r.get("error")).get("code").equals(code)||invokes[0]!=0)throw new AssertionError("Unsafe selection action was not blocked: "+code);}
}
