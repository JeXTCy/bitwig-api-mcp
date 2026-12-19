package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Typed public preset compatibility operations; verification concerns metadata only. */
final class DevicePresets {
    static final String OWNER="cursorDevice";
    static final Set<String> LISTS=Set.of("presets","categories","creators");
    static final Map<String,String> FIELD=Map.of("loadIndex","name","nextPreset","name","previousPreset","name","categoryIndex","category","nextCategory","category","previousCategory","category","creatorIndex","creator","nextCreator","creator","previousCreator","creator");
    static final int MAX_ITEMS=32768,MAX_PAGE=128;
    static final class Catalog {String[] names;int total;String ownerKey;long revision;boolean failed;}
    final Map<String,Catalog> catalogs=new HashMap<>();
    DevicePresets(){for(String key:LISTS)catalogs.put(key,new Catalog());}
    @SuppressWarnings("deprecation")
    void install(Graph g,Device device){
        if(g.nodes.get(OWNER)!=device)throw new IllegalArgumentException("INVALID_DEVICE_OWNER");
        for(String list:LISTS)try{
            // The installed API JAR erases this callback to Object despite generic Javadoc.
            com.bitwig.extension.callback.StringArrayValueChangedCallback callback=names->observe(g,list,names instanceof String[] values?values:null);
            switch(list){case "presets"->device.addPresetNamesObserver(callback);case "categories"->device.addPresetCategoriesObserver(callback);case "creators"->device.addPresetCreatorsObserver(callback);default->throw new IllegalArgumentException("INVALID_PRESET_LIST");}
        }catch(Exception error){catalogs.get(list).failed=true;if(g.initializationWarnings.size()<128)g.initializationWarnings.add("PRESET_CATALOG_INIT_FAILED: "+list+": "+error.getClass().getSimpleName());}
    }
    void observe(Graph g,String list,String[] names){
        Catalog c=catalogs.get(list);if(c==null)throw new IllegalArgumentException("INVALID_PRESET_LIST");c.revision++;c.names=null;c.ownerKey=null;
        if(names==null)return;c.total=names.length;
        int retained=0,characters=0;
        while(retained<Math.min(names.length,MAX_ITEMS)){String name=names[retained];if(name==null||name.length()>1024)return;if((long)characters+name.length()>1048576)break;characters+=name.length();retained++;}
        String[] copy=Arrays.copyOf(names,retained);
        // Never truncate an identity label silently or invent empty entries.
        for(String name:copy)if(name==null||name.length()>1024)return;
        try{c.ownerKey=catalogOwner(g);c.names=copy;}catch(Exception notReady){c.ownerKey=null;}
    }
    static Object read(Graph g,String path){return g.read(path,"normalized");}
    static long rev(Graph g,String path){return BrowserControls.revision(g,path);}
    static List<Object> observed(Graph g,String path){return List.of(read(g,path),rev(g,path));}
    static String catalogOwner(Graph g){
        ProjectIdentity.snapshot(g);g.require(OWNER);
        return g.json.toJson(List.of(observed(g,ProjectIdentity.ROOT+".channelId"),observed(g,ProjectIdentity.ROOT+".exists"),observed(g,OWNER+".channel.channelId"),observed(g,OWNER+".channel.exists"),observed(g,OWNER+".exists"),observed(g,OWNER+".position"),observed(g,OWNER+".name")));
    }
    static String writeAnchor(Graph g){
        ProjectIdentity.snapshot(g);g.require(OWNER);g.require("deviceProbe");
        if(!Boolean.TRUE.equals(read(g,OWNER+".isPinned"))||!Boolean.TRUE.equals(read(g,"deviceProbe.isPinned")))throw new IllegalArgumentException("DEVICE_NOT_PINNED");
        if(!Boolean.TRUE.equals(read(g,OWNER+".equals.deviceProbe")))throw new IllegalArgumentException("DEVICE_IDENTITY_MISMATCH");
        return g.json.toJson(List.of(observed(g,ProjectIdentity.ROOT+".channelId"),observed(g,ProjectIdentity.ROOT+".exists"),observed(g,OWNER+".channel.channelId"),observed(g,OWNER+".channel.exists"),observed(g,OWNER+".exists"),observed(g,OWNER+".position"),observed(g,OWNER+".isPinned"),observed(g,"deviceProbe.channel.channelId"),observed(g,"deviceProbe.channel.exists"),observed(g,"deviceProbe.exists"),observed(g,"deviceProbe.position"),observed(g,"deviceProbe.isPinned"),observed(g,OWNER+".equals.deviceProbe")));
    }
    static Map<String,Object> metadata(Graph g){return Map.of("name",read(g,OWNER+".presetName"),"category",read(g,OWNER+".presetCategory"),"creator",read(g,OWNER+".presetCreator"));}
    Map<String,Object> state(Graph g){
        Map<String,Object> out=new LinkedHashMap<>(ProjectIdentity.snapshot(g));String key=catalogOwner(g);out.put("deviceName",read(g,OWNER+".name"));out.put("trackId",read(g,OWNER+".channel.channelId"));out.put("devicePosition",read(g,OWNER+".position"));out.put("metadata",metadata(g));
        List<Object> frame=new ArrayList<>(List.of(key,observed(g,OWNER+".presetName"),observed(g,OWNER+".presetCategory"),observed(g,OWNER+".presetCreator"),g.revisions.getOrDefault(OWNER+".parameters",0L)));
        Map<String,Object> lists=new LinkedHashMap<>();for(String name:new TreeSet<>(LISTS)){Catalog c=catalogs.get(name);boolean ready=c.names!=null&&key.equals(c.ownerKey);Map<String,Object> info=new LinkedHashMap<>();info.put("ready",ready);info.put("totalItems",ready?c.total:null);info.put("retainedItems",ready?c.names.length:null);info.put("complete",ready?c.total==c.names.length:null);info.put("revision",c.revision);info.put("initFailed",c.failed);lists.put(name,info);frame.add(List.of(name,c.revision,ready));}
        if(!key.equals(catalogOwner(g))||!out.get("metadata").equals(metadata(g)))throw new IllegalArgumentException("PRESET_METADATA_NOT_READY");
        out.put("catalogs",lists);out.put("context",g.json.toJson(frame));out.put("legacyApi",true);out.put("readAt",System.currentTimeMillis());return out;
    }
    Map<String,Object> window(Graph g,String list,int offset,int limit){
        if(!LISTS.contains(list)||offset<0||limit<1||limit>MAX_PAGE)throw new IllegalArgumentException("INVALID_ARGUMENTS");
        Map<String,Object> s=state(g);Catalog c=catalogs.get(list);if(c.names==null||!catalogOwner(g).equals(c.ownerKey))throw new IllegalArgumentException("PRESET_CATALOG_NOT_READY");
        if(offset>c.names.length||offset==c.names.length&&offset!=0)throw new IllegalArgumentException("PRESET_INDEX_OUT_OF_RANGE");
        List<Object> items=new ArrayList<>();for(int i=offset;i<Math.min(c.names.length,(long)offset+limit);i++)items.add(Map.of("index",i,"name",c.names[i]));
        return Map.of("list",list,"offset",offset,"totalItems",c.total,"retainedItems",c.names.length,"complete",c.total==c.names.length&&offset==0&&items.size()==c.total,"truncated",c.total>c.names.length,"items",items,"context",s.get("context"));
    }
    static String text(JsonObject r,String key){if(!r.has(key)||!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");return r.get(key).getAsString();}
    @SuppressWarnings("deprecation")
    static void dispatch(Device d,String action,int index){switch(action){
        case "loadIndex"->d.loadPreset(index);case "nextPreset"->d.switchToNextPreset();case "previousPreset"->d.switchToPreviousPreset();
        case "categoryIndex"->d.setPresetCategory(index);case "nextCategory"->d.switchToNextPresetCategory();case "previousCategory"->d.switchToPreviousPresetCategory();
        case "creatorIndex"->d.setPresetCreator(index);case "nextCreator"->d.switchToNextPresetCreator();case "previousCreator"->d.switchToPreviousPresetCreator();default->throw new IllegalArgumentException("INVALID_ARGUMENTS");}}
    final class Operation {
        final Graph g;final String action,field,path,anchor;final Map<String,Object> before;final String previous,expected;final long initialRevision,startTick;long lastTick;int passes;boolean done,verified,dry,dispatched,unknown;String failure;Map<String,Object> actual;
        Operation(Graph g,JsonObject r,long tick){
            this.g=g;action=text(r,"action");startTick=lastTick=tick;
            if(action.equals("state")||action.equals("catalog")){
                before=action.equals("state")?state(g):window(g,text(r,"list"),BrowserControls.integer(r,"offset"),BrowserControls.integer(r,"limit"));actual=before;field=path=anchor=previous=expected="";initialRevision=0;done=verified=true;return;
            }
            field=FIELD.get(action);if(field==null)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            if(!r.has("confirm")||!BrowserControls.bool(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            before=state(g);if(!before.get("context").equals(text(r,"context")))throw new IllegalArgumentException("STALE_TARGET");
            anchor=writeAnchor(g);Map<String,Object> values=(Map<String,Object>)before.get("metadata");previous=(String)values.get(field);expected=text(r,"expected");
            if(field.equals("name")&&expected.isBlank())throw new IllegalArgumentException("INVALID_PRESET_NAME");
            if(!previous.equals(text(r,"expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");
            path=OWNER+".preset"+Character.toUpperCase(field.charAt(0))+field.substring(1);initialRevision=rev(g,path);
            int index=0;if(action.endsWith("Index")){
                index=BrowserControls.integer(r,"index");String list=field.equals("name")?"presets":field.equals("category")?"categories":"creators";Catalog c=catalogs.get(list);
                if(c.names==null||!catalogOwner(g).equals(c.ownerKey))throw new IllegalArgumentException("PRESET_CATALOG_NOT_READY");
                if(index>=c.names.length)throw new IllegalArgumentException("PRESET_INDEX_OUT_OF_RANGE");if(!Objects.equals(c.names[index],expected))throw new IllegalArgumentException("STALE_PRESET_ITEM");
            }
            dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
            if(!before.get("context").equals(state(g).get("context"))||!anchor.equals(writeAnchor(g)))throw new IllegalArgumentException("STALE_TARGET");
            if(dry){done=true;return;}
            try{dispatched=true;dispatch((Device)g.require(OWNER),action,index);}catch(Exception error){unknown=done=true;failure="PRESET_DISPATCH_UNKNOWN";}
        }
        boolean advance(long tick){
            if(done)return true;if(tick<=startTick||tick==lastTick)return false;lastTick=tick;
            try{
                if(!anchor.equals(writeAnchor(g))){failure="STALE_TARGET";done=true;return true;}
                actual=metadata(g);boolean matches=Objects.equals(actual.get(field),expected)&&rev(g,path)>initialRevision;
                passes=matches?passes+1:0;if(passes>=2){done=verified=true;return true;}return false;
            }catch(Exception error){passes=0;String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];if(code.equals("OBSERVATION_NOT_READY"))return false;failure="PRESET_READBACK_UNAVAILABLE";done=true;return true;}
        }
        Map<String,Object> result(){
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",dry||verified);out.put("verified",verified);out.put("executed",unknown?null:dispatched);out.put("action",action);out.put("before",before);out.put("previous",previous);out.put("requested",expected);out.put("actual",actual);out.put("getterPasses",passes);out.put("legacyApi",true);out.put("verificationScope",Set.of("state","catalog").contains(action)?"public_device_preset_metadata_and_observer_catalogs":"public_device_preset_"+field);out.put("presetContentVerified",false);out.put("resourceIdentityVerified",false);out.put("noAutomaticRetry",true);out.put("state",dry?"DRY_RUN":verified?Set.of("state","catalog").contains(action)?"OBSERVED_STATE_READ":"TARGET_METADATA_VERIFIED":failure==null?"READBACK_MISMATCH":failure);
            if(!dry&&!verified)out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Preset-Metadaten oder Geräteanker bestätigen das angeforderte Ziel nicht.","solution","Gebundenes Device und Metadaten frisch lesen; keine automatische Wiederholung oder Rückstellung."));return out;
        }
    }
}
