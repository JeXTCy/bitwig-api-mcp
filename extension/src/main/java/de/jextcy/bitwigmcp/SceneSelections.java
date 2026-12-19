package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.bitwig.extension.callback.IntegerValueChangedCallback;import com.google.gson.*;import java.util.*;
/** Public Scene selection callbacks; target scope and paged inventory are independent. */
final class SceneSelections {
    static final class Observation {
        int index=-1;String root="";Boolean selected;long revision,observedAt;
        Integer pendingIndex;String pendingRoot;long pageRevision;Boolean pageSelected;
        void prepare(int next,String id){pendingIndex=next;pendingRoot=id;pageRevision=revision;pageSelected=null;selected=null;}
        void finish(){if(pendingIndex!=null&&index==pendingIndex&&pageSelected!=null){selected=pageSelected;root=pendingRoot;pendingIndex=null;pageSelected=null;}}
        void owner(int next){if(pendingIndex!=null){index=next;finish();return;}if(index!=next){if(index>=0||next<0)selected=null;index=next;}}
        void update(int next,String id,boolean value){revision++;observedAt=System.currentTimeMillis();if(pendingIndex!=null){if(id.equals(pendingRoot)&&revision>pageRevision)pageSelected=value;finish();return;}owner(next);root=id;selected=value;}
        boolean ready(int next,String id){return pendingIndex==null&&index==next&&root.equals(id)&&selected!=null&&revision>0;}
    }
    final Map<String,Observation> observations=new LinkedHashMap<>();
    void bind(Graph g,String path){
        Scene scene=(Scene)g.nodes.get(path);Observation o=new Observation();observations.put(path,o);
        scene.sceneIndex().markInterested();scene.sceneIndex().addValueObserver((IntegerValueChangedCallback)o::owner);
        scene.addIsSelectedInEditorObserver(value->{Object root=g.nodes.get(ProjectIdentity.ROOT+".channelId");String id=root instanceof StringValue v?v.get():"";o.update(scene.sceneIndex().get(),id,value);});
    }
    static int size(Graph g){Object object=g.nodes.get("scenes");if(!(object instanceof SceneBank bank))throw new IllegalArgumentException("SCENE_BANK_NOT_BOUND");int size=bank.getSizeOfBank(),capacity=bank.getCapacityOfBank();if(size<0||size>16||size>capacity||capacity>256)throw new IllegalArgumentException("SCENE_BANK_NOT_BOUND");return size;}
    void register(Graph g){for(int i=0;i<size(g);i++)bind(g,"scenes."+i);bind(g,"sceneSource.scene");}
    void preparePage(Graph g,String path,int offset){
        String root=(String)ProjectIdentity.snapshot(g).get("projectRootId");
        if(path.equals("scenes.scrollPosition")){int size=size(g);for(int i=0;i<size;i++)if(!observations.containsKey("scenes."+i))throw new IllegalArgumentException("OBSERVATION_NOT_READY");for(int i=0;i<size;i++)observations.get("scenes."+i).prepare(offset+i,root);}
        else if(path.equals("sceneSource.bank.scrollPosition")){if(!observations.containsKey("sceneSource.scene"))throw new IllegalArgumentException("OBSERVATION_NOT_READY");observations.get("sceneSource.scene").prepare(offset,root);}
    }
    Map<String,Object> read(Graph g,String path){
        Scene scene=(Scene)g.require(path);int index=scene.sceneIndex().get();String root=(String)ProjectIdentity.snapshot(g).get("projectRootId");Observation o=observations.get(path);
        if(o==null||!o.ready(index,root))throw new IllegalArgumentException("OBSERVATION_NOT_READY: "+path+" expectedIndex="+index+" callbackIndex="+(o==null?-1:o.index)+" selected="+(o==null?null:o.selected)+" revision="+(o==null?0:o.revision)+" rootMatches="+(o!=null&&o.root.equals(root)));
        return Map.of("sceneIndex",index,"selected",o.selected,"revision",o.revision,"observedAt",o.observedAt,"source","public_scene_selection_observer","scopePath",path);
    }
    Map<String,Object> window(Graph g,JsonObject r){
        ProjectIdentity.check(g,r);int count=((Number)g.read("scenes.itemCount","normalized")).intValue(),offset=((Number)g.read("scenes.scrollPosition","normalized")).intValue();
        if(!r.has("expectedItems")||count!=r.get("expectedCount").getAsInt()||offset!=r.get("expectedOffset").getAsInt())throw new IllegalArgumentException("SNAPSHOT_INCOMPLETE");
        JsonArray expected=r.getAsJsonArray("expectedItems");if(expected.size()!=Math.min(size(g),count-offset)||offset<0||offset>=count)throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        List<Object> items=new ArrayList<>();for(int i=0;i<expected.size();i++){String path="scenes."+i;JsonObject before=expected.get(i).getAsJsonObject();
            if(!Boolean.TRUE.equals(g.read(path+".exists","normalized")))throw new IllegalArgumentException("STALE_TARGET");
            for(String field:List.of("sceneIndex","name","color","clipCount"))if(!before.has(field)||!Extension.equal(g.read(path+"."+field,"normalized"),Extension.plain(before.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
            Map<String,Object> observed=read(g,path);if(((Number)observed.get("sceneIndex")).intValue()!=offset+i)throw new IllegalArgumentException("STALE_TARGET");items.add(observed);
        }
        return Map.of("items",items,"count",count,"offset",offset,"identity",ProjectIdentity.snapshot(g),"readAt",System.currentTimeMillis());
    }
    Map<String,Object> guard(Graph g,JsonObject r){
        if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");if(!r.has("beforeScene"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        JsonObject expected=r.getAsJsonObject("beforeScene");ProjectIdentity.check(g,expected);Map<String,Object> actual=SceneStructureScopes.snapshot(g,"sceneSource");
        for(String field:List.of("project","projectRootId","sceneCount","offset","exists","sceneIndex","name","color","clipCount"))if(!expected.has(field)||!Extension.equal(actual.get(field),Extension.plain(expected.get(field)),0))throw new IllegalArgumentException("STALE_TARGET");
        if(!Boolean.TRUE.equals(actual.get("exists")))throw new IllegalArgumentException("SCENE_NOT_FOUND");return r.has("observationPath")?fixedRead(g,Extension.str(r,"observationPath",""),actual):boundRead(g);
    }
    Map<String,Object> boundRead(Graph g){
        try{return read(g,"sceneSource.scene");}catch(IllegalArgumentException e){if(!e.getMessage().startsWith("OBSERVATION_NOT_READY"))throw e;}
        Map<String,Object> actual=SceneStructureScopes.snapshot(g,"sceneSource");int index=((Number)actual.get("sceneIndex")).intValue(),offset=((Number)g.read("scenes.scrollPosition","normalized")).intValue();
        if(index<offset||index>=offset+size(g))throw new IllegalArgumentException("OBSERVATION_NOT_READY: source callback unavailable and target outside independent observed scene window");return fixedRead(g,"scenes."+(index-offset),actual);
    }
    Map<String,Object> fixedRead(Graph g,String path,Map<String,Object> source){
        if(path.equals("sceneSource.scene"))return read(g,path);
        if(!path.matches("scenes\\.(?:[0-9]|1[0-5])")||!Boolean.TRUE.equals(g.read(path+".exists","normalized"))||!Extension.equal(g.read("scenes.itemCount","normalized"),source.get("sceneCount"),0))throw new IllegalArgumentException("STALE_TARGET");
        for(String field:List.of("sceneIndex","name","color","clipCount"))if(!Extension.equal(g.read(path+"."+field,"normalized"),source.get(field),0))throw new IllegalArgumentException("STALE_TARGET");return read(g,path);
    }
    Map<String,Object> targetState(Graph g,JsonObject r,long beforeRevision,boolean unchanged){
        try{Map<String,Object> observed=guard(g,r);boolean ok=Boolean.TRUE.equals(observed.get("selected"))&&(unchanged||((Number)observed.get("revision")).longValue()>beforeRevision);
            return Map.of("success",ok,"verified",ok,"state",ok?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH","observation",observed);
        }catch(IllegalArgumentException e){return Map.of("success",false,"verified",false,"state","READBACK_FAILED","error",Map.of("code",e.getMessage().split(":")[0],"message","Scene-Auswahlkontext oder Observer nach Dispatch nicht bestätigt."));}
    }
    static Map<String,Object> dispatch(Scene scene){
        try{scene.selectInEditor();return Map.of("success",false,"verified",false,"executed",true,"state","COMMAND_EXECUTED","apiCall","Scene.selectInEditor");}
        catch(RuntimeException e){Map<String,Object> r=new LinkedHashMap<>();r.put("success",false);r.put("verified",false);r.put("executed",null);r.put("executionUnknown",true);r.put("state","EXECUTION_UNKNOWN");r.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Scene-Auswahl warf Exception; tatsächliche Auswahl neu lesen, nicht wiederholen."));return r;}
    }
}
