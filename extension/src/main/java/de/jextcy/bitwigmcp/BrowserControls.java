package de.jextcy.bitwigmcp;

import com.google.gson.*;
import java.util.*;

/** Observed public popup-browser values; no preset-content or insertion claim. */
final class BrowserControls {
    static final Set<String> COLUMNS=Set.of("category","creator","tag","deviceType","fileType","location","device","smartCollection");
    static int integer(JsonObject r,String key){return NoteTransforms.integer(r,key,0,Integer.MAX_VALUE);}
    static boolean bool(JsonObject r,String key){if(!r.has(key)||!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("INVALID_ARGUMENTS");return r.get(key).getAsBoolean();}
    static long revision(Graph g,String path){long value=g.revisions.getOrDefault(path,0L);if(value<1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");return value;}
    static Object read(Graph g,String path){return g.read(path,"normalized");}
    static Map<String,Object> header(Graph g){
        Map<String,Object> out=new LinkedHashMap<>(ProjectIdentity.snapshot(g));
        boolean open=(Boolean)read(g,"popupBrowser.exists");out.put("open",open);
        List<Object> identity=new ArrayList<>(List.of(out.get("projectRootId"),revision(g,ProjectIdentity.ROOT+".channelId"),revision(g,"popupBrowser.exists")));
        if(open){
            String[] names=((String[])read(g,"popupBrowser.contentTypeNames")).clone();int index=((Number)read(g,"popupBrowser.selectedContentTypeIndex")).intValue();String selected=(String)read(g,"popupBrowser.selectedContentTypeName");
            // Bitwig 6.1 can report an empty selected name while the observed
            // index is zero. Expose those actual getters without guessing a
            // type or preventing independent filter/audition value reads.
            boolean typeConsistent=index>=0&&index<names.length&&Objects.equals(names[index],selected);
            out.put("contentTypes",Arrays.asList(names));out.put("contentTypeIndex",index);out.put("contentTypeName",selected);out.put("contentTypeIdentityConsistent",typeConsistent);out.put("canAudition",read(g,"popupBrowser.canAudition"));out.put("shouldAudition",read(g,"popupBrowser.shouldAudition"));out.put("title",read(g,"popupBrowser.title"));
            identity.addAll(List.of(out.get("title"),revision(g,"popupBrowser.title"),Arrays.asList(names),revision(g,"popupBrowser.contentTypeNames")));
        }
        out.put("sessionAnchor",g.json.toJson(identity));List<Object> frame=new ArrayList<>(identity);
        if(open)frame.addAll(List.of(out.get("contentTypeIndex"),out.get("contentTypeName"),revision(g,"popupBrowser.selectedContentTypeIndex"),revision(g,"popupBrowser.selectedContentTypeName"),out.get("canAudition"),revision(g,"popupBrowser.canAudition"),out.get("shouldAudition"),revision(g,"popupBrowser.shouldAudition")));
        out.put("context",g.json.toJson(frame));out.put("readAt",System.currentTimeMillis());return out;
    }
    static Map<String,Object> window(Graph g,String column){
        if(!COLUMNS.contains(column))throw new IllegalArgumentException("INVALID_BROWSER_COLUMN");
        Map<String,Object> h=header(g);if(!Boolean.TRUE.equals(h.get("open")))throw new IllegalArgumentException("BROWSER_NOT_OPEN");
        String bank="browserFilters."+column;if(!Boolean.TRUE.equals(read(g,bank+".exists")))throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");g.require(bank);
        int count=((Number)read(g,bank+".itemCount")).intValue(),offset=((Number)read(g,bank+".scrollPosition")).intValue();
        if(count<0||offset<0||count==0&&offset!=0||count>0&&offset>=count)throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
        List<Map<String,Object>> items=new ArrayList<>();List<Object> names=new ArrayList<>(),frame=new ArrayList<>();
        for(int i=0;i<Math.min(16,count-offset);i++){
            String path=bank+"."+i;if(!Boolean.TRUE.equals(read(g,path+".exists")))throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
            String name=(String)read(g,path+".name");boolean selected=(Boolean)read(g,path+".isSelected");int hits=((Number)read(g,path+".hitCount")).intValue();
            if(hits<0)throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
            items.add(Map.of("index",offset+i,"name",name,"selected",selected,"hitCount",hits));names.add(List.of(offset+i,name,revision(g,path+".name"),revision(g,path+".exists")));frame.add(List.of(selected,revision(g,path+".isSelected"),hits,revision(g,path+".hitCount")));
        }
        String identity=g.json.toJson(List.of(h.get("context"),column,offset,count,revision(g,bank+".exists"),revision(g,bank+".scrollPosition"),revision(g,bank+".itemCount"),names));
        if(!h.get("context").equals(header(g).get("context"))||count!=((Number)read(g,bank+".itemCount")).intValue()||offset!=((Number)read(g,bank+".scrollPosition")).intValue())throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
        return Map.of("browser",h,"column",column,"offset",offset,"totalItems",count,"capacity",16,"items",items,"context",g.json.toJson(List.of(identity,frame)),"windowAnchor",identity,"complete",offset==0&&items.size()==count);
    }
    static final class Operation {
        final Graph graph;final JsonObject request;final String action,column,path,sessionAnchor,windowAnchor;final Object previous,requested;final long startTick,previousRevision;
        final Map<String,Object> before;Map<String,Object> actual;String context;int passes;long lastTick;boolean dry,dispatched,unknown,done,verified,noOp;String failure;
        Operation(Graph g,JsonObject r,long tick){
            graph=g;request=r;startTick=tick;lastTick=tick;action=Extension.str(r,"action","");column=Extension.str(r,"column","");
            if(action.equals("state")||action.equals("filterWindow")){
                before=action.equals("state")?header(g):window(g,column);actual=before;path="";sessionAnchor="";windowAnchor="";previous=requested=null;previousRevision=0;done=verified=true;return;
            }
            if(!Set.of("contentType","filter","audition").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            if(!r.has("confirm")||!bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            before=action.equals("filter")?window(g,column):header(g);Map<String,Object> h=action.equals("filter")?(Map<String,Object>)before.get("browser"):before;
            if(!Boolean.TRUE.equals(h.get("open")))throw new IllegalArgumentException("BROWSER_NOT_OPEN");
            context=(String)before.get("context");if(!context.equals(Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");
            sessionAnchor=(String)h.get("sessionAnchor");windowAnchor=action.equals("filter")?(String)before.get("windowAnchor"):"";
            if(!action.equals("audition")&&Boolean.TRUE.equals(h.get("shouldAudition"))&&(!r.has("allowAudition")||!bool(r,"allowAudition")))throw new IllegalArgumentException("AUDITION_CONFIRM_REQUIRED");
            if(action.equals("contentType")){
                if(!Boolean.TRUE.equals(h.get("contentTypeIdentityConsistent")))throw new IllegalArgumentException("BROWSER_TYPE_NOT_READY");
                int index=integer(r,"index");List<?> types=(List<?>)h.get("contentTypes");if(index>=types.size()||!Objects.equals(types.get(index),Extension.str(r,"expectedName","")))throw new IllegalArgumentException("STALE_BROWSER_CONTENT_TYPE");
                requested=index;previous=h.get("contentTypeIndex");if(integer(r,"expectedCurrent")!=(Integer)previous)throw new IllegalArgumentException("CONCURRENT_CHANGE");path="popupBrowser.selectedContentTypeIndex";
            }else if(action.equals("audition")){
                requested=bool(r,"value");previous=h.get("shouldAudition");if(bool(r,"expectedCurrent")!=(Boolean)previous)throw new IllegalArgumentException("CONCURRENT_CHANGE");if(Boolean.TRUE.equals(requested)&&!Boolean.TRUE.equals(h.get("canAudition")))throw new IllegalArgumentException("AUDITION_UNAVAILABLE");path="popupBrowser.shouldAudition";
            }else{
                int index=integer(r,"index"),offset=(Integer)before.get("offset");List<Map<String,Object>> items=(List<Map<String,Object>>)before.get("items");int local=index-offset;if(local<0||local>=items.size())throw new IllegalArgumentException("BROWSER_ITEM_OUTSIDE_WINDOW");
                Map<String,Object> item=items.get(local);if(!Objects.equals(item.get("name"),Extension.str(r,"expectedName","")))throw new IllegalArgumentException("STALE_BROWSER_ITEM");
                previous=item.get("selected");requested=bool(r,"selected");if(bool(r,"expectedCurrent")!=(Boolean)previous)throw new IllegalArgumentException("CONCURRENT_CHANGE");path="browserFilters."+column+"."+local+".isSelected";
            }
            previousRevision=revision(g,path);dry=r.has("dryRun")&&bool(r,"dryRun");noOp=Objects.equals(previous,requested);
            Map<String,Object> fresh=action.equals("filter")?window(g,column):header(g);if(!context.equals(fresh.get("context")))throw new IllegalArgumentException("STALE_TARGET");
            if(dry){done=true;return;}
            if(!noOp){try{dispatched=true;g.set(path,g.json.toJsonTree(requested),"normalized");}catch(Exception error){unknown=true;done=true;failure="BROWSER_DISPATCH_UNKNOWN";}}
        }
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick==lastTick)return false;lastTick=tick;
            try{
                actual=action.equals("filter")?window(graph,column):header(graph);Map<String,Object> h=action.equals("filter")?(Map<String,Object>)actual.get("browser"):actual;
                if(!sessionAnchor.equals(h.get("sessionAnchor"))||action.equals("filter")&&!windowAnchor.equals(actual.get("windowAnchor"))){failure="STALE_TARGET";done=true;return true;}
                boolean effect=Objects.equals(read(graph,path),requested)&&(noOp||revision(graph,path)>previousRevision);
                if(action.equals("contentType"))effect&=Objects.equals(h.get("contentTypeName"),Extension.str(request,"expectedName",""));
                passes=effect?passes+1:0;if(passes>=2){done=verified=true;return true;}return false;
            }catch(Exception error){
                passes=0;
                String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];
                if(error instanceof IllegalArgumentException&&Set.of("BROWSER_TYPE_NOT_READY","BROWSER_WINDOW_NOT_READY","OBSERVATION_NOT_READY").contains(code))return false;
                failure="BROWSER_READBACK_UNAVAILABLE";done=true;return true;
            }
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",unknown?null:dispatched);out.put("action",action);out.put("previous",previous);out.put("requested",requested);out.put("actual",actual);out.put("state",dry?"DRY_RUN":verified?Set.of("state","filterWindow").contains(action)?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":failure==null?"READBACK_MISMATCH":failure);out.put("verificationScope","public_browser_values_only");out.put("contentLoadedVerified",false);out.put("noAutomaticRetry",true);out.put("getterPasses",passes);
            if(!Set.of("state","filterWindow").contains(action)){out.put("context",context);out.put("before",before);out.put("target",path);}
            if(!dry&&!verified)out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Öffentliche Browserwerte oder Zielanker bestätigen die angeforderte Änderung nicht.","solution","Browserzustand neu lesen; keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
