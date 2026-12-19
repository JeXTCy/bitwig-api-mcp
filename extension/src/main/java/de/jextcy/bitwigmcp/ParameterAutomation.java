package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Observed public hasAutomation and registered owner/page bindings, not an automation-point inventory. */
final class ParameterAutomation {
 static final List<String> GUARDS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
 static final class Snapshot {
  final Graph graph;final String path;final Parameter parameter;final Map<String,Object> metadata=new LinkedHashMap<>(),refs=new LinkedHashMap<>(),data=new LinkedHashMap<>();
  final String root;final long rootRevision;boolean ownerKnown,pageReady=true,active;String context;
  Snapshot(Graph g,String p){
   graph=g;path=p;root=NoteGridScopes.root(g);rootRevision=g.revisions.getOrDefault(LaterReadback.ROOT,0L);Object o=g.require(p);if(!(o instanceof Parameter))throw new IllegalArgumentException("VALUE_NOT_PARAMETER");parameter=(Parameter)o;refs.put(p,o);
   value(p+".exists");value(p+".name");if(!Boolean.TRUE.equals(metadataValue(p+".exists")))throw new IllegalArgumentException("TARGET_NOT_FOUND");if(!(metadataValue(p+".name") instanceof String))throw new IllegalArgumentException("PARAMETER_STATE_NOT_READY");
   for(String a=p.contains(".")?p.substring(0,p.lastIndexOf('.')):"";!a.isEmpty();a=a.contains(".")?a.substring(0,a.lastIndexOf('.')):""){
    Object parent=g.nodes.get(a);if(parent instanceof Channel){ownerKnown=true;refs.put(a,parent);value(a+".channelId");value(a+".exists");}
    else if(parent instanceof Device){ownerKnown=true;refs.put(a,parent);value(a+".name");value(a+".position");value(a+".exists");metadata.put(a+".parameterGeneration",g.revisions.getOrDefault(a+".parameters",0L));}
    if(parent instanceof ParameterBank bank){ownerKnown=true;refs.put(a,parent);int count=bank.getParameterCount();if(count<1)throw new IllegalArgumentException("PARAMETER_SCOPE_UNAVAILABLE");metadata.put(a+".parameterCount",count);}
    if(parent instanceof CursorRemoteControlsPage){refs.put(a,parent);value(a+".selectedPageIndex");value(a+".pageCount");value(a+".pageNames");value(a+".getName");Object index=metadataValue(a+".selectedPageIndex"),count=metadataValue(a+".pageCount");pageReady&=index instanceof Number i&&count instanceof Number c&&i.intValue()>=0&&i.intValue()<c.intValue();}
   }
   for(String guard:GUARDS){value(guard);Object v=metadataValue(guard);if(!(v instanceof Boolean))throw new IllegalArgumentException("PARAMETER_STATE_NOT_READY");active|=Boolean.TRUE.equals(v);}
   Object automation=g.read(p+".hasAutomation","normalized");if(!(automation instanceof Boolean))throw new IllegalArgumentException("PARAMETER_STATE_NOT_READY");refs.put(p+".hasAutomation",g.nodes.get(p+".hasAutomation"));
   context=g.json.toJson(List.of(root,rootRevision,g.context(p),metadata));
   if(!root.equals(NoteGridScopes.root(g))||rootRevision!=g.revisions.getOrDefault(LaterReadback.ROOT,0L))throw new IllegalArgumentException("STALE_TARGET");
   data.put("parameterPath",p);data.put("parameterName",metadataValue(p+".name"));data.put("hasAutomation",automation);data.put("automationRevision",g.revisions.get(p+".hasAutomation"));data.put("projectRootId",root);data.put("context",context);data.put("ownerBindingKnown",ownerKnown);data.put("pageBindingReady",pageReady);data.put("activeTransportOrAutomationWrite",active);data.put("clearSupportedInBinding",ownerKnown&&pageReady);data.put("parameterIdentityVerified",false);data.put("automationPointsVerified",false);data.put("verificationScope","public_parameter_hasAutomation_and_observed_owner_page_binding");
  }
  void value(String p){Object v=graph.read(p,"normalized");refs.put(p,graph.nodes.get(p));metadata.put(p,List.of(v,graph.revisions.getOrDefault(p,0L)));}
  Object metadataValue(String p){return ((List<?>)metadata.get(p)).get(0);}
  boolean current(){for(var e:refs.entrySet())if(graph.nodes.get(e.getKey())!=e.getValue())return false;return context.equals(new Snapshot(graph,path).context);}
 }
 static Snapshot snapshot(Graph g,String path){return new Snapshot(g,path);}
 static final class Operation {
  final Graph graph;final Snapshot before;final String path,target;final boolean previous,dry,noOp;final long revision;final LaterReadback readback;
  Operation(Graph g,JsonObject r,long tick){
   graph=g;path=Extension.str(r,"path","");target=path+".hasAutomation";before=snapshot(g,path);previous=(Boolean)before.data.get("hasAutomation");if(g.evidence!=null){g.evidence.previous(previous);g.evidence.requested=false;}
   if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
   if(!before.context.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
   if(!Objects.equals(before.data.get("parameterName"),Extension.str(r,"expectedName","")))throw new IllegalArgumentException("STALE_TARGET");
   if(!r.has("expectedCurrent")||BrowserControls.bool(r,"expectedCurrent")!=previous)throw new IllegalArgumentException("CONCURRENT_CHANGE");
   Extension.checkPreconditions(g,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());
   if(!before.ownerKnown||!before.pageReady)throw new IllegalArgumentException("PARAMETER_SCOPE_UNAVAILABLE");if(before.active)throw new IllegalArgumentException("ACTIVE_TRANSPORT_CONFIRM_REQUIRED");
   revision=g.revisions.getOrDefault(target,0L);dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");noOp=!previous;
   readback=new LaterReadback(g,tick,before::current,()->Boolean.FALSE.equals(g.read(target,"normalized"))&&(noOp||g.revisions.getOrDefault(target,0L)>revision));
   if(!readback.scopeCurrent())throw new IllegalArgumentException("STALE_TARGET");if(!Objects.equals(previous,g.read(target,"normalized"))||revision!=g.revisions.getOrDefault(target,0L))throw new IllegalArgumentException("CONCURRENT_CHANGE");
   if(!dry&&!noOp)CommandEvidence.dispatch(g.evidence,path,"Parameter.deleteAllAutomation()",before.parameter::deleteAllAutomation);
  }
  boolean advance(long tick){return readback.advance(tick);}
  Map<String,Object> result(){
   Object actual=graph.read(target,"normalized");boolean verified=!dry&&readback.verified()&&Boolean.FALSE.equals(actual);Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",!dry&&!noOp);out.put("state",dry?"DRY_RUN":readback.state(verified));out.put("target",target);out.put("parameterPath",path);out.put("parameterName",before.data.get("parameterName"));out.put("previous",previous);out.put("requested",false);out.put("actual",actual);out.put("context",before.context);out.put("getterPasses",readback.passes);out.put("apiCall","Parameter.deleteAllAutomation()");out.put("verificationScope","public_parameter_hasAutomation_and_observed_owner_page_binding");out.put("parameterIdentityVerified",false);out.put("automationPointsVerified",false);if(!dry&&!verified)out.put("error",Map.of("code",readback.state(false),"message","Öffentlicher Automationsstatus oder Parameter-/Projektscope bestätigt die Anfrage nicht."));return out;
  }
 }
}
