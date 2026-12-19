package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Explicit initialized Send.value setter; numeric callbacks are not invented. */
final class SendValueState {
    static String text(JsonObject r,String key,int max){
        JsonElement e=r.get(key);if(e==null||!e.isJsonPrimitive()||!e.getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        String s=e.getAsString();if(s.isBlank()||s.length()>max)throw new IllegalArgumentException("INVALID_ARGUMENTS");return s;
    }
    static double number(JsonObject r,String key){double n=ValueIncrement.number(r.get(key));if(n<0||n>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return n;}
    static final class Operation {
        final Graph g;final String ownerPath,channelId,path,sendName,rootId,context;final int index,offset,count;final long offsetRevision,countRevision;
        final Channel channel;final SendBank bank;final Send send;final SettableRangedValue value;final SettableBooleanValue enabled;final CommandEvidence.Frame mutationEvidence,getterEvidence;
        final double expectedCurrent,requested,tolerance;final boolean dryRun,allowWhileActive;
        final RangedGetterState.Sample before;final RangedGetterState.Operation after;
        boolean stale;
        Operation(Graph graph,JsonObject r,long tick,String instance){
            g=graph;mutationEvidence=g.evidence;
            if(!r.has("confirm")||!r.get("confirm").isJsonPrimitive()||!r.get("confirm").getAsJsonPrimitive().isBoolean()||!r.get("confirm").getAsBoolean())throw new IllegalArgumentException("CONFIRM_REQUIRED");
            ownerPath=text(r,"path",1024);if(!ownerPath.matches("(?:tracks\\.[0-9]+|cursorTrack)"))throw new IllegalArgumentException("INVALID_CHANNEL_TARGET");
            channelId=text(r,"expectedChannelId",256);rootId=text(r,"expectedProjectRootId",256);context=text(r,"context",65536);sendName=text(r,"expectedSendName",1024);
            if(!text(r,"expectedExtensionInstanceId",256).equals(instance))throw new IllegalArgumentException("EXTENSION_INSTANCE_CHANGED");
            double sendIndex=ValueIncrement.number(r.get("sendIndex"));if(sendIndex<0||sendIndex!=Math.rint(sendIndex)||sendIndex>Integer.MAX_VALUE)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");index=(int)sendIndex;
            expectedCurrent=number(r,"expectedCurrent");requested=number(r,"value");tolerance=r.has("tolerance")?ValueIncrement.number(r.get("tolerance")):1e-6;if(tolerance<0||tolerance>0.01)throw new IllegalArgumentException("INVALID_TOLERANCE");
            for(String key:List.of("dryRun","allowWhileActive"))if(r.has(key)&&(!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isBoolean()))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            dryRun=Extension.flag(r,"dryRun");allowWhileActive=Extension.flag(r,"allowWhileActive");
            if(!(g.require(ownerPath) instanceof Channel c)||!g.channelsWithSends.contains(c))throw new IllegalArgumentException("BINDING_NOT_CONFIGURED");channel=c;
            if(!(g.require(ownerPath+".sendBank") instanceof SendBank b)||channel.sendBank()!=b)throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");bank=b;
            offset=integer(ownerPath+".sendBank.scrollPosition");count=integer(ownerPath+".sendBank.itemCount");offsetRevision=revision(ownerPath+".sendBank.scrollPosition");countRevision=revision(ownerPath+".sendBank.itemCount");
            int slot=index-offset;if(slot<0||slot>=bank.getSizeOfBank()||index>=count)throw new IllegalArgumentException("SEND_OUTSIDE_BOUND_WINDOW");
            path=ownerPath+".sends."+slot;if(!(g.require(path) instanceof Send s)||bank.getItemAt(slot)!=s)throw new IllegalArgumentException("SEND_BANK_BINDING_INVALID");send=s;value=send.value();
            if(value==null)throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
            // A level-only request must never implicitly activate a disabled send.
            // Enable is a separate explicit operation through configureSend.
            if(!(g.require(path+".isEnabled") instanceof SettableBooleanValue state)||send.isEnabled()!=state)throw new IllegalArgumentException("SEND_ENABLED_BINDING_INVALID");
            enabled=state;
            Object enabledBefore=read(path+".isEnabled");
            if(!(enabledBefore instanceof Boolean))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");
            if(!Boolean.TRUE.equals(enabledBefore))throw new IllegalArgumentException("SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE");
            JsonObject getterRequest=new JsonObject();getterRequest.addProperty("path",path);getterRequest.addProperty("op","rangedValue");getterEvidence=new CommandEvidence.Frame(getterRequest);
            guard();RangedGetterState.Operation prior=new RangedGetterState.Operation(g,getterRequest,tick,getterEvidence);before=prior.initial;
            if(!prior.scope.root.equals(rootId)||!prior.scope.context.equals(context))throw new IllegalArgumentException("STALE_TARGET");
            if(Double.compare(before.normalized(),expectedCurrent)!=0)throw new IllegalArgumentException("CONCURRENT_CHANGE");
            // All read/preflight effects live in a separate getter frame. The
            // mutation frame counts exactly the requested setter, including throws.
            guard();prior.check();
            if(dryRun){after=prior;return;}
            CommandEvidence.dispatch(mutationEvidence,path,"SettableRangedValue.setImmediately(double)",()->value.setImmediately(requested));
            guard();prior.check();after=new RangedGetterState.Operation(g,getterRequest,tick,getterEvidence);
        }
        long revision(String p){long v=g.revisions.getOrDefault(p,0L);if(v<1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");return v;}
        Object read(String p){revision(p);return g.read(p,"normalized");}
        int integer(String p){Object v=read(p);if(!(v instanceof Number n)||!Double.isFinite(n.doubleValue())||n.doubleValue()!=n.intValue()||n.intValue()<0)throw new IllegalArgumentException("SEND_BANK_SCOPE_INVALID");return n.intValue();}
        void guard(){
            if(!rootId.equals(NoteGridScopes.root(g))||!channelId.equals(read(ownerPath+".channelId"))||!Boolean.TRUE.equals(read(ownerPath+".exists"))||g.nodes.get(ownerPath)!=channel||!g.channelsWithSends.contains(channel)||g.nodes.get(ownerPath+".sendBank")!=bank||channel.sendBank()!=bank||!Boolean.TRUE.equals(read(ownerPath+".sendBank.exists")))throw new IllegalArgumentException("STALE_TARGET");
            if(integer(ownerPath+".sendBank.scrollPosition")!=offset||integer(ownerPath+".sendBank.itemCount")!=count||revision(ownerPath+".sendBank.scrollPosition")!=offsetRevision||revision(ownerPath+".sendBank.itemCount")!=countRevision||index-offset>=bank.getSizeOfBank()||g.nodes.get(path)!=send||bank.getItemAt(index-offset)!=send||send.value()!=value||!Boolean.TRUE.equals(read(path+".exists"))||!sendName.equals(read(path+".name")))throw new IllegalArgumentException("STALE_TARGET");
            if(g.nodes.get(path+".isEnabled")!=enabled||send.isEnabled()!=enabled||!Boolean.TRUE.equals(read(path+".isEnabled")))throw new IllegalArgumentException("SEND_ENABLED_STATE_CHANGED");
            boolean active=false;for(String p:List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled",path+".hasAutomation")){Object v=read(p);if(!(v instanceof Boolean b))throw new IllegalArgumentException("SEND_VALUE_NOT_READY");active|=b;}
            if(active&&!allowWhileActive)throw new IllegalArgumentException("ACTIVE_TRANSPORT_OR_AUTOMATION");
        }
        boolean advance(long tick){
            if(dryRun||stale)return true;
            try{guard();boolean done=after.advance(tick);stale|=after.stale;return done;}catch(IllegalArgumentException e){String code=e.getMessage();if(!Set.of("STALE_TARGET","ACTIVE_TRANSPORT_OR_AUTOMATION","SEND_ENABLED_STATE_CHANGED").contains(code))throw e;stale=true;return true;}
        }
        Map<String,Object> result(){
            if(!stale)try{guard();}catch(IllegalArgumentException e){stale=true;}
            Map<String,Object> getter=after.result();stale|=after.stale;boolean verified=!dryRun&&!stale&&Boolean.TRUE.equals(getter.get("verified"))&&Math.abs(after.latest.normalized()-requested)<=tolerance;
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified||dryRun&&!stale);out.put("verified",verified);out.put("executed",!dryRun);out.put("executionUnknown",false);out.put("state",dryRun?"DRY_RUN":verified?"SEND_VALUE_VERIFIED":stale?"STALE_TARGET":"SEND_VALUE_NOT_CONFIRMED");
            out.put("requiredEnabledBefore",true);out.put("enabledStateVerified",verified);out.put("implicitSendEnableAllowed",false);
            out.put("target",path);out.put("projectRootId",rootId);out.put("ownerChannelId",channelId);out.put("sendIndex",index);out.put("sendName",sendName);out.put("context",context);out.put("previous",before.normalized());out.put("requested",requested);out.put("actual",verified?after.latest.normalized():null);out.put("getter",getter);
            out.put("mutationStateVerified",verified);out.put("sourceBindingVerified",verified);out.put("destinationId",null);out.put("destinationIdentityVerified",false);out.put("atomic",false);out.put("observerRevisionCreated",false);out.put("noAutomaticRetry",!dryRun);out.put("setterEnteredApiCalls",mutationEvidence==null?dryRun?0:1:mutationEvidence.entered);out.put("setterReturnedApiCalls",mutationEvidence==null?dryRun?0:1:mutationEvidence.returned);out.put("getterEnteredApiCalls",getterEvidence.entered);out.put("getterReturnedApiCalls",getterEvidence.returned);out.put("verificationScope","initialized_send_value_expected_current_and_bound_owner_root_bank_with_two_later_tick_getter_readback");
            if(!verified&&!dryRun)out.put("error",Map.of("code",stale?"STALE_TARGET":"SEND_VALUE_NOT_CONFIRMED","message","Setter kehrte zurück; zwei spätere Getterpässe bestätigen Sollwert oder Zielbindung nicht. Nicht automatisch wiederholen."));return out;
        }
    }
}
