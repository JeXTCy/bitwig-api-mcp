package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Proxy;import java.util.*;
final class LauncherScopesTest {
    static Graph fixture(){
        Graph g=new Graph();g.register("application.projectName",GraphTest.observedValue(StringValue.class,"New 1"),0);
        for(String key:LauncherScopes.KEYS){boolean source=key.equals("launcherSource");g.register(key+".track.exists",GraphTest.observedValue(BooleanValue.class,true),0);g.register(key+".track.channelId",GraphTest.observedValue(StringValue.class,source?"a":"b"),0);g.register(key+".track.isPinned",GraphTest.observedValue(BooleanValue.class,true),0);g.register(key+".bank.itemCount",GraphTest.observedValue(IntegerValue.class,20),0);g.register(key+".bank.scrollPosition",GraphTest.observedValue(IntegerValue.class,source?17:3),0);
            for(String f:LauncherScopes.FIELDS){Class<?> type=BooleanValue.class;Object value=false;if(f.equals("exists"))value=true;else if(f.equals("hasContent"))value=source;else if(f.equals("name")){type=StringValue.class;value=source?"Pattern":"";}else if(f.equals("sceneIndex")){type=IntegerValue.class;value=source?17:3;}else if(f.equals("color")){type=ColorValue.class;value=null;}g.register(key+".slot."+f,GraphTest.observedValue(type,value),0);}
        }return g;
    }
    static void run(){
        Graph colorGraph=new Graph();com.bitwig.extension.api.Color nativeColor=com.bitwig.extension.api.Color.fromRGB255(255,65,60);int[] colorCalls={0};
        colorGraph.nodes.put("launcherSource.slot.color",Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{ColorValue.class},(p,m,a)->m.getName().equals("get")?nativeColor:null));
        colorGraph.nodes.put("launcherTarget.slot.color",Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{SettableColorValue.class},(p,m,a)->{if(!m.getName().equals("set")||a.length!=1||a[0]!=nativeColor)throw new AssertionError("Native Color was converted to float RGBA");colorCalls[0]++;return null;}));
        LauncherScopes.preserveColor(colorGraph,nativeColor);if(colorCalls[0]!=1)throw new AssertionError("Native Color transfer repeated");
        Graph g=fixture();JsonObject request=new JsonObject();request.addProperty("confirm",true);request.addProperty("action","copy");request.add("beforeSource",g.json.toJsonTree(LauncherScopes.snapshot(g,"launcherSource")));request.add("beforeTarget",g.json.toJsonTree(LauncherScopes.snapshot(g,"launcherTarget")));
        int[] calls={0};InsertionPoint insertion=(InsertionPoint)Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{InsertionPoint.class},(p,m,a)->{if(m.getName().equals("copySlotsOrScenes")||m.getName().equals("moveSlotsOrScenes"))calls[0]++;else throw new AssertionError("Unexpected insertion method");return null;});
        for(String scope:LauncherScopes.KEYS)g.nodes.put(scope+".slot",Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{ClipLauncherSlot.class},(p,m,a)->{if(m.getName().equals("exists"))return GraphTest.observedValue(BooleanValue.class,true);if(m.getName().equals("replaceInsertionPoint"))return insertion;throw new AssertionError("Deprecated or unexpected slot method");}));
        request.addProperty("dryRun",true);if(!Boolean.FALSE.equals(LauncherScopes.dispatch(g,request).get("executed"))||calls[0]!=0)throw new AssertionError("Dry run dispatched copy");
        JsonObject stale=request.deepCopy();stale.getAsJsonObject("beforeTarget").addProperty("sceneIndex",4);try{LauncherScopes.dispatch(g,stale);throw new AssertionError("Stale identity accepted");}catch(IllegalArgumentException expected){}
        JsonObject changed=request.deepCopy();changed.getAsJsonObject("beforeSource").addProperty("name","other");try{LauncherScopes.dispatch(g,changed);throw new AssertionError("Changed name accepted");}catch(IllegalArgumentException expected){}
        JsonObject missing=request.deepCopy();missing.getAsJsonObject("beforeSource").remove("color");try{LauncherScopes.dispatch(g,missing);throw new AssertionError("Incomplete native guards accepted");}catch(IllegalArgumentException expected){}
        request.addProperty("dryRun",false);if(!Boolean.TRUE.equals(LauncherScopes.dispatch(g,request).get("executed"))||calls[0]!=1)throw new AssertionError("Copy did not dispatch exactly once");
        InsertionPoint uncertain=(InsertionPoint)Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{InsertionPoint.class},(p,m,a)->{calls[0]++;throw new IllegalStateException();});
        g.nodes.put("launcherTarget.slot",Proxy.newProxyInstance(LauncherScopesTest.class.getClassLoader(),new Class[]{ClipLauncherSlot.class},(p,m,a)->{if(m.getName().equals("exists"))return GraphTest.observedValue(BooleanValue.class,true);if(m.getName().equals("replaceInsertionPoint"))return uncertain;throw new AssertionError("Unexpected slot method");}));var unknown=LauncherScopes.dispatch(g,request);if(unknown.get("executed")!=null||!Boolean.TRUE.equals(unknown.get("executionUnknown"))||calls[0]!=2)throw new AssertionError("Unknown copy retried or misreported");
        request.addProperty("action","move");LauncherScopes.dispatch(g,request);if(!g.trackNoteBindingInvalidated||calls[0]!=3)throw new AssertionError("Unknown move did not invalidate binding once");
        Graph dryMove=fixture();JsonObject dryRequest=request.deepCopy();dryRequest.addProperty("dryRun",true);LauncherScopes.dispatch(dryMove,dryRequest);if(dryMove.trackNoteBindingInvalidated)throw new AssertionError("Dry move invalidated binding");
        System.out.println("LauncherScopesTest PASS: independent identities, complete controller preflight, dry run, one dispatch, uncertainty");
    }
}
