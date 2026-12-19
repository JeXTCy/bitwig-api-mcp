package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** One native capture attempt; observed slot metadata never proves copied MIDI/audio. */
final class SceneCapture {
    static final Set<String> INPUT=Set.of("op","id","deadline","confirm","acknowledgeBitwigChoosesDestination","acknowledgeCaptureNoRollback","acknowledgeContentUnverified","context","expectedDestinationSceneIndex","dryRun");
    static final Set<String> FAILURES=Set.of("INVALID_ARGUMENTS","CONFIRM_REQUIRED","CAPTURE_ACKNOWLEDGEMENTS_REQUIRED","CAPTURE_WRITES_UNCERTAIN","CAPTURE_CONTEXT_CONSUMED","CAPTURE_CONTEXT_BUDGET_EXHAUSTED","STALE_TARGET","CAPTURE_FULL_WINDOW_REQUIRED","CAPTURE_IDLE_SOURCE","CAPTURE_RECORDING_OR_QUEUE_ACTIVE","CAPTURE_GROUP_PROJECTION_UNSUPPORTED","CAPTURE_SOURCE_AMBIGUOUS","CAPTURE_DESTINATION_AMBIGUOUS","CAPTURE_DESTINATION_MISMATCH","CAPTURE_WINDOW_CAPACITY_EXCEEDED","CAPTURE_MATRIX_INCOMPLETE","CAPTURE_SCOPE_CHANGED","CAPTURE_CONTENT_UNVERIFIED","CAPTURE_READBACK_UNCONFIRMED");
    static boolean literal(JsonObject r,String key){return r.has(key)&&r.get(key).isJsonPrimitive()&&r.getAsJsonPrimitive(key).isBoolean()&&r.get(key).getAsBoolean();}
    static void need(boolean ok,String code){if(!ok)throw new IllegalArgumentException(code);}
    static Map<String,JsonArray> rows(Map<String,Object> frame){Map<String,JsonArray> out=new LinkedHashMap<>();for(JsonElement row:JsonParser.parseString((String)frame.get("guardFrameContext")).getAsJsonArray()){JsonArray a=row.getAsJsonArray();if(!a.get(0).getAsString().equals("receiver"))out.put(a.get(0).getAsString(),a);}return out;}
    static Object raw(Map<String,JsonArray> rows,String p){JsonElement e=rows.get(p).get(1);return e.getAsJsonPrimitive().isBoolean()?e.getAsBoolean():e.getAsJsonPrimitive().isNumber()?e.getAsInt():e.getAsString();}
    static int number(Map<String,JsonArray> r,String p){return (Integer)raw(r,p);}
    static boolean flag(Map<String,JsonArray> r,String p){return (Boolean)raw(r,p);}
    static long revision(Map<String,JsonArray> r,String p){return r.get(p).get(2).getAsLong();}
    static final class Operation {
        final Graph g;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());final long startTick;
        Map<String,Object> before,actual,plan;Map<String,JsonArray> initial;final Set<String> allowed=new HashSet<>();final Map<Integer,String> sourceNames=new LinkedHashMap<>();
        String context,failure,lastContext;int destination,sceneCount,trackCount,passes;long lastTick;boolean dry,done,consumed,matrixVerified,append;
        Operation(Graph graph,JsonObject r,long tick){g=graph;mutation=g.evidence;startTick=lastTick=tick;
            try{
                need(r.entrySet().stream().allMatch(e->INPUT.contains(e.getKey())),"INVALID_ARGUMENTS");
                if(r.has("dryRun"))need(r.get("dryRun").isJsonPrimitive()&&r.getAsJsonPrimitive("dryRun").isBoolean(),"INVALID_ARGUMENTS");dry=literal(r,"dryRun");
                need(literal(r,"confirm"),"CONFIRM_REQUIRED");for(String key:List.of("acknowledgeBitwigChoosesDestination","acknowledgeCaptureNoRollback","acknowledgeContentUnverified"))need(literal(r,key),"CAPTURE_ACKNOWLEDGEMENTS_REQUIRED");
                need(r.has("context")&&r.get("context").isJsonPrimitive()&&r.getAsJsonPrimitive("context").isString(),"INVALID_ARGUMENTS");context=r.get("context").getAsString();need(context.matches("[a-f0-9]{64}"),"INVALID_ARGUMENTS");
                need(r.has("expectedDestinationSceneIndex")&&r.get("expectedDestinationSceneIndex").isJsonPrimitive()&&r.getAsJsonPrimitive("expectedDestinationSceneIndex").isNumber()&&r.get("expectedDestinationSceneIndex").getAsString().matches("[0-9]+"),"INVALID_ARGUMENTS");java.math.BigInteger index=r.get("expectedDestinationSceneIndex").getAsBigInteger();need(index.signum()>=0&&index.compareTo(java.math.BigInteger.valueOf(16))<0,"INVALID_ARGUMENTS");destination=index.intValue();
                need(!g.sceneCaptureWritesUncertain,"CAPTURE_WRITES_UNCERTAIN");need(!g.sceneCaptureUsedContexts.contains(context),"CAPTURE_CONTEXT_CONSUMED");need(g.sceneCaptureUsedContexts.size()<64,"CAPTURE_CONTEXT_BUDGET_EXHAUSTED");
                before=LauncherActivity.snapshot(g,getters);need(context.equals(before.get("context")),"STALE_TARGET");initial=rows(before);preflight();
                actual=LauncherActivity.snapshot(g,getters);need(context.equals(actual.get("context")),"STALE_TARGET");
                if(dry){done=true;return;}
                // Consume before dispatch, even if the void API throws or never produces observer echoes.
                g.sceneCaptureUsedContexts.add(context);consumed=true;g.trackNoteBindingInvalidated=true;
                CommandEvidence.dispatch(mutation,"project","Project.createSceneFromPlayingLauncherClips()",((Project)LauncherActivity.require(g).objects().get("project"))::createSceneFromPlayingLauncherClips);
            }catch(Exception error){fail(error);done=true;}
        }
        void preflight(){
            need(Boolean.TRUE.equals(before.get("allDeclaredTracksAndScenesInWindow")),"CAPTURE_FULL_WINDOW_REQUIRED");sceneCount=(Integer)before.get("sceneCount");trackCount=(Integer)before.get("trackCount");
            need(flag(initial,"transport.isPlaying")&&trackCount>0&&sceneCount>0,"CAPTURE_IDLE_SOURCE");
            need(!flag(initial,"transport.isArrangerRecordEnabled")&&!flag(initial,"transport.isArrangerAutomationWriteEnabled")&&!flag(initial,"transport.isClipLauncherAutomationWriteEnabled")&&((List<?>)before.get("queuedSlots")).isEmpty()&&((List<?>)before.get("recordingSlots")).isEmpty(),"CAPTURE_RECORDING_OR_QUEUE_ACTIVE");
            need(Boolean.TRUE.equals(before.get("atMostOnePlayingSlotPerVisibleTrack")),"CAPTURE_SOURCE_AMBIGUOUS");List<Integer> empty=new ArrayList<>();
            for(int t=0;t<trackCount;t++){String p="tracks."+t;need(!flag(initial,p+".isGroup"),"CAPTURE_GROUP_PROJECTION_UNSUPPORTED");boolean bank=flag(initial,p+".clipLauncherSlotBank.exists");
                for(int s=0;s<sceneCount;s++){String q=p+".clips."+s;need(flag(initial,q+".exists")==bank,"CAPTURE_MATRIX_INCOMPLETE");if(flag(initial,q+".isPlaying")){need(flag(initial,q+".hasContent"),"CAPTURE_MATRIX_INCOMPLETE");sourceNames.put(t,(String)raw(initial,q+".name"));}}
            }
            need(!sourceNames.isEmpty(),"CAPTURE_IDLE_SOURCE");
            for(int s=0;s<sceneCount;s++){int clips=0;for(int t=0;t<trackCount;t++)if(flag(initial,"tracks."+t+".clips."+s+".hasContent"))clips++;need(clips==number(initial,"scenes."+s+".clipCount"),"CAPTURE_MATRIX_INCOMPLETE");if(clips==0)empty.add(s);}
            need(empty.size()<=1,"CAPTURE_DESTINATION_AMBIGUOUS");append=empty.isEmpty();need(!append||sceneCount<16,"CAPTURE_WINDOW_CAPACITY_EXCEEDED");need(destination==(append?sceneCount:empty.getFirst()),"CAPTURE_DESTINATION_MISMATCH");
            for(String key:LauncherActivity.SCENE_FIELDS)allowed.add("scenes."+destination+"."+key);
            for(int t=0;t<trackCount;t++)if(flag(initial,"tracks."+t+".clipLauncherSlotBank.exists")){for(String key:List.of("exists","sceneIndex","name","hasContent"))allowed.add("tracks."+t+".clips."+destination+"."+key);if(append)allowed.add("tracks."+t+".clipLauncherSlotBank.itemCount");}
            if(append)allowed.add("scenes.itemCount");
            plan=new LinkedHashMap<>();plan.put("expectedDestinationSceneIndex",destination);plan.put("expectedMode",append?"new_scene_at_expected_index":"reuse_single_observed_empty_scene");plan.put("playingTrackNames",Map.copyOf(sourceNames));plan.put("sourceSlots",before.get("playingSlots"));plan.put("destinationChosenByBitwig",true);plan.put("destinationGuaranteedByApi",false);plan.put("copiedContentVerifiable",false);
        }
        boolean unchanged(String path,JsonArray first){
            var b=LauncherActivity.require(g);var o=b.observations.get(path);if(o==null)return false;
            long oldRevision=first.get(2).getAsLong(),oldEpoch=first.get(4).getAsLong(),oldChange=first.get(5).getAsLong(),revision=g.revisions.getOrDefault(path,0L);
            // Real repeated callbacks may refresh rows invalidated by an appended scene's count.
            // A value change (including ABA), a missing own callback, or a forged Graph-only bump still fails.
            return o.epoch>=oldEpoch&&revision>=oldRevision&&o.epoch-oldEpoch==revision-oldRevision&&b.valueChangeEpochs.getOrDefault(path,0L)==oldChange&&Objects.equals(o.value,raw(initial,path));
        }
        void protect(){LauncherActivity.require(g);need(!g.eventObservationGap,"OBSERVATION_GAP");for(var e:initial.entrySet())if(!allowed.contains(e.getKey()))need(unchanged(e.getKey(),e.getValue()),"CAPTURE_SCOPE_CHANGED");}
        boolean matches(Map<String,JsonArray> r){
            if((Integer)actual.get("sceneCount")!=sceneCount+(append?1:0))return false;
            String scene="scenes."+destination;if(!flag(r,scene+".exists")||number(r,scene+".sceneIndex")!=destination||number(r,scene+".clipCount")!=sourceNames.size()||revision(r,scene+".clipCount")<=revision(initial,scene+".clipCount"))return false;
            if(append&&revision(r,"scenes.itemCount")<=revision(initial,"scenes.itemCount"))return false;
            for(int t=0;t<trackCount;t++){String p="tracks."+t,q=p+".clips."+destination;boolean bank=flag(r,p+".clipLauncherSlotBank.exists"),source=sourceNames.containsKey(t);if(flag(r,q+".exists")!=bank||flag(r,q+".hasContent")!=source)return false;if(bank&&number(r,q+".sceneIndex")!=destination)return false;
                if(source&&(!Objects.equals(raw(r,q+".name"),sourceNames.get(t))||revision(r,q+".hasContent")<=revision(initial,q+".hasContent")||revision(r,q+".name")<=revision(initial,q+".name")))return false;
                if(append&&bank&&(number(r,p+".clipLauncherSlotBank.itemCount")!=sceneCount+1||revision(r,p+".clipLauncherSlotBank.itemCount")<=revision(initial,p+".clipLauncherSlotBank.itemCount")))return false;
            }return true;
        }
        boolean advance(long tick){if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;
            try{protect();try{actual=LauncherActivity.snapshot(g,getters);}catch(Exception e){protect();String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];if(getters.executed()!=null&&Set.of("STALE_TARGET","INVALID_LAUNCHER_STATE","LAUNCHER_CALLBACK_NOT_FRESH","LAUNCHER_CALLBACK_MISMATCH").contains(code)){passes=0;lastContext=null;return false;}throw e;}protect();
                Map<String,JsonArray> current=rows(actual);for(var e:initial.entrySet())if(!allowed.contains(e.getKey())){JsonArray now=current.get(e.getKey());need(unchanged(e.getKey(),e.getValue())&&now!=null&&e.getValue().get(1).equals(now.get(1))&&e.getValue().get(3).equals(now.get(3)),"CAPTURE_SCOPE_CHANGED");}
                if(matches(current)){String c=(String)actual.get("context");passes=c.equals(lastContext)?passes+1:1;lastContext=c;}else{passes=0;lastContext=null;}
                if(passes>=2){matrixVerified=true;failure="CAPTURE_CONTENT_UNVERIFIED";done=true;}
            }catch(Exception error){fail(error);done=true;}return done;
        }
        void fail(Exception e){String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=mutation!=null&&mutation.executed()==null?"EXECUTION_UNKNOWN":getters.executed()==null?"GUARD_READ_UNKNOWN":FAILURES.contains(code)||LauncherActivity.FAILURES.contains(code)?code:"BITWIG_API_ERROR";if(consumed)g.sceneCaptureWritesUncertain=true;}
        Map<String,Object> result(){
            if(!done){failure="CAPTURE_READBACK_UNCONFIRMED";g.sceneCaptureWritesUncertain=consumed;done=true;}
            Map<String,Object> out=new LinkedHashMap<>();boolean validDry=dry&&failure==null;out.put("success",validDry);out.put("verified",false);out.put("executed",mutation==null?Boolean.FALSE:mutation.executed());out.put("executionUnknown",mutation!=null&&mutation.executed()==null);out.put("executionScope","scene_capture_mutation_only");out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",validDry?"DRY_RUN_VALIDATED":failure);out.put("before",before);out.put("actual",actual);out.put("plan",plan);out.put("sceneMatrixVerified",matrixVerified);out.put("getterPasses",passes);out.put("contextConsumed",consumed);out.put("captureWritesUncertain",g.sceneCaptureWritesUncertain);out.put("noAutomaticRetry",true);out.put("rollbackPerformed",false);out.put("clipContentVerified",false);out.put("persistentClipIdentityVerified",false);out.put("allProjectCaptureSourcesVerified",false);out.put("audioVerified",false);out.put("verificationScope","protected_owned_value_change_epochs_receiver_identity_and_graph_callback_delta_with_two_later_identical_scene_slot_metadata_frames_only");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!validDry)out.put("error",Map.of("code",failure,"message",matrixVerified?"Zielscene und Slotmetadaten bestätigt; kopierter MIDI-/Audioinhalt nicht verifiziert. Capture nicht wiederholen.":consumed?"Capture wurde höchstens einmal begonnen; Zielzustand nicht bestätigt. Weitere Capture-Aufrufe gesperrt; nicht automatisch wiederholen.":"Capture vor dem schreibenden API-Aufruf abgewiesen."));return out;
        }
    }
}
