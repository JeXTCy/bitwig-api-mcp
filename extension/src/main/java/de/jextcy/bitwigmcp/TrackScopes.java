package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.util.*;

/** Init-time hierarchy windows; pages and parent identity are read on the controller thread. */
final class TrackScopes {
    /** Cursor dispatch evidence stays separate from independently read identity. */
    static Map<String,Object> targetReceipt(CommandEvidence.Frame frame,Map<String,Object> state){
        Map<String,Object> result=new LinkedHashMap<>(state);
        Boolean executed=frame==null?null:frame.executed();
        result.put("executed",executed);result.put("executionUnknown",executed==null);
        result.put("executionScope","private_target_cursor_selection_only");
        if(frame!=null){result.put("enteredApiCalls",frame.entered);result.put("returnedApiCalls",frame.returned);}
        if(executed==null){result.put("success",false);result.put("verified",false);result.put("state","EXECUTION_UNKNOWN");result.put("noAutomaticRetry",true);}
        return result;
    }
    static final int WINDOW=16;
    static final List<String> FIELDS=List.of("exists","channelId","name","trackType","position","isGroup","isGroupExpanded","volume","pan","mute","solo","arm","isActivated","monitorMode","color","canHoldAudioData","canHoldNoteData");
    static void register(Graph graph,ControllerHost host,CursorTrack cursor){
        TrackBank roots=host.getProject().getRootTrackGroup().createTrackBank(WINDOW,0,0,false);
        roots.setContentFilter(TrackBankContentFilter.TOP_LEVEL_CHANNELS);
        bank(graph,"trackRoots",roots);
        TrackBank children=cursor.createTrackBank(WINDOW,0,0,false);
        children.setContentFilter(TrackBankContentFilter.TOP_LEVEL_CHANNELS);
        bank(graph,"trackChildren",children);
        track(graph,"trackParent",cursor.createParentTrack(0,0));
    }
    static void bank(Graph g,String path,TrackBank bank){
        g.register(path,bank,0);g.register(path+".exists",bank.exists(),0);g.register(path+".itemCount",bank.itemCount(),0);g.register(path+".scrollPosition",bank.scrollPosition(),0);
        int size=TrackBankGuards.size(bank);for(int i=0;i<size;i++)track(g,path+"."+i,(Track)bank.getItemAt(i));
    }
    static void track(Graph g,String path,Track t){
        g.register(path,t,0);
        Map<String,Object> values=new LinkedHashMap<>();
        values.put("exists",t.exists());values.put("channelId",t.channelId());values.put("name",t.name());values.put("trackType",t.trackType());values.put("position",t.position());
        values.put("isGroup",t.isGroup());values.put("isGroupExpanded",t.isGroupExpanded());values.put("volume",t.volume());values.put("pan",t.pan());values.put("mute",t.mute());values.put("solo",t.solo());values.put("arm",t.arm());
        values.put("isActivated",t.isActivated());values.put("monitorMode",t.monitorMode());values.put("color",t.color());values.put("canHoldAudioData",t.canHoldAudioData());values.put("canHoldNoteData",t.canHoldNoteData());values.put("isMutedBySolo",t.isMutedBySolo());
        for(var entry:values.entrySet())g.register(path+"."+entry.getKey(),entry.getValue(),0);
        g.register(path+".beforeTrackInsertionPoint",t.beforeTrackInsertionPoint(),0);g.register(path+".afterTrackInsertionPoint",t.afterTrackInsertionPoint(),0);
    }
    static Map<String,Object> window(Graph g,JsonObject request){
        String scope=Extension.str(request,"scope","");if(!Set.of("trackRoots","trackChildren").contains(scope))throw new IllegalArgumentException("INVALID_TRACK_SCOPE");
        String project=(String)g.read("application.projectName","normalized");if(!project.equals(Extension.str(request,"project","")))throw new IllegalArgumentException("STALE_TARGET");
        String parent=null;
        if(scope.equals("trackChildren")){
            if(!Boolean.TRUE.equals(g.read("cursorTrack.exists","normalized")))throw new IllegalArgumentException("TARGET_NOT_FOUND");
            parent=(String)g.read("cursorTrack.channelId","normalized");
            if(!parent.equals(Extension.str(request,"parentTrackId",""))||!Boolean.TRUE.equals(g.read("cursorTrack.isGroup","normalized")))throw new IllegalArgumentException("STALE_TARGET");
        }
        int count=((Number)g.read(scope+".itemCount","normalized")).intValue(),offset=((Number)g.read(scope+".scrollPosition","normalized")).intValue();
        if(request.has("expectedCount")&&request.get("expectedCount").getAsInt()!=count||request.has("expectedOffset")&&request.get("expectedOffset").getAsInt()!=offset)throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
        TrackBank bank=(TrackBank)g.nodes.get(scope);List<Object> items=new ArrayList<>();Set<String> ids=new HashSet<>();
        int size=TrackBankGuards.size(bank);for(int i=0;i<size&&offset+i<count;i++){
            String path=scope+"."+i;Map<String,Object> item=new LinkedHashMap<>();
            if(!Boolean.TRUE.equals(g.read(path+".exists","normalized")))throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
            for(String field:FIELDS)if(!field.equals("exists"))item.put(field,g.read(path+"."+field,"normalized"));
            String id=(String)item.remove("channelId");if(id==null||id.isBlank()||!ids.add(id))throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
            item.put("id",id);item.put("type",item.remove("trackType"));item.put("index",offset+i);item.put("parentTrackId",parent);item.put("handle",path);item.put("context",g.context(path));items.add(item);
        }
        Map<String,Object> result=new LinkedHashMap<>();result.put("items",items);result.put("count",count);result.put("offset",offset);result.put("parentTrackId",parent);result.put("project",project);result.put("readAt",System.currentTimeMillis());return result;
    }
    /** Fresh bank guards and independently observed cursor/parent values; no synthetic observer state. */
    static Map<String,Object> focusedState(Graph g,JsonObject request){
        Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("state","READBACK_MISMATCH");
        try{
            Extension.checkPreconditions(g,request.getAsJsonArray("preconditions"));
            if(!Boolean.TRUE.equals(g.read("cursorTrack.exists","normalized")))throw new IllegalArgumentException("TARGET_NOT_FOUND");
            String id=(String)g.read("cursorTrack.channelId","normalized"),name=(String)g.read("cursorTrack.name","normalized"),type=(String)g.read("cursorTrack.trackType","normalized");
            boolean group=Boolean.TRUE.equals(g.read("cursorTrack.isGroup","normalized"));
            String parent=Boolean.TRUE.equals(g.read("trackParent.exists","normalized"))?(String)g.read("trackParent.channelId","normalized"):null;
            result.put("trackId",id);result.put("name",name);result.put("type",type);result.put("isGroup",group);result.put("observedParentTrackId",parent);result.put("readAt",System.currentTimeMillis());
            boolean ready=id.equals(Extension.str(request,"trackId",""))&&name.equals(Extension.str(request,"expectedName",""))&&type.equals(Extension.str(request,"expectedType",""))&&group==request.get("expectedIsGroup").getAsBoolean()&&Objects.equals(parent,Extension.str(request,"expectedParentTrackId",""));
            result.put("success",ready);result.put("verified",ready);result.put("state",ready?"TARGET_STATE_READ":"READBACK_MISMATCH");
            if(!ready)result.put("error",Map.of("code","READBACK_MISMATCH","message","Observed track/parent identity differs from inventory target."));
        }catch(IllegalArgumentException e){String code=e.getMessage().split(":")[0];result.put("error",Map.of("code",code,"message","Inventory target guards or observations are not current."));}
        return result;
    }
}
