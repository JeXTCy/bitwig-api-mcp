package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Native project-wide clearing, verified only through public project aggregate values. */
final class ProjectMix {
    record BindingIdentity(Object binding,String id) {}
    static String bindingId(Graph graph,String path,Object binding){BindingIdentity old=graph.projectMixBindingIdentities.get(path);if(old==null||old.binding()!=binding){old=new BindingIdentity(binding,UUID.randomUUID().toString());graph.projectMixBindingIdentities.put(path,old);}return old.id();}
    static final Map<String,String> VALUES=Map.of("unsolo","project.hasSoloedTracks","unmute","project.hasMutedTracks","unarm","project.hasArmedTracks");
    static final List<String> FLAGS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final List<String> PATHS=List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled","project.hasSoloedTracks","project.hasMutedTracks","project.hasArmedTracks");
    static Object read(CommandEvidence.Frame frame,String path,Object binding){
        if(binding instanceof StringValue value){frame.enter(path,"StringValue.get()");String result=value.get();frame.returned();return result;}
        if(binding instanceof BooleanValue value){frame.enter(path,"BooleanValue.get()");boolean result=value.get();frame.returned();return result;}
        throw new IllegalArgumentException("INVALID_PROJECT_MIX_BINDING");
    }
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame getters){
        Map<String,Object> references=new LinkedHashMap<>(),values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>();
        List<Object> context=new ArrayList<>(),anchor=new ArrayList<>();Object projectBinding=g.nodes.get("project");String receiver=bindingId(g,"project",projectBinding);context.add(List.of(g.projectMixSessionId,receiver));anchor.add(List.of(g.projectMixSessionId,receiver));
        for(String path:PATHS){Object binding=g.nodes.get(path);long revision=g.revisions.getOrDefault(path,0L);if(binding==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");if(revision<=0)throw new IllegalArgumentException("OBSERVATION_NOT_READY");references.put(path,binding);revisions.put(path,revision);}
        for(String path:PATHS){Object value=read(getters,path,references.get(path));values.put(path,value);List<Object> row=Arrays.asList(path,value,revisions.get(path),bindingId(g,path,references.get(path)));context.add(row);if(!VALUES.containsValue(path))anchor.add(row);}
        if(g.nodes.get("project")!=projectBinding)throw new IllegalArgumentException("STALE_TARGET");
        for(String path:PATHS)if(g.nodes.get(path)!=references.get(path)||!Objects.equals(g.revisions.get(path),revisions.get(path)))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(values.get(ProjectIdentity.ROOT+".exists"))||!Boolean.TRUE.equals(values.get("transport.exists"))||!(values.get("application.projectName") instanceof String project)||project.isBlank()||!(values.get(ProjectIdentity.ROOT+".channelId") instanceof String root)||root.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        for(String path:PATHS)if(!path.equals("application.projectName")&&!path.endsWith("channelId")&&!(values.get(path) instanceof Boolean))throw new IllegalArgumentException("OBSERVATION_NOT_READY");
        values.put("context",g.json.toJson(context));values.put("scopeAnchor",g.json.toJson(anchor));values.put("observedRevisions",revisions);values.put("readAt",System.currentTimeMillis());return values;
    }
    static void stopped(Map<String,Object> values){for(String path:FLAGS)if(!Boolean.FALSE.equals(values.get(path)))throw new IllegalArgumentException("TRANSPORT_WRITE_ACTIVE");}
    static long revision(Map<String,Object> values,String path){return ((Number)((Map<?,?>)values.get("observedRevisions")).get(path)).longValue();}
    static final class Operation {
        final Graph graph;final String action,target;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());
        final Map<String,Object> bindings=new LinkedHashMap<>();final long startTick;long lastTick;int passes;
        Project project;Map<String,Object> before,actual;Object previous;boolean done,dry,verified,noOp;String failure;
        Operation(Graph g,JsonObject request,long tick){
            graph=g;action=Extension.str(request,"action","");target=VALUES.getOrDefault(action,"project");startTick=lastTick=tick;mutation=g.evidence==null?new CommandEvidence.Frame(request):g.evidence;
            try{
                if(!action.equals("state")&&!VALUES.containsKey(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                Object binding=g.nodes.get("project");if(!(binding instanceof Project))throw new IllegalArgumentException("INVALID_PROJECT_MIX_BINDING");project=(Project)binding;
                for(String path:PATHS)bindings.put(path,g.nodes.get(path));before=snapshot(g,getters);actual=before;
                if(!action.equals("state")){
                    if(!request.has("confirm")||!BrowserControls.bool(request,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
                    if(!request.has("acknowledgeProjectWideChange")||!BrowserControls.bool(request,"acknowledgeProjectWideChange"))throw new IllegalArgumentException("PROJECT_WIDE_ACK_REQUIRED");
                    if(!request.has("allowUnverifiedAudibleImpact")||!BrowserControls.bool(request,"allowUnverifiedAudibleImpact"))throw new IllegalArgumentException("AUDIBLE_IMPACT_ACK_REQUIRED");
                    if(!Objects.equals(before.get("context"),Extension.str(request,"context","")))throw new IllegalArgumentException("STALE_TARGET");stopped(before);
                    previous=before.get(target);if(!request.has("expectedCurrent")||!Objects.equals(previous,BrowserControls.bool(request,"expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    noOp=Boolean.FALSE.equals(previous);dry=request.has("dryRun")&&BrowserControls.bool(request,"dryRun");
                }
                actual=snapshot(g,getters);currentBindings();if(!Objects.equals(before.get("context"),actual.get("context")))throw new IllegalArgumentException("STALE_TARGET");
                if(action.equals("state")){passes=2;done=verified=true;return;}
                stopped(actual);if(dry){done=true;return;}
                if(!noOp){
                    Runnable call=switch(action){case "unsolo" -> project::unsoloAll;case "unmute" -> project::unmuteAll;case "unarm" -> project::unarmAll;default -> throw new IllegalArgumentException("INVALID_ARGUMENTS");};
                    CommandEvidence.dispatch(mutation,target,"Project."+(action.equals("unsolo")?"unsoloAll":action.equals("unmute")?"unmuteAll":"unarmAll")+"()",call);
                }
            }catch(Exception error){fail(error);}
        }
        void currentBindings(){if(graph.nodes.get("project")!=project)throw new IllegalArgumentException("STALE_TARGET");for(String path:PATHS)if(graph.nodes.get(path)!=bindings.get(path))throw new IllegalArgumentException("STALE_TARGET");}
        void fail(Exception error){done=true;verified=false;passes=0;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";}
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{
                currentBindings();actual=snapshot(graph,getters);currentBindings();if(!Objects.equals(before.get("scopeAnchor"),actual.get("scopeAnchor")))throw new IllegalArgumentException("STALE_TARGET");stopped(actual);
                for(String other:VALUES.values())if(!other.equals(target)&&(!Objects.equals(before.get(other),actual.get(other))||revision(before,other)!=revision(actual,other)))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                boolean match=Boolean.FALSE.equals(actual.get(target))&&(noOp||revision(actual,target)>revision(before,target));passes=match?passes+1:0;if(passes>=2){done=verified=true;}return done;
            }catch(Exception error){fail(error);return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("action",action);out.put("target",target);out.put("previous",previous);out.put("requested",action.equals("state")?null:false);out.put("before",before);out.put("actual",actual);
            out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?action.equals("state")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");
            out.put("noOp",noOp);out.put("getterPasses",passes);out.put("noAutomaticRetry",true);out.put("verificationScope",action.equals("state")?"two_same_thread_public_project_aggregate_samples":"public_project_aggregate_two_later_controller_ticks");out.put("operationScope","entire_project");out.put("executionScope","requested_project_mutation_only");out.put("projectWideMethodReturned",mutation.returned>0);out.put("individualTrackValuesVerified",false);out.put("audioVerified",false);out.put("undoVerified",false);out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!out.get("success").equals(true))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Projektweiter Mix-Zielzustand ist nicht bestätigt; API-Rückkehr und öffentliche Gesamtwerte getrennt prüfen.","solution","Frischen Projektstatus unabhängig lesen. Keine automatische Wiederholung oder Rückstellung; einzelne Trackwerte und Audiowirkung separat prüfen."));return out;
        }
    }
}
