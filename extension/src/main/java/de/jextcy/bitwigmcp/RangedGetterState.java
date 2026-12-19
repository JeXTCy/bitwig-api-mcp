package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;
import java.util.function.Supplier;

/** Actual initialized public getters across later ticks; never manufactures a callback revision. */
final class RangedGetterState {
    record Sample(double normalized,double raw,String display,boolean subscribed,long valueRevision,long displayRevision,long tick,long readAt) {
        boolean sameValues(Sample other){return other!=null&&Double.compare(normalized,other.normalized)==0&&Double.compare(raw,other.raw)==0&&display.equals(other.display)&&subscribed==other.subscribed;}
    }
    static final class Operation {
        final Graph graph;final String path;final QueryResults.Scope scope;
        final RangedValue value;final StringValue display;final CommandEvidence.Frame evidence;
        final long startTick;long lastTick;int passes;boolean stale;
        final List<Long> laterTicks=new ArrayList<>();Sample initial,latest;
        Operation(Graph g,JsonObject request,long tick){this(g,request,tick,g.evidence);}
        Operation(Graph g,JsonObject request,long tick,CommandEvidence.Frame getterEvidence){
            graph=g;evidence=getterEvidence;
            if(!request.has("path")||!request.get("path").isJsonPrimitive()||!request.get("path").getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");
            path=request.get("path").getAsString();if(path.isBlank()||path.length()>1024)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            scope=new QueryResults.Scope(g,path);
            if(!(scope.receiver instanceof RangedValue ranged))throw new IllegalArgumentException("VALUE_NOT_RANGED");value=ranged;
            display=value.displayedValue();
            if(!g.interestedValues.contains(value)||display==null||!g.interestedValues.contains(display))throw new IllegalArgumentException("VALUE_INTEREST_NOT_PROVEN");
            if(g.nodes.get(path+".displayedValue")!=display)throw new IllegalArgumentException("VALUE_DISPLAY_BINDING_UNAVAILABLE");
            startTick=lastTick=tick;initial=capture(tick);
        }
        <T>T getter(String api,Supplier<T> call){if(evidence!=null)evidence.enter(path,api);T result=call.get();if(evidence!=null)evidence.returned();return result;}
        void check(){
            try{scope.check();
                if(Graph.valueObject(graph.require(path))!=value||value.displayedValue()!=display||graph.nodes.get(path+".displayedValue")!=display||!graph.interestedValues.contains(value)||!graph.interestedValues.contains(display))throw new IllegalArgumentException("STALE_TARGET");
                scope.check();
            }catch(IllegalArgumentException error){stale=true;passes=0;throw new IllegalArgumentException("STALE_TARGET");}
        }
        Sample capture(long tick){
            check();boolean subscribed=getter("Subscribable.isSubscribed",value::isSubscribed);if(!subscribed)throw new IllegalArgumentException("VALUE_NOT_SUBSCRIBED");
            double normalized=getter("RangedValue.get",value::get),raw=getter("RangedValue.getRaw",value::getRaw);
            String text=getter("RangedValue.displayedValue.get",display::get);
            if(!Double.isFinite(normalized)||normalized<0||normalized>1||!Double.isFinite(raw)||text==null)throw new IllegalArgumentException("VALUE_GETTER_INVALID");
            if(!getter("Subscribable.isSubscribed",value::isSubscribed))throw new IllegalArgumentException("VALUE_NOT_SUBSCRIBED");check();
            return new Sample(normalized,raw,text,true,graph.revisions.getOrDefault(path,0L),graph.revisions.getOrDefault(path+".displayedValue",0L),tick,System.currentTimeMillis());
        }
        boolean advance(long tick){
            if(stale)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            Sample sample;
            try{sample=capture(tick);}catch(IllegalArgumentException error){if(!"STALE_TARGET".equals(error.getMessage()))throw error;stale=true;passes=0;return true;}
            passes=sample.sameValues(latest)?Math.min(2,passes+1):1;latest=sample;laterTicks.add(tick);return passes>=2;
        }
        Map<String,Object> result(){
            if(!stale)try{check();}catch(IllegalArgumentException error){if(!"STALE_TARGET".equals(error.getMessage()))throw error;stale=true;passes=0;}
            boolean verified=!stale&&passes>=2;
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified);out.put("verified",verified);out.put("executed",evidence!=null?evidence.executed():true);out.put("executionUnknown",false);
            out.put("state",verified?"PUBLIC_RANGED_GETTERS_VERIFIED":stale?"STALE_TARGET":"VALUE_GETTERS_UNSTABLE");out.put("target",path);out.put("projectRootId",scope.root);out.put("context",scope.context);
            out.put("sourceBindingVerified",verified);out.put("mutationStateVerified",false);out.put("parameterIdentityVerified",false);out.put("atomic",false);
            out.put("getterPasses",passes);out.put("laterControllerTickReadback",verified);out.put("getterPassScope","distinct_later_controller_ticks");out.put("dispatchTick",startTick);out.put("sampleTicks",List.copyOf(laterTicks));
            out.put("initialSampleTick",initial.tick());out.put("initialSampleCountsAsLaterPass",false);out.put("interestProvenFromRegistration",true);out.put("observerRevisionCreated",false);
            Map<String,Object> data=null;
            if(verified){data=new LinkedHashMap<>();data.put("normalized",latest.normalized());data.put("raw",latest.raw());data.put("display",latest.display());data.put("subscribed",latest.subscribed());data.put("observedRevision",latest.valueRevision());data.put("valueObserverReady",latest.valueRevision()>0);data.put("displayObservedRevision",latest.displayRevision());data.put("displayObserverReady",latest.displayRevision()>0);data.put("readAt",latest.readAt());data.put("sampleTick",latest.tick());data.put("rawUnit",null);data.put("rawRangeKnown",false);data.put("normalizedSource","RangedValue.get");data.put("rawSource","RangedValue.getRaw");}
            out.put("data",data);out.put("verificationScope","actual_initialized_subscribed_ranged_getters_and_observed_source_binding_across_two_later_ticks");out.put("executionScope","requested_public_getters_only");
            if(evidence!=null){out.put("enteredApiCalls",evidence.entered);out.put("returnedApiCalls",evidence.returned);out.put("apiEffects",evidence.effects.stream().map(e->new LinkedHashMap<>(e)).toList());out.put("effectsTruncated",evidence.entered>CommandEvidence.MAX_EFFECTS);}
            if(!verified)out.put("error",Map.of("code",stale?"STALE_TARGET":"VALUE_GETTERS_UNSTABLE","message","Zwei getrennte spätere öffentliche Getterpässe oder die beobachtete Quellbindung wurden nicht bestätigt."));return out;
        }
    }
}
