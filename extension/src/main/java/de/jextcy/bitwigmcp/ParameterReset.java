package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;

/** The real public reset. Origin and caller expectation never become an API default getter. */
final class ParameterReset {
    static final Set<String> GROOVE=Set.of("getEnabled","getShuffleAmount","getShuffleRate","getAccentAmount","getAccentRate","getAccentPhase");
    static double normalized(JsonElement e){double n=ValueIncrement.number(e);if(n<0||n>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return n;}
    static long revision(JsonElement e){double n=ValueIncrement.number(e);if(n<1||n!=Math.rint(n)||n>9007199254740991L)throw new IllegalArgumentException("INVALID_PARAMETER_REVISION");return (long)n;}
    static final class Snapshot {
        final Graph g;final String path,context;final ParameterAutomation.Snapshot owner;final Parameter parameter;final Object valueReceiver,projectOwner;final Map<String,Object> data;final boolean supported;final int controlIndex;
        Snapshot(Graph g,String path){
            this.g=g;this.path=path;owner=ParameterAutomation.snapshot(g,path);parameter=owner.parameter;valueReceiver=parameter.value();
            Object projectBinding=null;int index=-1;boolean known=owner.ownerKnown;
            if(path.startsWith("groove.")&&GROOVE.contains(path.substring(7))&&g.nodes.get("groove") instanceof Groove groove){
                Parameter actual=switch(path.substring(7)){case "getEnabled"->groove.getEnabled();case "getShuffleAmount"->groove.getShuffleAmount();case "getShuffleRate"->groove.getShuffleRate();case "getAccentAmount"->groove.getAccentAmount();case "getAccentRate"->groove.getAccentRate();case "getAccentPhase"->groove.getAccentPhase();default->null;};
                if(actual==parameter){known=true;projectBinding=groove;}
            }else if(path.matches("userControls\\.[0-9]+")&&g.nodes.get("userControls") instanceof UserControlBank bank){
                try{index=Integer.parseInt(path.substring(13));}catch(NumberFormatException e){throw new IllegalArgumentException("PARAMETER_SCOPE_UNAVAILABLE");}
                // Only already init-bound controls, never create more controls through a request.
                if(index>=0&&bank.getControl(index)==parameter){known=true;projectBinding=bank;}
            }
            projectOwner=projectBinding;controlIndex=index;supported=known&&owner.pageReady;
            Map<String,Object> v=g.value(path,"normalized");String display=(String)g.read(path+".displayedValue","normalized");
            long valueRevision=g.revisions.getOrDefault(path,0L),displayRevision=g.revisions.getOrDefault(path+".displayedValue",0L);
            if(!(v.get("normalized") instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()<0||n.doubleValue()>1||valueRevision<1||displayRevision<1)throw new IllegalArgumentException("PARAMETER_STATE_NOT_READY");
            context=g.json.toJson(List.of(g.parameterResetSessionId,owner.context,v.get("normalized"),valueRevision,display,displayRevision));
            data=new LinkedHashMap<>(owner.data);data.put("context",context);data.put("normalized",v.get("normalized"));data.put("raw",v.get("raw"));data.put("display",display);data.put("observedRevision",valueRevision);data.put("displayRevision",displayRevision);data.put("rawRangeKnown",false);data.put("unitKnown",false);data.put("defaultKnown",false);data.put("defaultValue",null);data.put("resetSupportedInBinding",supported);data.put("bindingSessionId",g.parameterResetSessionId);data.put("verificationScope","observed_parameter_value_and_registered_owner_binding");
            try{data.put("modulated",g.value(path+".modulatedValue","normalized"));data.put("modulatedValueKnown",true);}catch(IllegalArgumentException e){data.put("modulatedValueKnown",false);}
        }
        boolean current(){
            if(g.nodes.get(path)!=parameter||parameter.value()!=valueReceiver||!owner.current())return false;
            if(projectOwner instanceof Groove){if(g.nodes.get("groove")!=projectOwner)return false;return new Snapshot(g,path).projectOwner==projectOwner;}
            if(projectOwner instanceof UserControlBank b)return g.nodes.get("userControls")==projectOwner&&b.getControl(controlIndex)==parameter;
            return true;
        }
    }
    static Snapshot snapshot(Graph g,String path){return new Snapshot(g,path);}
    static final class Operation {
        final Graph g;final Snapshot before;final String path;final double previous,tolerance;final Double expected;final String expectedDisplay;final boolean dry;final long valueRevision,displayRevision;final LaterReadback readback;
        Double lastValue;String lastDisplay;boolean valueObserved;
        Operation(Graph g,JsonObject r,long tick){
            this.g=g;path=Extension.str(r,"path","");before=snapshot(g,path);previous=((Number)before.data.get("normalized")).doubleValue();tolerance=Extension.tolerance(r);
            if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            if(!before.context.equals(Extension.str(r,"context",""))||!Objects.equals(before.data.get("parameterName"),Extension.str(r,"expectedName","")))throw new IllegalArgumentException("STALE_TARGET");
            if(!r.has("expectedCurrent")||!Extension.equal(previous,normalized(r.get("expectedCurrent")),tolerance))throw new IllegalArgumentException("CONCURRENT_CHANGE");
            valueRevision=((Number)before.data.get("observedRevision")).longValue();displayRevision=((Number)before.data.get("displayRevision")).longValue();
            if(!r.has("expectedRevision")||revision(r.get("expectedRevision"))!=valueRevision)throw new IllegalArgumentException("CONCURRENT_CHANGE");
            expected=r.has("expectedAfter")?normalized(r.get("expectedAfter")):null;
            if(r.has("expectedDisplay")){JsonElement e=r.get("expectedDisplay");if(!e.isJsonPrimitive()||!e.getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_VALUE");expectedDisplay=e.getAsString();}else expectedDisplay=null;
            dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
            Extension.checkPreconditions(g,r.has("preconditions")?r.getAsJsonArray("preconditions"):new JsonArray());
            if(!before.supported)throw new IllegalArgumentException("PARAMETER_SCOPE_UNAVAILABLE");
            if(before.owner.active&&(!r.has("allowWhileActive")||!BrowserControls.bool(r,"allowWhileActive")))throw new IllegalArgumentException("ACTIVE_TRANSPORT_CONFIRM_REQUIRED");
            if(g.evidence!=null){g.evidence.previous(previous);g.evidence.requested=expected;}
            readback=new LaterReadback(g,tick,before::current,this::observe);
            if(!readback.scopeCurrent()||!before.context.equals(snapshot(g,path).context))throw new IllegalArgumentException("STALE_TARGET");
            if(!dry)CommandEvidence.dispatch(g.evidence,path,"Parameter.reset()",before.parameter::reset);
        }
        boolean observe(){
            Object read=g.read(path,"normalized"),shown=g.read(path+".displayedValue","normalized");
            if(!(read instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()<0||n.doubleValue()>1||!(shown instanceof String text))return false;
            double actual=n.doubleValue();boolean stable=lastValue==null||Extension.equal(lastValue,actual,tolerance)&&Objects.equals(lastDisplay,text);
            lastValue=actual;lastDisplay=text;
            boolean revisionReady=Extension.equal(actual,previous,tolerance)||g.revisions.getOrDefault(path,0L)>valueRevision;
            if(!Objects.equals(text,before.data.get("display")))revisionReady&=g.revisions.getOrDefault(path+".displayedValue",0L)>displayRevision;
            valueObserved=stable&&revisionReady;
            return valueObserved&&(expected==null||Extension.equal(actual,expected,tolerance))&&(expectedDisplay==null||Objects.equals(expectedDisplay,text));
        }
        boolean advance(long tick){return dry||readback.advance(tick);}
        Map<String,Object> result(){
            Map<String,Object> actual=g.value(path,"normalized");g.read(path+".displayedValue","normalized");
            boolean observed=!dry&&readback.verified();boolean verified=observed&&expected!=null&&Extension.equal(actual.get("normalized"),expected,tolerance)&&(expectedDisplay==null||Objects.equals(actual.get("display"),expectedDisplay));
            String state=dry?"DRY_RUN":verified?"TARGET_STATE_VERIFIED":observed?"RESET_VALUE_OBSERVED_DEFAULT_UNPROVEN":readback.state(false);
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",!dry);out.put("state",state);out.put("target",path);out.put("parameterName",before.data.get("parameterName"));out.put("previous",previous);out.put("requested",expected);out.put("actual",actual);out.put("context",before.context);out.put("getterPasses",readback.passes);out.put("valueReadbackVerified",observed);out.put("expectedValueProvided",expected!=null);out.put("expectedValueSource",expected==null?"UNKNOWN":"CALLER_EXPECTATION");out.put("defaultKnown",false);out.put("defaultValue",null);out.put("defaultIdentityVerified",false);out.put("parameterIdentityVerified",false);out.put("automationPointsVerified",false);out.put("apiCall","Parameter.reset()");out.put("noAutomaticRetry",true);out.put("verificationScope","public_reset_call_and_caller_expected_normalized_value");
            if(!dry&&!verified)out.put("error",Map.of("code",state,"message",observed?"Reset ausgeführt und Wert rückgelesen; ein bestätigbarer Soll-/Defaultwert fehlt.":"Parameterwert oder gebundener Scope bestätigt die Reset-Anfrage nicht.","solution","Aktuellen Wert und Kontext unabhängig lesen; keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
