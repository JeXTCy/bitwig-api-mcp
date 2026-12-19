package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;

/** Bounded later-tick observations, without requiring a changing signal to become stable. */
final class ParameterModulationSamples {
    static final class Operation {
        final Graph graph;final String path;final Parameter parameter;final QueryResults.Scope owner;
        final StringValue name;final String parameterName;final long nameRevision,startTick;
        final int sampleCount;final CommandEvidence.Frame evidence;
        final RangedGetterState.Operation base,modulated;
        final Map<String,Object> initial;final List<Map<String,Object>> samples=new ArrayList<>();
        long lastTick;boolean stale;
        Operation(Graph g,JsonObject request,long tick){
            graph=g;evidence=g.evidence;
            if(!request.has("path")||!request.get("path").isJsonPrimitive()||!request.get("path").getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");
            path=request.get("path").getAsString();if(path.isBlank()||path.length()>1009)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            try{if(request.has("sampleCount")&&(!request.get("sampleCount").isJsonPrimitive()||!request.get("sampleCount").getAsJsonPrimitive().isNumber()))throw new IllegalArgumentException();sampleCount=request.has("sampleCount")?request.get("sampleCount").getAsBigDecimal().intValueExact():4;}catch(Exception error){throw new IllegalArgumentException("INVALID_ARGUMENTS");}
            if(sampleCount<2||sampleCount>32)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            if(!(g.require(path) instanceof Parameter p))throw new IllegalArgumentException("VALUE_NOT_PARAMETER");parameter=p;
            owner=new QueryResults.Scope(g,path);
            name=parameter.name();
            if(name==null||g.nodes.get(path+".name")!=name||!g.interestedValues.contains(name)||g.revisions.getOrDefault(path+".name",0L)<=0)throw new IllegalArgumentException("PARAMETER_NAME_NOT_OBSERVED");
            nameRevision=g.revisions.get(path+".name");parameterName=name.get();
            if(parameterName==null||parameterName.isBlank()||!name.isSubscribed())throw new IllegalArgumentException("PARAMETER_NAME_NOT_OBSERVED");
            if(g.nodes.get(path+".value")!=parameter.value()||g.nodes.get(path+".modulatedValue")!=parameter.modulatedValue())throw new IllegalArgumentException("PARAMETER_VALUE_BINDING_UNAVAILABLE");
            startTick=lastTick=tick;check();
            base=new RangedGetterState.Operation(g,valueRequest(path+".value"),tick,evidence);
            modulated=new RangedGetterState.Operation(g,valueRequest(path+".modulatedValue"),tick,evidence);
            check();initial=pair(base.initial,modulated.initial,tick);
        }
        static JsonObject valueRequest(String path){JsonObject q=new JsonObject();q.addProperty("path",path);return q;}
        void check(){
            try{
                owner.check();
                if(graph.require(path)!=parameter||parameter.name()!=name||graph.nodes.get(path+".name")!=name||!graph.interestedValues.contains(name)||!name.isSubscribed()||graph.revisions.getOrDefault(path+".name",0L)!=nameRevision||!parameterName.equals(name.get())||parameter.value()!=graph.nodes.get(path+".value")||parameter.modulatedValue()!=graph.nodes.get(path+".modulatedValue"))throw new IllegalArgumentException("STALE_TARGET");
                owner.check();
            }catch(IllegalArgumentException error){stale=true;throw new IllegalArgumentException("STALE_TARGET");}
        }
        static Map<String,Object> value(RangedGetterState.Sample sample){
            Map<String,Object> out=new LinkedHashMap<>();out.put("normalized",sample.normalized());out.put("raw",sample.raw());out.put("display",sample.display());out.put("subscribed",sample.subscribed());out.put("observedRevision",sample.valueRevision());out.put("valueObserverReady",sample.valueRevision()>0);out.put("displayObservedRevision",sample.displayRevision());out.put("displayObserverReady",sample.displayRevision()>0);out.put("readAt",sample.readAt());out.put("rawUnit",null);out.put("rawRangeKnown",false);return out;
        }
        static Map<String,Object> pair(RangedGetterState.Sample base,RangedGetterState.Sample modulated,long tick){
            return Map.of("sampleTick",tick,"base",value(base),"modulated",value(modulated),"observedNormalizedDifference",modulated.normalized()-base.normalized(),"pairAtomic",false);
        }
        boolean advance(long tick){
            if(stale||samples.size()>=sampleCount)return true;
            if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{check();var b=base.capture(tick);var m=modulated.capture(tick);check();samples.add(pair(b,m,tick));return samples.size()>=sampleCount;}
            catch(IllegalArgumentException error){if(!"STALE_TARGET".equals(error.getMessage()))throw error;stale=true;return true;}
        }
        Map<String,Object> result(){
            if(!stale)try{check();base.check();modulated.check();}catch(IllegalArgumentException error){if(!"STALE_TARGET".equals(error.getMessage()))throw error;stale=true;}
            boolean verified=!stale&&samples.size()==sampleCount;
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified);out.put("verified",verified);out.put("executed",evidence==null?true:evidence.executed());out.put("executionUnknown",false);out.put("state",verified?"PARAMETER_MODULATION_SAMPLES_VERIFIED":stale?"STALE_TARGET":"MODULATION_SAMPLES_INCOMPLETE");out.put("target",path);out.put("projectRootId",owner.root);out.put("context",owner.context);out.put("requestedSamples",sampleCount);out.put("completedSamples",samples.size());out.put("dispatchTick",startTick);out.put("sampleTicks",samples.stream().map(s->s.get("sampleTick")).toList());out.put("initialSampleCountsAsLaterPass",false);out.put("sourceBindingVerified",verified);out.put("laterControllerTickReadback",verified);out.put("stableValuesRequired",false);out.put("interestProvenFromRegistration",true);out.put("observerRevisionCreated",false);out.put("parameterIdentityVerified",false);out.put("mutationStateVerified",false);out.put("modulationRoutingVerified",false);out.put("modulationSourcesVerified",false);out.put("modulationDepthVerified",false);out.put("atomic",false);out.put("samplingFrequencyKnown",false);out.put("fullSignalCaptureVerified",false);out.put("executionScope","requested_public_ranged_getters_only");out.put("verificationScope","initialized_subscribed_base_and_modulated_getter_observations_on_distinct_later_controller_ticks_with_observed_binding_guards");
            out.put("data",verified?Map.of("parameterPath",path,"parameterName",parameterName,"initialSample",initial,"samples",List.copyOf(samples),"normalizedDifferenceMeaning","observed_sequential_value_difference_only"):null);
            if(evidence!=null){out.put("enteredApiCalls",evidence.entered);out.put("returnedApiCalls",evidence.returned);out.put("apiEffects",evidence.effects.stream().map(e->new LinkedHashMap<>(e)).toList());out.put("effectsTruncated",evidence.entered>CommandEvidence.MAX_EFFECTS);}
            if(!verified)out.put("error",Map.of("code",stale?"STALE_TARGET":"MODULATION_SAMPLES_INCOMPLETE","message","Die angeforderte spätere Messreihe oder ihre beobachtete Parameterbindung wurde nicht vollständig bestätigt."));return out;
        }
    }
}
