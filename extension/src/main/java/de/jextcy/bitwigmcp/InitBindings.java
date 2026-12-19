package de.jextcy.bitwigmcp;

import com.google.gson.*;
import java.io.*;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Trusted build-time file; no network request can create API objects after init. */
final class InitBindings {
    static void load(Graph graph,Object host) {
        try(InputStream stream=InitBindings.class.getResourceAsStream("/binding-plan.json")) {
            if(stream==null)return;
            JsonArray entries=JsonParser.parseReader(new InputStreamReader(stream,StandardCharsets.UTF_8)).getAsJsonObject().getAsJsonArray("bindings");
            if(entries.size()>128)throw new IllegalArgumentException("Binding plan limit");
            for(JsonElement element:entries) {
                JsonObject e=element.getAsJsonObject();String path=e.get("path").getAsString();
                try {
                    String parent=e.get("parent").getAsString();Object object=parent.equals("host")?host:graph.nodes.get(parent);
                    if(object==null||graph.nodes.containsKey(path))throw new IllegalArgumentException("Parent missing or duplicate path");
                    JsonArray args=e.getAsJsonArray("args");String name=e.get("method").getAsString();
                    List<Method> methods=Graph.methods(object).stream().filter(m->m.getName().equals(name)&&m.getParameterCount()==args.size()&&m.getReturnType().getName().startsWith(Graph.API)&&!m.isAnnotationPresent(Deprecated.class)).toList();
                    if(e.has("signature"))methods=methods.stream().filter(m->m.toGenericString().equals(e.get("signature").getAsString())).toList();
                    if(methods.size()!=1)throw new IllegalArgumentException("Factory absent or ambiguous; exact signature required");
                    Method method=methods.get(0);Object[] converted=new Object[args.size()];
                    for(int i=0;i<args.size();i++) {
                        Class<?> type=method.getParameterTypes()[i];JsonElement arg=args.get(i);
                        if(type.getName().startsWith(Graph.API)&&!type.isEnum()){converted[i]=graph.nodes.get(arg.getAsJsonObject().get("handle").getAsString());if(converted[i]==null||!type.isInstance(converted[i]))throw new IllegalArgumentException("Invalid init handle");}
                        else {if(!Graph.supported(type))throw new IllegalArgumentException("Unsupported argument type");converted[i]=graph.convert(arg,type);}
                    }
                    int depth=e.has("depth")?e.get("depth").getAsInt():3;if(depth<0||depth>5)throw new IllegalArgumentException("Depth out of range");
                    graph.register(path,method.invoke(object,converted),depth);
                }catch(Exception error){graph.initializationWarnings.add("INIT_BINDING_FAILED: "+path+": "+error.getClass().getSimpleName());}
            }
        }catch(Exception error){graph.initializationWarnings.add("BINDING_PLAN_FAILED: "+error.getClass().getSimpleName());}
    }
}
