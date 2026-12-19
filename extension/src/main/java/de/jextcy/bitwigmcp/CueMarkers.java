package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.util.*;

/** Observed indexed cue-marker window. No permanent marker UUID or structural edit proof. */
final class CueMarkers {
    static final String BANK="markers";
    static long rev(Graph g,String p){long n=g.revisions.getOrDefault(p,0L);if(n<1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");return n;}
    static int integer(Object v){if(!(v instanceof Number n)||n.doubleValue()!=n.intValue()||n.intValue()<0)throw new IllegalArgumentException("MARKER_SCOPE_INVALID");return n.intValue();}
    static String token(Graph g,Map<String,Object> state,String excluded,boolean scrolling){
        List<Object> parts=new ArrayList<>();parts.add(List.of("bindingSession",g.markerBindingSessionId));
        for(String p:List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists",BANK+".exists",BANK+".itemCount"))parts.add(List.of(p,g.read(p,"normalized"),rev(g,p)));
        parts.add(List.of("capacity",state.get("capacity")));
        if(!scrolling){parts.add(List.of(BANK+".scrollPosition",state.get("offset"),rev(g,BANK+".scrollPosition")));
            for(Object item:(List<?>)state.get("items")){Map<?,?> m=(Map<?,?>)item;String p=(String)m.get("handle");
                for(String field:List.of("exists","name","position")){if(!Boolean.TRUE.equals(m.get("exists"))&&!field.equals("exists"))continue;String key=p+"."+field;if(!key.equals(excluded))parts.add(List.of(key,m.get(field),rev(g,key)));}
            }
        }
        return g.json.toJson(parts);
    }
    static Map<String,Object> snapshot(Graph g){
        Map<String,Object> out=new LinkedHashMap<>(ProjectIdentity.snapshot(g));
        if(!(g.require(BANK) instanceof CueMarkerBank bank)||!Boolean.TRUE.equals(g.read(BANK+".exists","normalized")))throw new IllegalArgumentException("MARKER_BANK_NOT_READY");
        int capacity=bank.getCapacityOfBank(),count=integer(g.read(BANK+".itemCount","normalized")),offset=integer(g.read(BANK+".scrollPosition","normalized"));
        if(capacity<1||capacity>256)throw new IllegalArgumentException("MARKER_WINDOW_OUT_OF_RANGE");
        List<Object> items=new ArrayList<>();
        for(int slot=0;slot<capacity;slot++){String p=BANK+"."+slot;
            if(!(g.nodes.get(p) instanceof CueMarker))throw new IllegalArgumentException("MARKER_BINDING_MISSING");
            boolean exists=Boolean.TRUE.equals(g.read(p+".exists","normalized"));rev(g,p+".exists");
            long index=(long)offset+slot;boolean expected=index<count;
            if(exists!=expected)throw new IllegalArgumentException("MARKER_WINDOW_INCOMPLETE");
            Map<String,Object> item=new LinkedHashMap<>();item.put("handle",p);item.put("index",index);item.put("slot",slot);item.put("exists",exists);
            if(exists){Object name=g.read(p+".name","normalized"),position=g.read(p+".position","normalized");
                if(!(name instanceof String)||!(position instanceof Number n)||!Double.isFinite(n.doubleValue()))throw new IllegalArgumentException("MARKER_VALUE_NOT_READY");
                rev(g,p+".name");rev(g,p+".position");item.put("name",name);item.put("position",position);item.put("positionUnit","beats");}
            item.put("markerIdentityVerified",false);items.add(item);
        }
        out.put("capacity",capacity);out.put("totalCount",count);out.put("offset",offset);out.put("items",items);out.put("complete",offset==0&&count<=capacity);
        out.put("scopeAnchor",token(g,out,"",true));out.put("context",token(g,out,"",false));out.put("readAt",System.currentTimeMillis());
        out.put("bindingSessionId",g.markerBindingSessionId);out.put("markerIdentityVerified",false);out.put("atomic",false);return out;
    }
    static int index(JsonObject r){JsonElement v=r.get("index");if(v==null||!v.isJsonPrimitive()||!v.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");double n=v.getAsDouble();if(!Double.isFinite(n)||n!=Math.rint(n)||n<0||n>Integer.MAX_VALUE)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return (int)n;}
    static Object value(JsonObject r,String action){JsonElement v=r.get("value");if(v==null||!v.isJsonPrimitive())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        if(action.equals("rename")){if(!v.getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");return v.getAsString();}
        if(!v.getAsJsonPrimitive().isNumber()||!Double.isFinite(v.getAsDouble()))throw new IllegalArgumentException("INVALID_ARGUMENTS");return v.getAsDouble();
    }
    static final class Operation {
        final Graph g;final String action,path,anchor;final Map<String,Object> before;final Map<String,Object> bindings=new LinkedHashMap<>();
        final Object previous,requested;final long initialRevision,startTick;final int index;final boolean scroll;long lastTick;int passes;boolean done,verified,dry,dispatched,unknown,noOp;String failure,lastFrame;Map<String,Object> actual;
        Operation(Graph g,JsonObject r,long tick){
            this.g=g;startTick=lastTick=tick;action=Extension.str(r,"action","");scroll=action.equals("scroll");
            if(!Set.of("window","scroll","rename","position").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            before=snapshot(g);actual=before;
            if(action.equals("window")){index=-1;path=anchor="";previous=requested=null;initialRevision=0;
                actual=snapshot(g);if(!before.get("context").equals(actual.get("context")))throw new IllegalArgumentException("MARKER_WINDOW_INCOMPLETE");done=verified=true;return;}
            if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            if(!Objects.equals(before.get("context"),Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
            index=index(r);int count=(Integer)before.get("totalCount"),offset=(Integer)before.get("offset"),capacity=(Integer)before.get("capacity");
            if(index>=count)throw new IllegalArgumentException("MARKER_NOT_FOUND");
            if(scroll){path=BANK+".scrollPosition";previous=offset;requested=index;noOp=index>=offset&&(long)index< (long)offset+capacity;}
            else {int slot=index-offset;if(slot<0||slot>=capacity)throw new IllegalArgumentException("MARKER_NOT_IN_WINDOW");
                String parent=BANK+"."+slot;path=parent+(action.equals("rename")?".name":".position");
                if(!r.has("expectedName")||!r.get("expectedName").isJsonPrimitive()||!r.get("expectedName").getAsJsonPrimitive().isString()||!Objects.equals(r.get("expectedName").getAsString(),g.read(parent+".name","normalized")))throw new IllegalArgumentException("STALE_TARGET");
                previous=g.read(path,"normalized");requested=value(r,action);
                JsonElement expected=r.get("expectedCurrent");if(expected==null||!expected.isJsonPrimitive()||action.equals("rename")&&!expected.getAsJsonPrimitive().isString()||action.equals("position")&&!expected.getAsJsonPrimitive().isNumber()||!Extension.equal(Extension.plain(expected),previous,0))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                noOp=Extension.equal(previous,requested,0);SetValuePreflight.check(g,path,g.json.toJsonTree(requested),"normalized");
            }
            initialRevision=rev(g,path);anchor=token(g,before,path,scroll);dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
            if(g.evidence!=null){g.evidence.previous(previous);g.evidence.requested=requested;g.evidence.target=path;}
            bindings.put(BANK,g.nodes.get(BANK));for(Object item:(List<?>)before.get("items")){String p=(String)((Map<?,?>)item).get("handle");bindings.put(p,g.nodes.get(p));}if(!scroll)bindings.put(path,g.nodes.get(path));
            if(!before.get("context").equals(snapshot(g).get("context")))throw new IllegalArgumentException("STALE_TARGET");
            if(dry){done=true;return;}
            if(!noOp){try{dispatched=true;if(scroll)CommandEvidence.dispatch(g.evidence,BANK,"CueMarkerBank.scrollToMarker(int)",()->((CueMarkerBank)g.require(BANK)).scrollToMarker(index));else g.set(path,g.json.toJsonTree(requested),"normalized");}catch(Exception error){unknown=true;done=true;failure="EXECUTION_UNKNOWN";}}
        }
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{actual=snapshot(g);
                if(!anchor.equals(token(g,actual,path,scroll))||bindings.entrySet().stream().anyMatch(e->g.nodes.get(e.getKey())!=e.getValue())){failure="STALE_TARGET";done=true;return true;}
                int offset=(Integer)actual.get("offset"),capacity=(Integer)actual.get("capacity");
                boolean match=scroll?index>=offset&&(long)index<(long)offset+capacity:Extension.equal(g.read(path,"normalized"),requested,0);
                match=match&&(noOp||rev(g,path)>initialRevision);
                String frame=(String)actual.get("context");passes=match?(Objects.equals(frame,lastFrame)?passes+1:1):0;lastFrame=frame;
                if(passes>=2){done=verified=true;return true;}return false;
            }catch(Exception error){passes=0;lastFrame=null;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];if(Set.of("OBSERVATION_NOT_READY","MARKER_WINDOW_INCOMPLETE","MARKER_VALUE_NOT_READY").contains(code))return false;failure="MARKER_READBACK_UNAVAILABLE";done=true;return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",unknown?null:dispatched);out.put("executionUnknown",unknown);out.put("state",dry?"DRY_RUN":verified?action.equals("window")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure);
            out.put("action",action);out.put("target",path);out.put("index",index);out.put("previous",previous);out.put("requested",requested);out.put("actual",actual);out.put("context",before.get("context"));out.put("getterPasses",passes);out.put("markerIdentityVerified",false);out.put("atomic",false);out.put("noAutomaticRetry",true);out.put("verificationScope","indexed_cue_marker_window_and_public_values");
            if(!dry&&!verified)out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Marker-Fenster oder angeforderter öffentlicher Wert ist nicht bestätigt.","solution","Frisches Fenster lesen; keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
