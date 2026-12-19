package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import java.util.*;

/** The public indexed Scene binding, not a permanent Bitwig Scene UUID. */
final class SceneNameScope {
    final Graph graph;
    final String scenePath,bankPath,valuePath;
    final Scene scene;
    final SceneBank bank;
    final Object value;
    final Map<String,Object> before=new LinkedHashMap<>();
    final Map<String,Long> revisions=new LinkedHashMap<>();
    boolean stale;

    static SceneNameScope forSet(Graph graph,String path) {
        if(!path.endsWith(".name"))return null;
        String parent=path.substring(0,path.length()-5);
        if(!(graph.nodes.get(parent) instanceof Scene scene))return null;
        if(!(Graph.valueObject(graph.require(path)) instanceof SettableStringValue))throw new IllegalArgumentException("VALUE_NOT_SETTABLE");
        int split=parent.lastIndexOf('.');if(split<0)throw new IllegalArgumentException("SCENE_BANK_NOT_BOUND");
        String prefix=parent.substring(0,split),item=parent.substring(split+1),bankPath;
        int slot;
        if(item.matches("[0-9]+")&&graph.nodes.get(prefix) instanceof SceneBank){bankPath=prefix;try{slot=Integer.parseInt(item);}catch(NumberFormatException e){throw new IllegalArgumentException("INVALID_SCENE_INDEX");}}
        else if(item.equals("scene")&&graph.nodes.get(prefix+".bank") instanceof SceneBank){bankPath=prefix+".bank";slot=0;}
        else throw new IllegalArgumentException("SCENE_BANK_NOT_BOUND");
        SceneBank bank=(SceneBank)graph.nodes.get(bankPath);
        if(slot<0||slot>=bank.getCapacityOfBank())throw new IllegalArgumentException("INVALID_SCENE_INDEX");
        SceneNameScope scope=new SceneNameScope(graph,parent,bankPath,path,scene,bank);
        for(String key:List.of(bankPath+".scrollPosition",bankPath+".itemCount",parent+".sceneIndex",parent+".exists")){
            Object observed=graph.read(key,"normalized");long revision=graph.revisions.getOrDefault(key,0L);
            if(revision<1)throw new IllegalArgumentException("SCENE_SCOPE_NOT_READY");scope.before.put(key,observed);scope.revisions.put(key,revision);
        }
        Object offset=scope.before.get(bankPath+".scrollPosition"),count=scope.before.get(bankPath+".itemCount"),index=scope.before.get(parent+".sceneIndex");
        if(!(offset instanceof Number o)||!(count instanceof Number c)||!(index instanceof Number i)||o.longValue()<0||c.longValue()<1||i.longValue()<0||i.longValue()>=c.longValue()||o.longValue()+slot!=i.longValue()||!Boolean.TRUE.equals(scope.before.get(parent+".exists")))throw new IllegalArgumentException("STALE_TARGET");
        return scope;
    }
    SceneNameScope(Graph graph,String scenePath,String bankPath,String valuePath,Scene scene,SceneBank bank){this.graph=graph;this.scenePath=scenePath;this.bankPath=bankPath;this.valuePath=valuePath;this.scene=scene;this.bank=bank;this.value=graph.nodes.get(valuePath);}
    boolean current() {
        if(stale)return false;
        if(graph.nodes.get(scenePath)!=scene||graph.nodes.get(bankPath)!=bank||graph.nodes.get(valuePath)!=value||!scene.exists().get()){stale=true;return false;}
        for(var entry:before.entrySet())if(!Extension.equal(graph.read(entry.getKey(),"normalized"),entry.getValue(),0)||!revisions.get(entry.getKey()).equals(graph.revisions.getOrDefault(entry.getKey(),0L))){stale=true;return false;}
        return true;
    }
    void describe(Map<String,Object> out){out.put("verificationScope","indexed_scene_name_and_observed_bank_generation");out.put("scenePath",scenePath);out.put("sceneIndex",before.get(scenePath+".sceneIndex"));out.put("sceneIdentityVerified",false);out.put("sceneContentVerified",false);}
}
