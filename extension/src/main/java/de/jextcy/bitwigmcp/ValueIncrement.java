package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Public numeric increments only. No inferred dB/Hz conversion or clipping policy. */
final class ValueIncrement {
 static double number(JsonElement e){if(e==null||!e.isJsonPrimitive()||!e.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_VALUE");double n=e.getAsDouble();if(!Double.isFinite(n))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return n;}
 static final class Operation {
  final Graph graph;final String path,mode,context,api;final Object binding;final double delta,previous,requested,tol;final long revision;final boolean dry,noOp;final LaterReadback readback;
  Operation(Graph g,JsonObject r,long tick,SceneSelections sceneSelections){
   graph=g;path=Extension.str(r,"path","");mode=Extension.str(r,"mode","normalized");
   TrackBankGuards.set(g,path);
   if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
   if(!Set.of("normalized","raw").contains(mode))throw new IllegalArgumentException("INVALID_VALUE");
   Object object=Graph.valueObject(g.require(path));binding=g.nodes.get(path);
   Object before=g.read(path,mode);if(g.evidence!=null)g.evidence.previous(before);
   if(!(before instanceof Number n))throw new IllegalArgumentException("VALUE_NOT_INCREMENTABLE");previous=n.doubleValue();delta=number(r.get("delta"));tol=Extension.tolerance(r);
   context=g.context(path);if(!context.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
   Extension.checkPreconditions(g,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());
   if(!r.has("expectedCurrent")||!Extension.equal(previous,number(r.get("expectedCurrent")),tol))throw new IllegalArgumentException("CONCURRENT_CHANGE");
   requested=previous+delta;if(!Double.isFinite(requested))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");if(g.evidence!=null)g.evidence.requested=requested;
   Runnable call;
   if(object instanceof SettableRangedValue v){api=mode.equals("raw")?"SettableRangedValue.incRaw(double)":"SettableRangedValue.inc(double)";call=()->{if(mode.equals("raw"))v.incRaw(delta);else v.inc(delta);};}
   else if(object instanceof SettableIntegerValue v){if(mode.equals("raw"))throw new IllegalArgumentException("INCREMENT_MODE_UNSUPPORTED");if(delta!=Math.rint(delta)||delta<Integer.MIN_VALUE||delta>Integer.MAX_VALUE)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");api="SettableIntegerValue.inc(int)";call=()->v.inc((int)delta);}
   else if(object instanceof SettableDoubleValue v){if(mode.equals("raw"))throw new IllegalArgumentException("INCREMENT_MODE_UNSUPPORTED");api="SettableDoubleValue.inc(double)";call=()->v.inc(delta);}
   else throw new IllegalArgumentException("VALUE_NOT_INCREMENTABLE");
   SetValuePreflight.check(g,path,new JsonPrimitive(requested),mode);
   revision=g.revisions.getOrDefault(path,0L);dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");noOp=delta==0;
   readback=new LaterReadback(g,tick,()->g.nodes.get(path)==binding&&context.equals(g.context(path)),()->Extension.equal(g.read(path,mode),requested,tol)&&(noOp||g.revisions.getOrDefault(path,0L)>revision));
   if(!readback.scopeCurrent())throw new IllegalArgumentException("STALE_TARGET");
   if(!Extension.equal(g.read(path,mode),previous,tol)||g.revisions.getOrDefault(path,0L)!=revision)throw new IllegalArgumentException("CONCURRENT_CHANGE");
   if(!dry&&!noOp){if(Set.of("scenes.scrollPosition","sceneSource.bank.scrollPosition").contains(path)&&requested==Math.rint(requested)&&requested>=0)sceneSelections.preparePage(g,path,(int)requested);CommandEvidence.dispatch(g.evidence,path,api,call);}
  }
  boolean advance(long tick){return dry||readback.advance(tick);}
  Map<String,Object> result(){
   Object actual=graph.read(path,mode);boolean verified=!dry&&readback.verified()&&Extension.equal(actual,requested,tol);Map<String,Object> out=new LinkedHashMap<>(graph.value(path,mode));
   out.put("success",dry||verified);out.put("verified",verified);out.put("executed",!dry&&!noOp);out.put("state",dry?"DRY_RUN":readback.state(verified));out.put("previous",previous);out.put("requested",requested);out.put("delta",delta);out.put("actual",actual);out.put("mode",mode);out.put("context",context);out.put("apiCall",api);out.put("getterPasses",readback.passes);out.put("verificationScope","numeric_increment_observed_value_and_bound_project_scope");out.put("physicalUnitGuaranteed",false);out.put("semanticDomainGuaranteed",false);
   if(!dry&&!verified)out.put("error",Map.of("code",readback.state(false),"message","Zwei spätere Beobachtungen bestätigen den relativen Zielwert oder Projektscope nicht."));return out;
  }
 }
}
