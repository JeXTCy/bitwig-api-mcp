package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.Method;import java.util.*;
/** Documented normalized double setters only; no default/origin, raw-unit or scaled-resolution inference. */
final class NormalizedInvocations {
 static boolean method(Method m){return m.getDeclaringClass()==SettableRangedValue.class&&Set.of("set","setImmediately").contains(m.getName())&&Arrays.equals(m.getParameterTypes(),new Class<?>[]{double.class});}
 static void check(Method m,JsonArray args){if(!method(m))return;double d=MethodArguments.number(args.get(0)).doubleValue();if(!Double.isFinite(d)||d<0||d>1)throw MethodArguments.range();}
 static boolean related(Graph g,String path,Method m,JsonArray args,String verifyPath,String mode,JsonElement expected){return method(m)&&Graph.receiver(g.methodTarget(path,m.getName()),m) instanceof SettableRangedValue&&path.equals(verifyPath)&&mode.equals("normalized")&&expected!=null&&expected.isJsonPrimitive()&&expected.getAsJsonPrimitive().isNumber()&&expected.equals(args.get(0));}
 static final class Binding {
  final Graph graph;final String path;final Object root,target,receiver;final Map<String,Object> ancestors=new LinkedHashMap<>();
  Binding(Graph g,String p){graph=g;path=p;root=g.nodes.get(LaterReadback.ROOT);target=g.require(p);receiver=Graph.valueObject(target);for(String a=p;a.contains(".");){a=a.substring(0,a.lastIndexOf('.'));if(g.nodes.containsKey(a))ancestors.put(a,g.nodes.get(a));}}
  boolean current(){if(graph.nodes.get(LaterReadback.ROOT)!=root||graph.nodes.get(path)!=target||Graph.valueObject(target)!=receiver)return false;for(var e:ancestors.entrySet())if(graph.nodes.get(e.getKey())!=e.getValue())return false;return true;}
 }
}
