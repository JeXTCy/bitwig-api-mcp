package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;import java.util.function.Supplier;

/** Callback cache with observed source epochs; never a calibrated or contemporaneous signal measurement. */
final class ChannelMeterBinding {
 static final List<String> FIELDS=List.of("rmsLeft","peakLeft","rmsRight","peakRight");
 static void need(boolean condition,String code){if(!condition)throw new IllegalArgumentException(code);}
 static final class Scope {
  final Object rootRef,idRef,nameRef,existsRef;final String rootId,channelId,name,context,sourceContext;final long rootEpoch,idEpoch,nameEpoch,existsEpoch;
  Scope(Object rootRef,Object idRef,Object nameRef,Object existsRef,String rootId,String channelId,String name,String context,String sourceContext,long rootEpoch,long idEpoch,long nameEpoch,long existsEpoch){this.rootRef=rootRef;this.idRef=idRef;this.nameRef=nameRef;this.existsRef=existsRef;this.rootId=rootId;this.channelId=channelId;this.name=name;this.context=context;this.sourceContext=sourceContext;this.rootEpoch=rootEpoch;this.idEpoch=idEpoch;this.nameEpoch=nameEpoch;this.existsEpoch=existsEpoch;}
  boolean same(Scope s){return s!=null&&rootRef==s.rootRef&&idRef==s.idRef&&nameRef==s.nameRef&&existsRef==s.existsRef&&rootEpoch==s.rootEpoch&&idEpoch==s.idEpoch&&nameEpoch==s.nameEpoch&&existsEpoch==s.existsEpoch&&rootId.equals(s.rootId)&&channelId.equals(s.channelId)&&name.equals(s.name)&&sourceContext.equals(s.sourceContext);}
 }
 record Observation(int value,long observedAt,long sequence,Scope scope){}
 static final class Binding {
  final Graph graph;final String path;final Channel channel;final Map<String,Object> legacy;
  final Map<String,Observation> observations=new LinkedHashMap<>();final Map<String,String> invalid=new LinkedHashMap<>();long sequence;
  Binding(Graph graph,String path,Channel channel,Map<String,Object> legacy){this.graph=graph;this.path=path;this.channel=channel;this.legacy=legacy;}
  <T>T read(CommandEvidence.Frame frame,String path,String api,Supplier<T> getter){if(frame!=null)frame.enter(path,api);T out=getter.get();if(frame!=null)frame.returned();return out;}
  Scope scope(CommandEvidence.Frame frame){
   need(graph.nodes.get(path)==channel,"STALE_TARGET");Object root=graph.nodes.get(LaterReadback.ROOT);need(root instanceof StringValue,"PROJECT_NOT_READY");
   StringValue id=read(frame,path+".channelId","Channel.channelId",channel::channelId),name=read(frame,path+".name","Channel.name",channel::name);BooleanValue exists=read(frame,path+".exists","Channel.exists",channel::exists);need(id!=null&&name!=null&&exists!=null&&graph.nodes.get(path+".channelId")==id&&graph.nodes.get(path+".name")==name&&graph.nodes.get(path+".exists")==exists,"STALE_TARGET");
   long rootEpoch=graph.revisions.getOrDefault(LaterReadback.ROOT,0L),idEpoch=graph.revisions.getOrDefault(path+".channelId",0L),nameEpoch=graph.revisions.getOrDefault(path+".name",0L),existsEpoch=graph.revisions.getOrDefault(path+".exists",0L);need(rootEpoch>0&&idEpoch>0&&nameEpoch>0&&existsEpoch>0,"OBSERVATION_NOT_READY");
   String rootId=read(frame,LaterReadback.ROOT,"StringValue.get",((StringValue)root)::get),channelId=read(frame,path+".channelId","StringValue.get",id::get),title=read(frame,path+".name","StringValue.get",name::get);need(Boolean.TRUE.equals(read(frame,path+".exists","BooleanValue.get",exists::get)),"TARGET_NOT_FOUND");need(rootId!=null&&!rootId.isBlank()&&channelId!=null&&!channelId.isBlank()&&title!=null,"PROJECT_NOT_READY");
   String context,sourceContext;try{context=graph.context(path);sourceContext=graph.meterSourceContext(path);}catch(Exception error){throw new ScopeUnknown();}
   need(graph.nodes.get(path)==channel&&graph.nodes.get(LaterReadback.ROOT)==root&&read(frame,path+".channelId","Channel.channelId",channel::channelId)==id&&read(frame,path+".name","Channel.name",channel::name)==name&&read(frame,path+".exists","Channel.exists",channel::exists)==exists&&rootEpoch==graph.revisions.getOrDefault(LaterReadback.ROOT,0L)&&idEpoch==graph.revisions.getOrDefault(path+".channelId",0L)&&nameEpoch==graph.revisions.getOrDefault(path+".name",0L)&&existsEpoch==graph.revisions.getOrDefault(path+".exists",0L),"STALE_TARGET");
   need(rootId.equals(read(frame,LaterReadback.ROOT,"StringValue.get",((StringValue)root)::get))&&channelId.equals(read(frame,path+".channelId","StringValue.get",id::get)),"STALE_TARGET");return new Scope(root,id,name,exists,rootId,channelId,title,context,sourceContext,rootEpoch,idEpoch,nameEpoch,existsEpoch);
  }
  void observe(String field,int value){
   sequence++;
   if(value<0||value>=1024){invalidate(field,"VALUE_OUT_OF_RANGE");return;}
   Scope scope;
   try{scope=scope(null);}
   catch(ScopeUnknown error){invalidate(field,"SCOPE_UNKNOWN");return;}
   catch(IllegalArgumentException error){invalidate(field,"SCOPE_REJECTED");return;}
   catch(Exception error){invalidate(field,"SCOPE_OBSERVATION_FAILED");return;}
   Observation sample=new Observation(value,System.currentTimeMillis(),sequence,scope);observations.put(field,sample);invalid.remove(field);legacy.put(field,publicSample(sample));
  }
  void invalidate(String field,String category){observations.remove(field);legacy.remove(field);invalid.put(field,category);}
  List<Map<String,String>> failureEvidence(){List<Map<String,String>> out=new ArrayList<>();for(String field:FIELDS){String category=invalid.get(field);if(category!=null)out.add(Map.of("field",field,"category",category));}return List.copyOf(out);}
 }
 static final class ScopeUnknown extends RuntimeException{}
 static Map<String,Object> staleEvidence(String field,Scope current,Observation callback){
  Scope cached=callback.scope;List<String> differences=new ArrayList<>();
  if(current.rootRef!=cached.rootRef)differences.add("rootReceiver");if(current.idRef!=cached.idRef)differences.add("channelIdReceiver");if(current.nameRef!=cached.nameRef)differences.add("nameReceiver");if(current.existsRef!=cached.existsRef)differences.add("existsReceiver");
  if(current.rootEpoch!=cached.rootEpoch)differences.add("rootObservedRevision");if(current.idEpoch!=cached.idEpoch)differences.add("channelObservedRevision");if(current.nameEpoch!=cached.nameEpoch)differences.add("nameObservedRevision");if(current.existsEpoch!=cached.existsEpoch)differences.add("existsObservedRevision");
  if(!current.rootId.equals(cached.rootId))differences.add("projectRootId");if(!current.channelId.equals(cached.channelId))differences.add("channelId");if(!current.name.equals(cached.name))differences.add("name");if(!current.sourceContext.equals(cached.sourceContext))differences.add("sourceContext");
  return Map.of("field",field,"differences",List.copyOf(differences),"callbackSequence",callback.sequence,"callbackObservedAt",callback.observedAt,"cachedSourceMatchesCurrentScope",false,"noCallbackRetaggingPerformed",true);
 }
 static Map<String,Object> publicSample(Observation sample){return Map.of("value",sample.value,"normalized",sample.value/1023.0,"observedAt",sample.observedAt,"channelId",sample.scope.channelId,"callbackSequence",sample.sequence);}
 static void install(Graph graph,String path,Channel channel,Map<String,Object> legacy){
  need(!graph.channelMeterBindings.containsKey(path),"METER_BINDING_ALREADY_REGISTERED");Binding binding=new Binding(graph,path,channel,legacy);graph.channelMeterBindings.put(path,binding);
  try{for(int side=0;side<2;side++)for(boolean peak:new boolean[]{false,true}){String field=(peak?"peak":"rms")+(side==0?"Left":"Right");channel.addVuMeterObserver(1024,side,peak,value->binding.observe(field,value));}}
  catch(Exception error){graph.channelMeterBindings.remove(path);legacy.clear();throw error;}
 }
 static Map<String,Object> receipt(Graph graph,JsonObject request){
  String path=Extension.str(request,"path","");CommandEvidence.Frame frame=graph.evidence;Map<String,Object> staleCallback=null;List<Map<String,String>> callbackFailureCategories=List.of();
  try{
   need(!path.isBlank()&&path.length()<=1024,"INVALID_ARGUMENTS");Binding binding=graph.channelMeterBindings.get(path);need(binding!=null,"METER_BINDING_UNAVAILABLE");Scope scope=binding.scope(frame);
   if(request.has("expectedChannelId"))need(request.get("expectedChannelId").isJsonPrimitive()&&request.getAsJsonPrimitive("expectedChannelId").isString()&&scope.channelId.equals(request.get("expectedChannelId").getAsString()),"STALE_TARGET");
   if(request.has("context"))need(request.get("context").isJsonPrimitive()&&request.getAsJsonPrimitive("context").isString()&&scope.context.equals(request.get("context").getAsString()),"STALE_TARGET");
   if(!binding.invalid.isEmpty()){callbackFailureCategories=binding.failureEvidence();throw new IllegalArgumentException("METER_CALLBACK_INVALID");}Map<String,Observation> samples=new LinkedHashMap<>(binding.observations);need(samples.keySet().equals(Set.copyOf(FIELDS)),"OBSERVATION_NOT_READY");Map<String,Object> values=new LinkedHashMap<>();for(String field:FIELDS){Observation sample=samples.get(field);if(!scope.same(sample.scope)){staleCallback=staleEvidence(field,scope,sample);throw new IllegalArgumentException("METER_CALLBACK_SCOPE_STALE");}values.put(field,publicSample(sample));}
   need(scope.same(binding.scope(frame)),"STALE_TARGET");for(String field:FIELDS)need(binding.observations.get(field)==samples.get(field),"METER_CALLBACK_CHANGED_DURING_READ");
   Map<String,Object> data=new LinkedHashMap<>();data.put("channelId",scope.channelId);data.put("meter",values);data.put("resolution",1024);data.put("physicalDbMapping","not_provided_by_api");data.put("normalizedScaleMeaning","fraction_of_observer_steps_not_proven_linear_audio_amplitude");data.put("projectRootId",scope.rootId);data.put("rootObservedRevision",scope.rootEpoch);data.put("channelObservedRevision",scope.idEpoch);data.put("context",scope.context);data.put("readAt",System.currentTimeMillis());data.put("meterValuesAreCachedCallbacks",true);data.put("callbackSourceContextPolicy",path.matches("tracks\\.\\d+")?"fixed_flat_track_row_excludes_unrelated_cursor_track_and_device_navigation":"ordinary_owner_context");data.put("callerRequestContextGuardRetained",true);data.put("cachedCallbacksRetagged",false);data.put("fourValuesAtomic",false);data.put("callbackLatencyKnown",false);data.put("currentSignalMeasurementVerified",false);
   Map<String,Object> out=new LinkedHashMap<>();out.put("success",true);out.put("verified",true);out.put("executed",frame!=null?frame.executed():true);out.put("executionUnknown",false);out.put("state","OBSERVED_STATE_READ");out.put("data",data);out.put("sourceBindingVerified",true);out.put("newMeterObserversCreated",false);out.put("audioVerified",false);out.put("verificationScope","four_cached_public_meter_callbacks_with_matching_observed_root_channel_receiver_epochs_and_current_owner_binding");out.put("executionScope","instrumented_current_root_channel_identity_getters_only");return out;
  }catch(Exception error){String code=error.getMessage()==null?"METER_BINDING_UNAVAILABLE":error.getMessage().split(":",2)[0];Map<String,Object> out=new LinkedHashMap<>(frame!=null?frame.failure(code,error.getClass().getSimpleName()):Extension.error(code,"Meterbindung nicht bestätigt."));out.put("callbackScopeFailure",staleCallback);if(!callbackFailureCategories.isEmpty())out.put("callbackFailureCategories",callbackFailureCategories);out.put("data",null);out.put("sourceBindingVerified",false);out.put("newMeterObserversCreated",false);out.put("audioVerified",false);out.put("guardExecutionUnknown",error instanceof ScopeUnknown);if(error instanceof ScopeUnknown){out.put("state","GUARD_READ_UNKNOWN");out.put("error",Map.of("code","GUARD_READ_UNKNOWN","message","Öffentliche Getter innerhalb des Bindungskontexts sind nicht bestätigt."));}return out;}
 }
}
