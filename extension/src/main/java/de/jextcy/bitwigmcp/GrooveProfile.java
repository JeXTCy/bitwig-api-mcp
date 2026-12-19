package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** A bounded sequential profile edit. Each changed value is observed before the next setter. */
final class GrooveProfile {
    static final List<String> KEYS=List.of("enabled","shuffleAmount","shuffleRate","accentAmount","accentRate","accentPhase");
    static final List<String> GUARDS=List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    record Binding(Object object,String id) {}
    static String identity(Graph g,String key,Object value){Binding old=g.grooveProfileBindings.get(key);if(old==null||old.object()!=value){old=new Binding(value,UUID.randomUUID().toString());g.grooveProfileBindings.put(key,old);}return old.id();}
    static String path(String key){return "groove.get"+Character.toUpperCase(key.charAt(0))+key.substring(1);}
    static Parameter parameter(Groove groove,String key){return switch(key){case "enabled"->groove.getEnabled();case "shuffleAmount"->groove.getShuffleAmount();case "shuffleRate"->groove.getShuffleRate();case "accentAmount"->groove.getAccentAmount();case "accentRate"->groove.getAccentRate();case "accentPhase"->groove.getAccentPhase();default->throw new IllegalArgumentException("INVALID_ARGUMENTS");};}
    static double number(JsonElement value,String key){double n=ParameterReset.normalized(value);if(key.equals("enabled")&&n!=0&&n!=1)throw new IllegalArgumentException("INVALID_ARGUMENTS");return n==0?0:n;}
    static final class Sample {
        final Map<String,Object> guards=new LinkedHashMap<>();final Map<String,Double> profile=new LinkedHashMap<>();final Map<String,String> display=new LinkedHashMap<>();final Map<String,Long> revisions=new LinkedHashMap<>();
        final Map<String,Object> references=new LinkedHashMap<>();final Map<String,SettableRangedValue> receivers=new LinkedHashMap<>();final Set<String> numericGetterProofRequired=new LinkedHashSet<>();String context,anchor;
        Map<String,Object> data(){Map<String,Object> out=new LinkedHashMap<>(Map.of("context",context,"profile",profile,"display",display,"guards",guards,"observedRevisions",revisions,"units","normalized_0_to_1","rawRangeKnown",false,"rateMusicalMappingKnown",false));out.put("numericGetterProofRequired",List.copyOf(numericGetterProofRequired));out.put("observerRevisionCreated",false);return out;}
    }
    static long observed(Graph g,String path){long n=g.revisions.getOrDefault(path,0L);if(n<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");return n;}
    static Sample snapshot(Graph g,CommandEvidence.Frame getters){
        Sample s=new Sample();Object binding=g.nodes.get("groove");if(!(binding instanceof Groove groove))throw new IllegalArgumentException("GROOVE_BINDING_UNAVAILABLE");s.references.put("groove",groove);
        List<Object> context=new ArrayList<>(),anchor=new ArrayList<>();anchor.add(List.of(g.grooveProfileSessionId,identity(g,"groove",groove)));
        for(String p:GUARDS){Object value=g.nodes.get(p);if(value==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");s.references.put(p,value);s.revisions.put(p,observed(g,p));}
        for(String key:KEYS){String p=path(key);for(String suffix:List.of("",".value",".exists",".displayedValue")){Object ref=g.nodes.get(p+suffix);if(ref==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");s.references.put(p+suffix,ref);long revision=g.revisions.getOrDefault(p+suffix,0L);if(suffix.isEmpty()||suffix.equals(".value")){if(revision<0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");if(revision==0)s.numericGetterProofRequired.add(key);}else revision=observed(g,p+suffix);s.revisions.put(p+suffix,revision);}}
        for(String p:GUARDS){Object value=ProjectMix.read(getters,p,s.references.get(p));s.guards.put(p,value);anchor.add(Arrays.asList(p,value,s.revisions.get(p),identity(g,p,s.references.get(p))));}
        if(!Boolean.TRUE.equals(s.guards.get(ProjectIdentity.ROOT+".exists"))||!Boolean.TRUE.equals(s.guards.get("transport.exists"))||!(s.guards.get("application.projectName") instanceof String name)||name.isBlank()||!(s.guards.get(ProjectIdentity.ROOT+".channelId") instanceof String root)||root.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        for(String key:KEYS){
            String p=path(key);getters.enter(p,"Groove.get"+Character.toUpperCase(key.charAt(0))+key.substring(1)+"()");Parameter parameter=parameter(groove,key);getters.returned();if(parameter==null||parameter!=s.references.get(p))throw new IllegalArgumentException("STALE_TARGET");
            getters.enter(p,"ObjectProxy.exists()");BooleanValue existence=parameter.exists();getters.returned();if(existence!=s.references.get(p+".exists"))throw new IllegalArgumentException("STALE_TARGET");Object exists=ProjectMix.read(getters,p+".exists",existence);if(!Boolean.TRUE.equals(exists))throw new IllegalArgumentException("TARGET_NOT_FOUND");
            getters.enter(p,"Parameter.value()");SettableRangedValue value=parameter.value();getters.returned();if(value==null||value!=s.references.get(p+".value"))throw new IllegalArgumentException("STALE_TARGET");s.receivers.put(key,value);
            getters.enter(p,"RangedValue.get()");double n=value.get();getters.returned();if(!Double.isFinite(n)||n<0||n>1||key.equals("enabled")&&n!=0&&n!=1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");s.profile.put(key,n);
            getters.enter(p,"RangedValue.displayedValue()");StringValue shown=value.displayedValue();getters.returned();if(shown!=s.references.get(p+".displayedValue"))throw new IllegalArgumentException("STALE_TARGET");
            Object text=ProjectMix.read(getters,p+".displayedValue",shown);if(!(text instanceof String))throw new IllegalArgumentException("OBSERVATION_NOT_READY");s.display.put(key,(String)text);
            anchor.add(List.of(p,identity(g,p,parameter),identity(g,p+".value",value),identity(g,p+".displayedValue",shown),identity(g,p+".exists",s.references.get(p+".exists")),exists,s.revisions.get(p+".exists")));
            context.add(List.of(key,n,s.revisions.get(p),s.revisions.get(p+".value"),text,s.revisions.get(p+".displayedValue")));
        }
        for(var entry:s.references.entrySet())if(g.nodes.get(entry.getKey())!=entry.getValue())throw new IllegalArgumentException("STALE_TARGET");
        for(var entry:s.revisions.entrySet())if(!Objects.equals(g.revisions.get(entry.getKey()),entry.getValue()))throw new IllegalArgumentException("STALE_TARGET");
        s.anchor=g.json.toJson(anchor);context.add(anchor);s.context=g.json.toJson(context);return s;
    }
    static void stopped(Sample s){for(String p:ProjectMix.FLAGS)if(!Boolean.FALSE.equals(s.guards.get(p)))throw new IllegalArgumentException("TRANSPORT_WRITE_ACTIVE");}
    static boolean sameField(Sample a,Sample b,String key){String p=path(key);return Objects.equals(a.profile.get(key),b.profile.get(key))&&Objects.equals(a.display.get(key),b.display.get(key))&&Objects.equals(a.revisions.get(p),b.revisions.get(p))&&Objects.equals(a.revisions.get(p+".value"),b.revisions.get(p+".value"))&&Objects.equals(a.revisions.get(p+".displayedValue"),b.revisions.get(p+".displayedValue"));}
    static final class Operation {
        final Graph g;final String action;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());final Map<String,Double> changes=new LinkedHashMap<>();final List<String> queue=new ArrayList<>(),completed=new ArrayList<>();
        Sample before,baseline,actual;String current,lastDisplay,failure;long lastTick;int passes,index;boolean done,verified,dry,noOp,waitingNumericPreflight;double tolerance;
        final Map<String,RangedGetterState.Operation> numericPreflight=new LinkedHashMap<>();
        final Map<String,Object> numericGetterProofs=new LinkedHashMap<>();
        Operation(Graph graph,JsonObject r,long tick){g=graph;action=Extension.str(r,"action","");lastTick=tick;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                if(!Set.of("state","apply").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");before=baseline=actual=snapshot(g,getters);
                if(action.equals("apply")){
                    if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");if(!r.has("acknowledgeProjectWideChange")||!BrowserControls.bool(r,"acknowledgeProjectWideChange"))throw new IllegalArgumentException("PROJECT_WIDE_ACK_REQUIRED");
                    if(!Objects.equals(before.context,Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");stopped(before);
                    if(!r.has("expectedCurrent")||!r.get("expectedCurrent").isJsonObject()||!r.getAsJsonObject("expectedCurrent").keySet().equals(new HashSet<>(KEYS)))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                    for(String key:KEYS)if(Double.compare(before.profile.get(key),number(r.getAsJsonObject("expectedCurrent").get(key),key))!=0)throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    if(!r.has("changes")||!r.get("changes").isJsonObject()||r.getAsJsonObject("changes").size()==0||!KEYS.containsAll(r.getAsJsonObject("changes").keySet()))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                    for(String key:KEYS)if(r.getAsJsonObject("changes").has(key))changes.put(key,number(r.getAsJsonObject("changes").get(key),key));
                    List<String> order=new ArrayList<>(KEYS);order.remove("enabled");if(changes.getOrDefault("enabled",before.profile.get("enabled"))==0)order.addFirst("enabled");else order.addLast("enabled");
                    for(String key:order)if(changes.containsKey(key)&&Double.compare(changes.get(key),before.profile.get(key))!=0)queue.add(key);
                    dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");noOp=queue.isEmpty();
                }
                actual=snapshot(g,getters);if(!Objects.equals(before.context,actual.context))throw new IllegalArgumentException("STALE_TARGET");
                if(!before.numericGetterProofRequired.isEmpty()){
                    for(String key:before.numericGetterProofRequired){JsonObject q=new JsonObject();q.addProperty("path",path(key)+".value");numericPreflight.put(key,new RangedGetterState.Operation(g,q,tick,getters));}
                    waitingNumericPreflight=true;return;
                }
                ready(tick);
            }catch(Exception error){fail(error);}
        }
        void ready(long tick){
            if(action.equals("state")){done=verified=true;passes=2;return;}stopped(actual);if(dry){done=true;return;}if(!noOp)dispatch(tick);
        }
        void dispatch(long tick){
            Sample check=snapshot(g,getters);if(!baseline.context.equals(check.context))throw new IllegalArgumentException("CONCURRENT_CHANGE");stopped(check);actual=check;current=queue.get(index);passes=0;lastDisplay=null;lastTick=tick;
            double delta=Math.abs(changes.get(current)-baseline.profile.get(current));tolerance=Math.min(1e-6,delta/4);SettableRangedValue receiver=check.receivers.get(current);
            CommandEvidence.dispatch(mutation,path(current),"SettableRangedValue.setImmediately(double)",()->receiver.setImmediately(changes.get(current)));
        }
        void fail(Exception error){done=true;verified=false;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";}
        boolean advance(long tick){
            if(done)return true;if(tick<=lastTick)return false;lastTick=tick;
            try{
                if(waitingNumericPreflight){
                    boolean complete=true;for(var e:numericPreflight.entrySet()){RangedGetterState.Operation proof=e.getValue();if(proof.passes<2&&!proof.advance(tick))complete=false;Map<String,Object> result=proof.result();if(proof.stale)throw new IllegalArgumentException("STALE_TARGET");numericGetterProofs.put(e.getKey(),result);}
                    if(!complete)return false;
                    actual=snapshot(g,getters);if(!before.context.equals(actual.context))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    for(var e:numericPreflight.entrySet()){var proof=e.getValue();if(proof.passes<2||Double.compare(proof.latest.normalized(),actual.profile.get(e.getKey()))!=0||!proof.latest.display().equals(actual.display.get(e.getKey())))throw new IllegalArgumentException("READBACK_MISMATCH");}
                    waitingNumericPreflight=false;ready(tick);return done;
                }
                actual=snapshot(g,getters);if(!baseline.anchor.equals(actual.anchor))throw new IllegalArgumentException("STALE_TARGET");stopped(actual);
                if(noOp){if(!baseline.context.equals(actual.context))throw new IllegalArgumentException("CONCURRENT_CHANGE");if(++passes>=2)done=verified=true;return done;}
                for(String key:KEYS)if(!key.equals(current)&&!sameField(baseline,actual,key))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                String p=path(current),display=actual.display.get(current);boolean match=Math.abs(actual.profile.get(current)-changes.get(current))<=tolerance&&actual.revisions.get(p)>baseline.revisions.get(p)&&actual.revisions.get(p+".value")>baseline.revisions.get(p+".value");
                if(!Objects.equals(display,baseline.display.get(current)))match&=actual.revisions.get(p+".displayedValue")>baseline.revisions.get(p+".displayedValue");
                boolean stable=lastDisplay==null||Objects.equals(display,lastDisplay);lastDisplay=display;passes=match&&stable?passes+1:0;
                if(passes>=2){completed.add(current);baseline=actual;if(++index==queue.size()){done=verified=true;}else dispatch(tick);}return done;
            }catch(Exception error){fail(error);return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("action",action);out.put("before",before==null?null:before.data());out.put("actual",actual==null?null:actual.data());out.put("requested",changes);out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");
            out.put("plannedOrder",queue);out.put("completedFields",new ArrayList<>(completed));out.put("currentField",current);out.put("noOp",noOp);out.put("getterPasses",passes);out.put("atomic",false);out.put("partialChangesPossible",mutation.entered>0&&!verified);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("audioVerified",false);out.put("clipGrooveAssignmentVerified",false);out.put("undoVerified",false);out.put("operationScope","entire_project_groove");out.put("verificationScope",action.equals("state")?"two_same_thread_public_groove_samples":"each_changed_normalized_value_two_later_ticks_with_observer_echo");out.put("executionScope","requested_groove_setters_only");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            out.put("numericGetterPreflight",new LinkedHashMap<>(numericGetterProofs));out.put("numericGetterPreflightPending",waitingNumericPreflight);out.put("observerRevisionCreated",false);
            if(!numericPreflight.isEmpty())out.put("verificationScope",action.equals("state")?"public_groove_profile_with_subscribed_numeric_getters_across_two_later_ticks_without_invented_observer_revision":"subscribed_numeric_preflight_two_later_ticks_then_each_changed_value_two_later_ticks_with_new_observer_echo");
            if(!out.get("success").equals(true))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Groove-Profil nicht vollständig bestätigt; bereits zurückgekehrte Teiländerungen können bestehen bleiben.","solution","Frisches vollständiges Groove-Profil unabhängig lesen; kein automatischer Retry oder Rollback. Normalisierte Werte sind keine musikalische Rate oder hörbare Swing-Bestätigung."));return out;
        }
    }
}
