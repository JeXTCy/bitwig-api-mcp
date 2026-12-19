package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;
import java.util.function.Supplier;
import java.util.function.Predicate;

/** Coherent current launcher window. Does not infer copied content or a capture destination. */
final class LauncherActivity {
    static final int TRACKS=16,SCENES=16;
    static final List<String> SLOT_FIELDS=List.of("exists","sceneIndex","name","hasContent","isPlaying","isPlaybackQueued","isRecording","isRecordingQueued","isStopQueued");
    static final List<String> TRACK_FIELDS=List.of("exists","channelId","name","isGroup");
    static final List<String> SCENE_FIELDS=List.of("exists","sceneIndex","name","clipCount");
    static final List<String> BANK_FIELDS=List.of("exists","itemCount","scrollPosition");
    static final List<String> GLOBAL=List.of("application.projectName",ProjectIdentity.ROOT+".exists",ProjectIdentity.ROOT+".channelId","transport.exists","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final Set<String> FAILURES=Set.of("LAUNCHER_ACTIVITY_BINDING_UNAVAILABLE","LAUNCHER_WINDOW_OUT_OF_RANGE","LAUNCHER_BINDING_MISMATCH","LAUNCHER_BANK_RESIZE_REQUIRES_RELOAD","LAUNCHER_CALLBACK_NOT_FRESH","LAUNCHER_CALLBACK_MISMATCH","LAUNCHER_ACTIVITY_READBACK_UNCONFIRMED","OBSERVATION_GAP","OBSERVATION_NOT_READY","STALE_TARGET","PROJECT_NOT_READY","INVALID_LAUNCHER_STATE","INVALID_ARGUMENTS");
    static final class CallbackFreshnessFailure extends IllegalArgumentException {
        final Map<String,Object> evidence;
        CallbackFreshnessFailure(String path,long epoch,long minimum,long revision){super("LAUNCHER_CALLBACK_NOT_FRESH");evidence=Map.of("path",path,"callbackEpoch",epoch,"minimumCallbackEpoch",minimum,"callbackRevision",revision,"callbackAfterFence",false,"valueFreshnessMode","callbacks");}
    }
    static final class Bindings {
        final TrackBank tracks;final SceneBank scenes;final Map<String,Object> objects;
        final Map<String,TrackBankWindow.Observed> observations=new LinkedHashMap<>();
        final Map<String,Long> minimumEpochs=new HashMap<>(),valueChangeEpochs=new HashMap<>();
        Bindings(Graph g,TrackBank tracks,SceneBank scenes,Map<String,Object> refs){
            this.tracks=tracks;this.scenes=scenes;objects=Collections.unmodifiableMap(new LinkedHashMap<>(refs));
            for(var e:objects.entrySet())if(e.getValue() instanceof Value){String p=e.getKey();observations.put(p,new TrackBankWindow.Observed(g,p,e.getValue(),()->changed(p)));}
        }
        Map<String,Object> objects(){return objects;}
        void invalidate(Predicate<String> paths,String fresh){for(var e:observations.entrySet())if(paths.test(e.getKey()))minimumEpochs.put(e.getKey(),e.getValue().epoch-(e.getKey().equals(fresh)?1:0));}
        void changed(String p){
            var o=observations.get(p);if(o==null||!o.changedValue)return;valueChangeEpochs.put(p,o.epoch);
            if(Set.of("application.projectName",ProjectIdentity.ROOT+".exists",ProjectIdentity.ROOT+".channelId").contains(p)){invalidate(x->true,p);return;}
            if(BANK_FIELDS.stream().anyMatch(k->p.equals("tracks."+k))){invalidate(x->x.startsWith("tracks."),p);return;}
            if(BANK_FIELDS.stream().anyMatch(k->p.equals("scenes."+k))){invalidate(x->x.startsWith("scenes.")||x.matches("tracks\\.\\d+\\.(clips|clipLauncherSlotBank)\\..+"),p);return;}
            if(p.matches("tracks\\.\\d+\\.clipLauncherSlotBank\\..+")){String owner=p.substring(0,p.indexOf(".clipLauncherSlotBank"));invalidate(x->x.startsWith(owner+".clipLauncherSlotBank.")||x.startsWith(owner+".clips."),p);return;}
            if(p.matches("tracks\\.\\d+\\.(exists|channelId)")){String owner=p.substring(0,p.lastIndexOf('.'));invalidate(x->x.startsWith(owner+"."),p);return;}
            if(p.matches("tracks\\.\\d+\\.clips\\.\\d+\\.(exists|sceneIndex|hasContent)")){String row=p.substring(0,p.lastIndexOf('.'));invalidate(x->x.startsWith(row+"."),p);return;}
            if(p.matches("scenes\\.\\d+\\.(exists|sceneIndex)")){String row=p.substring(0,p.lastIndexOf('.')),index=row.substring("scenes.".length());invalidate(x->x.startsWith(row+".")||x.matches("tracks\\.\\d+\\.clips\\."+index+"\\..+"),p);}
        }
    }
    static void reg(Graph g,Map<String,Object> refs,String path,Object value){if(value==null)throw new IllegalArgumentException("LAUNCHER_BINDING_MISMATCH");g.register(path,value,0);if(g.nodes.get(path)!=value)throw new IllegalArgumentException("LAUNCHER_BINDING_MISMATCH");refs.put(path,value);}
    static void bank(Graph g,Map<String,Object> refs,String p,Bank bank){reg(g,refs,p,bank);reg(g,refs,p+".exists",bank.exists());reg(g,refs,p+".itemCount",bank.itemCount());reg(g,refs,p+".scrollPosition",((Scrollable)bank).scrollPosition());}
    static Object slotField(ClipLauncherSlot slot,String key){return switch(key){case "exists"->slot.exists();case "sceneIndex"->slot.sceneIndex();case "name"->slot.name();case "hasContent"->slot.hasContent();case "isPlaying"->slot.isPlaying();case "isPlaybackQueued"->slot.isPlaybackQueued();case "isRecording"->slot.isRecording();case "isRecordingQueued"->slot.isRecordingQueued();default->slot.isStopQueued();};}
    static Object trackField(Track track,String key){return switch(key){case "exists"->track.exists();case "channelId"->track.channelId();case "name"->track.name();default->track.isGroup();};}
    static Object sceneField(Scene scene,String key){return switch(key){case "exists"->scene.exists();case "sceneIndex"->scene.sceneIndex();case "name"->scene.name();default->scene.clipCount();};}
    static void dimensions(CommandEvidence.Frame f,String path,Bank bank,int expected){
        if(f!=null)f.enter(path,"Bank.getCapacityOfBank()");int capacity=bank.getCapacityOfBank();if(f!=null)f.returned();
        if(capacity!=expected)throw new IllegalArgumentException("LAUNCHER_BINDING_MISMATCH");
        if(f!=null)f.enter(path,"Bank.getSizeOfBank()");int size=bank.getSizeOfBank();if(f!=null)f.returned();
        // This reader promises the complete existing 16-by-16 matrix. A resized bank cannot fulfill it.
        if(size!=expected)throw new IllegalArgumentException("LAUNCHER_BANK_RESIZE_REQUIRES_RELOAD");
    }
    static Object item(CommandEvidence.Frame f,String path,Bank bank,int expected,int index){
        dimensions(f,path,bank,expected);if(index<0||index>=expected)throw new IllegalArgumentException("LAUNCHER_WINDOW_OUT_OF_RANGE");
        if(f!=null)f.enter(path+"."+index,"Bank.getItemAt(int)");Object value=bank.getItemAt(index);if(f!=null)f.returned();
        dimensions(f,path,bank,expected);return value;
    }
    static void install(Graph g,TrackBank tracks){
        g.launcherActivity=null;Map<String,Object> refs=new LinkedHashMap<>();
        try{
            SceneBank scenes=tracks.sceneBank();dimensions(null,"tracks",tracks,TRACKS);dimensions(null,"scenes",scenes,SCENES);bank(g,refs,"tracks",tracks);bank(g,refs,"scenes",scenes);
            for(String p:GLOBAL){Object value=g.nodes.get(p);if(value==null)throw new IllegalArgumentException("PARTIAL_BINDING");refs.put(p,value);}
            for(String p:List.of("project",ProjectIdentity.ROOT,"application","transport")){Object value=g.nodes.get(p);if(value==null)throw new IllegalArgumentException("PARTIAL_BINDING");refs.put(p,value);}
            for(int t=0;t<TRACKS;t++){Track track=(Track)item(null,"tracks",tracks,TRACKS,t);String p="tracks."+t;reg(g,refs,p,track);for(String key:TRACK_FIELDS)reg(g,refs,p+"."+key,trackField(track,key));
                ClipLauncherSlotBank slots=track.clipLauncherSlotBank();dimensions(null,p+".clipLauncherSlotBank",slots,SCENES);bank(g,refs,p+".clipLauncherSlotBank",slots);reg(g,refs,p+".clipLauncherSlotBank.isMasterTrackContentShownOnTrackGroups",slots.isMasterTrackContentShownOnTrackGroups());
                for(int s=0;s<SCENES;s++){ClipLauncherSlot slot=(ClipLauncherSlot)item(null,p+".clipLauncherSlotBank",slots,SCENES,s);String q=p+".clips."+s;reg(g,refs,q,slot);for(String key:SLOT_FIELDS)reg(g,refs,q+"."+key,slotField(slot,key));}
            }
            for(int s=0;s<SCENES;s++){Scene scene=(Scene)item(null,"scenes",scenes,SCENES,s);String p="scenes."+s;reg(g,refs,p,scene);for(String key:SCENE_FIELDS)reg(g,refs,p+"."+key,sceneField(scene,key));}
            g.launcherActivity=new Bindings(g,tracks,scenes,refs);
        }catch(Exception error){g.initializationWarnings.add("LAUNCHER_ACTIVITY_BINDING_UNAVAILABLE");g.initializationWarnings.add("LAUNCHER_ACTIVITY_BINDING_FAILURE_TYPE_"+error.getClass().getSimpleName());}
    }
    static Bindings require(Graph g){Bindings b=g.launcherActivity;if(b==null)throw new IllegalArgumentException("LAUNCHER_ACTIVITY_BINDING_UNAVAILABLE");for(var e:b.objects.entrySet())if(g.nodes.get(e.getKey())!=e.getValue())throw new IllegalArgumentException("STALE_TARGET");return b;}
    static void edge(CommandEvidence.Frame f,String p,Object expected,String api,Supplier<?> get){f.enter(p,api);Object actual=get.get();f.returned();if(actual!=expected)throw new IllegalArgumentException("STALE_TARGET");}
    static void bankEdges(Bindings b,CommandEvidence.Frame f,String p,Bank bank){edge(f,p+".exists",b.objects.get(p+".exists"),"Bank.exists()",bank::exists);edge(f,p+".itemCount",b.objects.get(p+".itemCount"),"Bank.itemCount()",bank::itemCount);edge(f,p+".scrollPosition",b.objects.get(p+".scrollPosition"),"Scrollable.scrollPosition()",((Scrollable)bank)::scrollPosition);}
    static void edges(Bindings b,CommandEvidence.Frame f){
        Project project=(Project)b.objects.get("project");Track root=(Track)b.objects.get(ProjectIdentity.ROOT);Transport transport=(Transport)b.objects.get("transport");Application app=(Application)b.objects.get("application");
        edge(f,ProjectIdentity.ROOT+".exists",b.objects.get(ProjectIdentity.ROOT+".exists"),"Track.exists()",root::exists);edge(f,ProjectIdentity.ROOT+".channelId",b.objects.get(ProjectIdentity.ROOT+".channelId"),"Track.channelId()",root::channelId);edge(f,"application.projectName",b.objects.get("application.projectName"),"Application.projectName()",app::projectName);
        for(String key:List.of("exists","isPlaying","isArrangerRecordEnabled","isArrangerAutomationWriteEnabled","isClipLauncherAutomationWriteEnabled"))edge(f,"transport."+key,b.objects.get("transport."+key),"Transport."+key+"()",()->switch(key){case "exists"->transport.exists();case "isPlaying"->transport.isPlaying();case "isArrangerRecordEnabled"->transport.isArrangerRecordEnabled();case "isArrangerAutomationWriteEnabled"->transport.isArrangerAutomationWriteEnabled();default->transport.isClipLauncherAutomationWriteEnabled();});
        edge(f,"scenes",b.scenes,"TrackBank.sceneBank()",b.tracks::sceneBank);bankEdges(b,f,"tracks",b.tracks);bankEdges(b,f,"scenes",b.scenes);
        dimensions(f,"tracks",b.tracks,TRACKS);dimensions(f,"scenes",b.scenes,SCENES);
        for(int t=0;t<TRACKS;t++){String p="tracks."+t;Track track=(Track)b.objects.get(p);if(item(f,"tracks",b.tracks,TRACKS,t)!=track)throw new IllegalArgumentException("STALE_TARGET");for(String key:TRACK_FIELDS)edge(f,p+"."+key,b.objects.get(p+"."+key),"Track."+key+"()",()->trackField(track,key));
            String bp=p+".clipLauncherSlotBank";ClipLauncherSlotBank bank=(ClipLauncherSlotBank)b.objects.get(bp);edge(f,bp,bank,"Track.clipLauncherSlotBank()",track::clipLauncherSlotBank);bankEdges(b,f,bp,bank);edge(f,bp+".isMasterTrackContentShownOnTrackGroups",b.objects.get(bp+".isMasterTrackContentShownOnTrackGroups"),"ClipLauncherSlotBank.isMasterTrackContentShownOnTrackGroups()",bank::isMasterTrackContentShownOnTrackGroups);
            dimensions(f,bp,bank,SCENES);
            for(int s=0;s<SCENES;s++){String q=p+".clips."+s;ClipLauncherSlot slot=(ClipLauncherSlot)b.objects.get(q);if(item(f,bp,bank,SCENES,s)!=slot)throw new IllegalArgumentException("STALE_TARGET");for(String key:SLOT_FIELDS)edge(f,q+"."+key,b.objects.get(q+"."+key),"ClipLauncherSlot."+key+"()",()->slotField(slot,key));}
        }
        for(int s=0;s<SCENES;s++){String p="scenes."+s;Scene scene=(Scene)b.objects.get(p);if(item(f,"scenes",b.scenes,SCENES,s)!=scene)throw new IllegalArgumentException("STALE_TARGET");for(String key:SCENE_FIELDS)edge(f,p+"."+key,b.objects.get(p+"."+key),"Scene."+key+"()",()->sceneField(scene,key));}
    }
    static int integer(Map<String,Object> values,String p){Object value=values.get(p);if(!(value instanceof Integer n)||n<0)throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");return n;}
    static boolean bool(Map<String,Object> values,String p){Object value=values.get(p);if(!(value instanceof Boolean b))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");return b;}
    static Object value(CommandEvidence.Frame f,String p,Object ref){if(ref instanceof IntegerValue v){f.enter(p,"IntegerValue.get()");int n=v.get();f.returned();return n;}return ProjectMix.read(f,p,ref);}
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame f){
        return snapshot(g,f,"callbacks");
    }
    /** An explicit read-only mode may prove stable current getters under the same actual owner
     * and existing callback stamps. It never claims a new callback after an owner fence. */
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame f,String valueFreshness){
        if(!Set.of("callbacks","stableGetters").contains(valueFreshness))throw new IllegalArgumentException("INVALID_ARGUMENTS");
        boolean callbackFreshnessRequired=valueFreshness.equals("callbacks");
        Bindings b=require(g);if(g.eventObservationGap)throw new IllegalArgumentException("OBSERVATION_GAP");Map<String,Object> values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>(),epochs=new LinkedHashMap<>();List<Object> rows=new ArrayList<>();
        for(var e:b.observations.entrySet()){String p=e.getKey();var o=e.getValue();long revision=g.revisions.getOrDefault(p,0L);if(revision<=0||o.epoch<=0||!g.interestedValues.contains(o.valueRef))throw new IllegalArgumentException("OBSERVATION_NOT_READY");if(callbackFreshnessRequired&&o.epoch<=b.minimumEpochs.getOrDefault(p,0L))throw new CallbackFreshnessFailure(p,o.epoch,b.minimumEpochs.getOrDefault(p,0L),revision);revisions.put(p,revision);epochs.put(p,o.epoch);}
        for(var e:b.objects.entrySet()){String p=e.getKey();Object ref=e.getValue();if(ref instanceof Value){Object v=value(f,p,ref);var o=b.observations.get(p);if(o.epoch!=epochs.get(p)||!Objects.equals(g.revisions.get(p),revisions.get(p)))throw new IllegalArgumentException("STALE_TARGET");if(!Objects.equals(v,o.value))throw new IllegalArgumentException("LAUNCHER_CALLBACK_MISMATCH");values.put(p,v);rows.add(Arrays.asList(p,v,revisions.get(p),DrumPadMix.bindingId(g,p,ref),epochs.get(p),b.valueChangeEpochs.getOrDefault(p,0L)));}else rows.add(List.of("receiver",p,DrumPadMix.bindingId(g,p,ref)));}
        edges(b,f);require(g);for(var e:revisions.entrySet()){var o=b.observations.get(e.getKey());if(!Objects.equals(g.revisions.get(e.getKey()),e.getValue())||o.epoch!=epochs.get(e.getKey())||callbackFreshnessRequired&&o.epoch<=b.minimumEpochs.getOrDefault(e.getKey(),0L))throw new IllegalArgumentException("STALE_TARGET");}if(g.eventObservationGap)throw new IllegalArgumentException("OBSERVATION_GAP");
        if(!bool(values,ProjectIdentity.ROOT+".exists")||!bool(values,"transport.exists")||!(values.get(ProjectIdentity.ROOT+".channelId") instanceof String id)||id.isBlank()||!(values.get("application.projectName") instanceof String name)||name.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        int totalTracks=integer(values,"tracks.itemCount"),trackOffset=integer(values,"tracks.scrollPosition"),totalScenes=integer(values,"scenes.itemCount"),sceneOffset=integer(values,"scenes.scrollPosition");
        if(trackOffset>Math.max(0,totalTracks-1)||sceneOffset>Math.max(0,totalScenes-1)||totalTracks>0&&!bool(values,"tracks.exists")||totalScenes>0&&!bool(values,"scenes.exists"))throw new IllegalArgumentException("LAUNCHER_WINDOW_OUT_OF_RANGE");
        List<Object> trackRows=new ArrayList<>(),sceneRows=new ArrayList<>(),playing=new ArrayList<>(),queued=new ArrayList<>(),recording=new ArrayList<>();Set<String> trackIds=new HashSet<>();boolean uniquePlaying=true;
        for(int t=0;t<TRACKS;t++){String p="tracks."+t;boolean present=t<totalTracks-trackOffset;if(bool(values,p+".exists")!=present)throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");if(!present){for(int s=0;s<SCENES;s++)for(String key:List.of("exists","hasContent","isPlaying","isPlaybackQueued","isRecording","isRecordingQueued","isStopQueued"))if(bool(values,p+".clips."+s+"."+key))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");continue;}
            String trackId=(String)values.get(p+".channelId");if(trackId==null||trackId.isBlank()||!trackIds.add(trackId))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");String bp=p+".clipLauncherSlotBank";boolean bankExists=bool(values,bp+".exists");if(bankExists&&(integer(values,bp+".itemCount")!=totalScenes||integer(values,bp+".scrollPosition")!=sceneOffset))throw new IllegalArgumentException("STALE_TARGET");List<Object> slots=new ArrayList<>();int active=0;
            for(int s=0;s<SCENES;s++){String q=p+".clips."+s;Map<String,Object> row=new LinkedHashMap<>();row.put("path",q);row.put("localSceneIndex",s);row.put("globalSceneIndex",sceneOffset+s);for(String key:SLOT_FIELDS)row.put(key,values.get(q+"."+key));
                boolean exists=bool(values,q+".exists");if(exists&&(!bankExists||s>=totalScenes-sceneOffset||!Objects.equals(values.get(q+".sceneIndex"),sceneOffset+s)))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");
                boolean play=bool(values,q+".isPlaying"),record=bool(values,q+".isRecording"),queue=bool(values,q+".isPlaybackQueued")||bool(values,q+".isRecordingQueued")||bool(values,q+".isStopQueued");if(!exists&&(bool(values,q+".hasContent")||play||record||queue))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");
                Map<String,Object> identity=Map.of("trackId",trackId,"trackPath",p,"slotPath",q,"sceneIndex",sceneOffset+s,"name",values.get(q+".name"));if(play){playing.add(identity);active++;}if(record)recording.add(identity);if(queue)queued.add(identity);slots.add(row);
            }
            uniquePlaying&=active<=1;Map<String,Object> row=new LinkedHashMap<>();row.put("path",p);row.put("localTrackIndex",t);row.put("globalTrackIndex",trackOffset+t);for(String key:TRACK_FIELDS)row.put(key,values.get(p+"."+key));row.put("launcherBankExists",bankExists);row.put("masterContentShownOnTrackGroups",values.get(bp+".isMasterTrackContentShownOnTrackGroups"));row.put("slots",slots);trackRows.add(row);
        }
        for(int s=0;s<SCENES;s++){String p="scenes."+s;boolean present=s<totalScenes-sceneOffset;if(bool(values,p+".exists")!=present)throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");if(!present)continue;if(!Objects.equals(values.get(p+".sceneIndex"),sceneOffset+s))throw new IllegalArgumentException("INVALID_LAUNCHER_STATE");integer(values,p+".clipCount");Map<String,Object> row=new LinkedHashMap<>();row.put("path",p);for(String key:SCENE_FIELDS)row.put(key,values.get(p+"."+key));sceneRows.add(row);}
        Map<String,Object> out=new LinkedHashMap<>();for(String p:GLOBAL)out.put(p,values.get(p));out.put("trackCount",totalTracks);out.put("trackOffset",trackOffset);out.put("sceneCount",totalScenes);out.put("sceneOffset",sceneOffset);out.put("trackCapacity",TRACKS);out.put("sceneCapacity",SCENES);out.put("tracks",trackRows);out.put("scenes",sceneRows);out.put("playingSlots",playing);out.put("queuedSlots",queued);out.put("recordingSlots",recording);out.put("atMostOnePlayingSlotPerVisibleTrack",uniquePlaying);out.put("allDeclaredTracksAndScenesInWindow",trackOffset==0&&sceneOffset==0&&totalTracks<=TRACKS&&totalScenes<=SCENES);out.put("hiddenTrackCount",totalTracks-trackRows.size());out.put("hiddenSceneCount",totalScenes-sceneRows.size());out.put("observedRevisions",revisions);if(!callbackFreshnessRequired){Map<String,Long> minimum=new TreeMap<>(b.minimumEpochs);long stale=b.observations.entrySet().stream().filter(e->e.getValue().epoch<=minimum.getOrDefault(e.getKey(),0L)).count();out.put("valueFreshnessMode",valueFreshness);out.put("callbackFreshnessRequired",false);out.put("callbacksNotAfterFence",stale);out.put("callbackEpochsInvented",false);out.put("currentGetterCallbackValuesMatched",true);rows.add(List.of("valueFreshness",valueFreshness,minimum));}String encoded=g.json.toJson(rows);out.put("guardFrameContext",encoded);out.put("context",BrowserDeviceCommit.digest(encoded));return out;
    }
    static final class Operation {
        final Graph g;final CommandEvidence.Frame getters=new CommandEvidence.Frame(new JsonObject());final long startTick;long lastTick;Map<String,Object> actual,freshnessFailure;boolean verified,done;String failure,context,valueFreshness="callbacks";int passes;
        Operation(Graph graph,JsonObject r,long tick){g=graph;startTick=lastTick=tick;try{if(r.entrySet().stream().anyMatch(e->!Set.of("op","id","deadline","valueFreshness").contains(e.getKey())))throw new IllegalArgumentException("INVALID_ARGUMENTS");if(r.has("valueFreshness")&&(!r.get("valueFreshness").isJsonPrimitive()||!r.getAsJsonPrimitive("valueFreshness").isString()))throw new IllegalArgumentException("INVALID_ARGUMENTS");valueFreshness=Extension.str(r,"valueFreshness","callbacks");context=(String)snapshot(g,getters,valueFreshness).get("context");}catch(Exception e){fail(e);}}
        void fail(Exception e){String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=getters.executed()==null?"GUARD_READ_UNKNOWN":FAILURES.contains(code)?code:"BITWIG_API_ERROR";freshnessFailure=e instanceof CallbackFreshnessFailure stale?stale.evidence:null;actual=null;verified=false;done=true;}
        boolean advance(long tick){if(done)return true;if(tick<=startTick||tick<=lastTick)return false;lastTick=tick;try{actual=snapshot(g,getters,valueFreshness);if(!context.equals(actual.get("context")))throw new IllegalArgumentException("STALE_TARGET");if(++passes>=2){verified=true;done=true;}}catch(Exception e){fail(e);}return done;}
        Map<String,Object> result(){if(!done)fail(new IllegalArgumentException("LAUNCHER_ACTIVITY_READBACK_UNCONFIRMED"));Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified);out.put("verified",verified);out.put("executed",false);out.put("executionUnknown",false);out.put("executionScope","launcher_mutation_only");out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",verified?"OBSERVED_STATE_READ":failure);out.put("actual",verified?actual:null);out.put("valueFreshnessMode",valueFreshness);out.put("callbackFreshnessRequired",valueFreshness.equals("callbacks"));out.put("freshnessFailure",freshnessFailure);out.put("getterPasses",verified?2:0);out.put("startTick",startTick);out.put("lastTick",lastTick);out.put("verificationScope","own_callback_epochs_project_bank_owner_row_fences_and_two_later_identical_current_track_scene_frames_with_public_receiver_edges");out.put("clipContentVerified",false);out.put("persistentClipIdentityVerified",false);out.put("allProjectCaptureSourcesVerified",false);out.put("sceneCaptureExecuted",false);out.put("audioVerified",false);out.put("noNavigationPerformed",true);out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));if(!verified)out.put("error",Map.of("code",failure,"message","Launcherfenster nicht kohärent bestätigt; keine Scene erzeugt oder Navigation ausgeführt."));return out;}
    }
}
