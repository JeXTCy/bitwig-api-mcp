package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Read-only foundation for a future track-chain browser origin, including an empty chain. */
final class TrackChainBrowserState {
    static final String BANK=ExtendedCommitChain.PATH;
    static final List<String> FLAGS=List.of("transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled","transport.isArrangerOverdubEnabled","transport.isClipLauncherOverdubEnabled");
    static final Set<String> INPUT=Set.of("op","id","deadline","expectedTrackId");
    record Binding(CursorTrack track,DeviceBank bank,PopupBrowser browser,Application application,Channel root,Transport transport,InsertionPoint start,InsertionPoint end) {}
    static void need(boolean value,String code){if(!value)throw new IllegalArgumentException(code);}
    static void install(Graph g){
        g.trackChainBrowserBinding=null;
        try{
            ExtendedCommitChain.require(g);
            CursorTrack track=(CursorTrack)g.nodes.get("cursorTrack");
            DeviceBank bank=(DeviceBank)g.nodes.get(BANK);
            InsertionPoint start=track.startOfDeviceChainInsertionPoint(),end=track.endOfDeviceChainInsertionPoint();
            need(start!=null&&end!=null,"TRACK_CHAIN_BROWSER_BINDING_UNAVAILABLE");
            g.trackChainBrowserBinding=new Binding(track,bank,(PopupBrowser)g.nodes.get("popupBrowser"),(Application)g.nodes.get("application"),(Channel)g.nodes.get(ProjectIdentity.ROOT),(Transport)g.nodes.get("transport"),start,end);
            // No new bank/factory, registry handle, cursor navigation or browser mutation.
            require(g,g.trackChainBrowserBinding);
        }catch(Exception e){g.trackChainBrowserBinding=null;g.initializationWarnings.add("TRACK_CHAIN_BROWSER_BINDING_UNAVAILABLE");}
    }
    static void require(Graph g,Binding b){
        need(b!=null,"TRACK_CHAIN_BROWSER_BINDING_UNAVAILABLE");
        ExtendedCommitChain.require(g);
        need(g.nodes.get("cursorTrack")==b.track&&g.nodes.get(BANK)==b.bank&&g.nodes.get("popupBrowser")==b.browser&&g.nodes.get("application")==b.application&&g.nodes.get(ProjectIdentity.ROOT)==b.root&&g.nodes.get("transport")==b.transport,"STALE_TARGET");
        need(b.browser!=null&&b.application!=null&&b.root!=null&&b.transport!=null,"TRACK_CHAIN_BROWSER_BINDING_UNAVAILABLE");
    }
    static void point(CommandEvidence.Frame f,String label,InsertionPoint expected,java.util.function.Supplier<InsertionPoint> getter){f.enter(label,"DeviceChain."+label+"()");InsertionPoint actual=getter.get();f.returned();need(actual==expected,"STALE_TARGET");}
    static void edges(Graph g,Binding b,CommandEvidence.Frame f){
        require(g,b);
        DrumPadMix.edge(g,f,"application.projectName","Application.projectName()",b.application::projectName);
        DrumPadMix.edge(g,f,ProjectIdentity.ROOT+".exists","ObjectProxy.exists()",b.root::exists);
        DrumPadMix.edge(g,f,ProjectIdentity.ROOT+".channelId","Channel.channelId()",b.root::channelId);
        DrumPadMix.edge(g,f,"cursorTrack.exists","ObjectProxy.exists()",b.track::exists);
        DrumPadMix.edge(g,f,"cursorTrack.channelId","Channel.channelId()",b.track::channelId);
        DrumPadMix.edge(g,f,"cursorTrack.name","DeviceChain.name()",b.track::name);
        DrumPadMix.edge(g,f,"cursorTrack.isPinned","PinnableCursor.isPinned()",b.track::isPinned);
        DrumPadMix.edge(g,f,"transport.exists","ObjectProxy.exists()",b.transport::exists);
        DrumPadMix.edge(g,f,"transport.isPlaying","Transport.isPlaying()",b.transport::isPlaying);
        DrumPadMix.edge(g,f,"transport.isArrangerRecordEnabled","Transport.isArrangerRecordEnabled()",b.transport::isArrangerRecordEnabled);
        DrumPadMix.edge(g,f,"transport.isArrangerAutomationWriteEnabled","Transport.isArrangerAutomationWriteEnabled()",b.transport::isArrangerAutomationWriteEnabled);
        DrumPadMix.edge(g,f,"transport.isClipLauncherAutomationWriteEnabled","Transport.isClipLauncherAutomationWriteEnabled()",b.transport::isClipLauncherAutomationWriteEnabled);
        DrumPadMix.edge(g,f,"transport.isArrangerOverdubEnabled","Transport.isArrangerOverdubEnabled()",b.transport::isArrangerOverdubEnabled);
        DrumPadMix.edge(g,f,"transport.isClipLauncherOverdubEnabled","Transport.isClipLauncherOverdubEnabled()",b.transport::isClipLauncherOverdubEnabled);
        DrumPadMix.edge(g,f,"popupBrowser.exists","ObjectProxy.exists()",b.browser::exists);
        DrumPadMix.edge(g,f,BANK+".exists","ObjectProxy.exists()",b.bank::exists);
        DrumPadMix.edge(g,f,BANK+".itemCount","Bank.itemCount()",b.bank::itemCount);
        DrumPadMix.edge(g,f,BANK+".scrollPosition","Scrollable.scrollPosition()",b.bank::scrollPosition);
        point(f,"startOfDeviceChainInsertionPoint",b.start,b.track::startOfDeviceChainInsertionPoint);
        point(f,"endOfDeviceChainInsertionPoint",b.end,b.track::endOfDeviceChainInsertionPoint);
    }
    static Map<String,Object> sample(Graph g,Binding b,CommandEvidence.Frame f){
        need(!g.eventObservationGap,"OBSERVATION_GAP");edges(g,b,f);
        Map<String,Object> refs=new LinkedHashMap<>(),values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>();List<Object> rows=new ArrayList<>();rows.add(g.drumPadMixSessionId);
        for(String p:List.of("cursorTrack",BANK,"popupBrowser","application",ProjectIdentity.ROOT,"transport")){Object ref=g.nodes.get(p);refs.put(p,ref);rows.add(List.of("receiver",p,DrumPadMix.bindingId(g,p,ref)));}
        rows.add(List.of("start",DrumPadMix.bindingId(g,"trackChainBrowser.start",b.start)));rows.add(List.of("end",DrumPadMix.bindingId(g,"trackChainBrowser.end",b.end)));
        List<String> header=new ArrayList<>(List.of("application.projectName",ProjectIdentity.ROOT+".exists",ProjectIdentity.ROOT+".channelId","cursorTrack.exists","cursorTrack.channelId","cursorTrack.name","cursorTrack.isPinned","transport.exists","popupBrowser.exists",BANK+".exists",BANK+".itemCount",BANK+".scrollPosition"));header.addAll(FLAGS);
        for(String p:header)BrowserResults.sample(g,f,p,refs,values,revisions,rows);
        for(String p:List.of(ProjectIdentity.ROOT+".exists","cursorTrack.exists","transport.exists",BANK+".exists"))need(Boolean.TRUE.equals(values.get(p)),"TARGET_NOT_FOUND");
        for(String p:List.of("application.projectName",ProjectIdentity.ROOT+".channelId","cursorTrack.channelId","cursorTrack.name"))need(values.get(p) instanceof String s&&!s.isBlank(),"OBSERVATION_NOT_READY");
        need(Boolean.TRUE.equals(values.get("cursorTrack.isPinned")),"PINNED_TRACK_REQUIRED");
        int count=(int)values.get(BANK+".itemCount"),offset=(int)values.get(BANK+".scrollPosition");
        need(count>=0&&count<=ExtendedCommitChain.CAPACITY&&(offset==0||count==0&&offset==-1),"COMPLETE_TRACK_CHAIN_REQUIRED");
        List<Map<String,Object>> items=new ArrayList<>();Map<String,Long> nameBaselines=new LinkedHashMap<>();
        for(int i=0;i<ExtendedCommitChain.CAPACITY;i++){
            String p=BANK+"."+i;Object object=g.nodes.get(p);need(object instanceof Device,"TRACK_CHAIN_BROWSER_BINDING_UNAVAILABLE");Device d=(Device)object;int index=i;refs.put(p,d);rows.add(List.of("receiver",p,DrumPadMix.bindingId(g,p,d)));
            DrumPadMix.edge(g,f,p,"Bank.getItemAt(int)",()->b.bank.getItemAt(index));BrowserDeviceCommit.itemEdges(g,f,p,d);
            long nameBaseline=g.revisions.getOrDefault(p+".name",0L);nameBaselines.put(p+".name",nameBaseline);rows.add(List.of("nameRevisionBaseline",p,nameBaseline));
            BrowserResults.sample(g,f,p+".exists",refs,values,revisions,rows);need(Objects.equals(values.get(p+".exists"),i<count),"TRACK_CHAIN_NOT_READY");
            if(i<count){
                for(String key:List.of("name","position","isEnabled"))BrowserResults.sample(g,f,p+"."+key,refs,values,revisions,rows);
                String typePath=p+".deviceType";Object raw=g.nodes.get(typePath);long revision=g.revisions.getOrDefault(typePath,0L);need(raw instanceof EnumValue&&revision>0&&g.interestedValues.contains(raw),"OBSERVATION_NOT_READY");EnumValue type=(EnumValue)raw;refs.put(typePath,type);revisions.put(typePath,revision);f.enter(typePath,"EnumValue.get()");String value=type.get();f.returned();rows.add(Arrays.asList(typePath,value,revision,DrumPadMix.bindingId(g,typePath,type)));
                need(value!=null&&!value.isBlank()&&values.get(p+".name") instanceof String name&&!name.isBlank()&&(int)values.get(p+".position")==i,"TRACK_CHAIN_NOT_READY");
                items.add(Map.of("position",i,"name",values.get(p+".name"),"type",value,"enabled",values.get(p+".isEnabled")));
            }
            BrowserDeviceCommit.itemEdges(g,f,p,d);DrumPadMix.edge(g,f,p,"Bank.getItemAt(int)",()->b.bank.getItemAt(index));
        }
        edges(g,b,f);
        for(var entry:refs.entrySet())need(g.nodes.get(entry.getKey())==entry.getValue(),"STALE_TARGET");for(var entry:revisions.entrySet())need(Objects.equals(g.revisions.get(entry.getKey()),entry.getValue()),"STALE_TARGET");
        for(var entry:nameBaselines.entrySet())need(Objects.equals(g.revisions.getOrDefault(entry.getKey(),0L),entry.getValue()),"STALE_TARGET");
        values.put("nameRevisionBaselines",nameBaselines);
        values.put("chainAnchor",anchor(g,rows,false));values.put("identityAnchor",anchor(g,rows,true));
        values.put("items",items);values.put("count",count);values.put("capacity",128);values.put("complete",true);values.put("observedRevisions",revisions);values.put("context",BrowserDeviceCommit.digest(g.json.toJson(rows)));
        values.put("browserClosedObserved",Boolean.FALSE.equals(values.get("popupBrowser.exists")));values.put("writeFlagsOffObserved",FLAGS.stream().allMatch(p->Boolean.FALSE.equals(values.get(p))));return values;
    }
    static String anchor(Graph g,List<Object> rows,boolean excludeChain){List<Object> kept=new ArrayList<>();for(Object row:rows){if(row instanceof List<?> list&&!list.isEmpty()&&list.get(0) instanceof String key){if(key.equals("popupBrowser.exists"))continue;if(excludeChain&&(key.startsWith(BANK+".")||key.equals("nameRevisionBaseline")))continue;}kept.add(row);}return BrowserDeviceCommit.digest(g.json.toJson(kept));}
    static Map<String,Object> state(Graph g,JsonObject request,String build,String instance){
        CommandEvidence.Frame getters=new CommandEvidence.Frame(new JsonObject());Map<String,Object> out=new LinkedHashMap<>();
        out.put("success",false);out.put("verified",false);out.put("executed",false);out.put("browserOpened",false);out.put("insertionVerified",false);out.put("audioVerified",false);out.put("undoVerified",false);out.put("persistentDeviceIdentitiesVerified",false);out.put("writeContractImplemented",false);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("executionScope","track_chain_read_only_foundation");
        try{
            need(request.keySet().stream().allMatch(INPUT::contains),"INVALID_ARGUMENTS");need(request.has("expectedTrackId")&&request.get("expectedTrackId").isJsonPrimitive()&&request.getAsJsonPrimitive("expectedTrackId").isString()&&!request.get("expectedTrackId").getAsString().isBlank(),"INVALID_ARGUMENTS");
            need(!g.trackChainBrowserReadUnknown,"TRACK_CHAIN_BROWSER_READ_UNKNOWN");need(!g.trackChainBrowserWritesUncertain,"TRACK_CHAIN_BROWSER_WRITES_UNCERTAIN");need(NativeEventEnvelope.validIdentity(instance,build),"EXTENSION_IDENTITY_UNKNOWN");Binding b=g.trackChainBrowserBinding;require(g,b);
            Map<String,Object> before=sample(g,b,getters);need(request.get("expectedTrackId").getAsString().equals(before.get("cursorTrack.channelId")),"STALE_TARGET");Map<String,Object> actual=sample(g,b,getters);need(before.get("context").equals(actual.get("context")),"CONCURRENT_CHANGE");
            actual.put("expectedScope",Map.of("project",actual.get("application.projectName"),"projectRootId",actual.get(ProjectIdentity.ROOT+".channelId"),"buildId",build,"extensionInstanceId",instance));
            out.put("success",true);out.put("verified",true);out.put("state","OBSERVED_TRACK_CHAIN_READ");out.put("actual",actual);out.put("getterPasses",2);out.put("verificationScope","two_equal_public_getter_frames_of_init_bound_complete_track_chain_including_empty");
        }catch(Exception e){
            boolean unknown=getters.executed()==null;if(unknown)g.trackChainBrowserReadUnknown=true;String code=e instanceof IllegalArgumentException&&e.getMessage()!=null&&e.getMessage().matches("[A-Z_]+")?e.getMessage():"BITWIG_API_ERROR";
            out.put("state",unknown?"GUARD_READ_UNKNOWN":code);out.put("actual",null);out.put("error",Map.of("code",unknown?"GUARD_READ_UNKNOWN":code,"message","Track-Gerätekette ist nicht unabhängig bestätigt; keine Navigation oder Browseraktion ausgeführt."));
        }
        out.put("readsBlockedUntilReload",g.trackChainBrowserReadUnknown);out.put("guardExecutionUnknown",getters.executed()==null);out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));return out;
    }
}
