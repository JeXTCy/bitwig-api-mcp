package de.jextcy.bitwigmcp;
import java.lang.reflect.Method;import java.util.*;import com.google.gson.*;

/** Public getter result and observed source binding; no mutation or result-entity identity proof. */
final class QueryResults {
 static final class Scope {
  final Graph graph;final String path,root,context;final Object rootObject,target,receiver;final long rootRevision;
  final Map<String,Object> ancestors=new LinkedHashMap<>();
  Scope(Graph g,String p){graph=g;path=p;target=g.require(p);receiver=Graph.valueObject(target);rootObject=g.nodes.get(LaterReadback.ROOT);root=NoteGridScopes.root(g);rootRevision=g.revisions.getOrDefault(LaterReadback.ROOT,0L);context=g.context(p);
   for(String q=p;!q.isEmpty();){if(g.nodes.containsKey(q))ancestors.put(q,g.nodes.get(q));int end=q.lastIndexOf('.');if(end<0)break;q=q.substring(0,end);}check();
  }
  void check(){
   if(graph.nodes.get(LaterReadback.ROOT)!=rootObject||graph.revisions.getOrDefault(LaterReadback.ROOT,0L)!=rootRevision||!root.equals(NoteGridScopes.root(graph))||graph.require(path)!=target||Graph.valueObject(target)!=receiver||!context.equals(graph.context(path)))throw new IllegalArgumentException("STALE_TARGET");
   for(var e:ancestors.entrySet())if(graph.nodes.get(e.getKey())!=e.getValue())throw new IllegalArgumentException("STALE_TARGET");
   // Context getters themselves may deliver a new project observation.
   if(graph.nodes.get(LaterReadback.ROOT)!=rootObject||graph.revisions.getOrDefault(LaterReadback.ROOT,0L)!=rootRevision||!root.equals(NoteGridScopes.root(graph)))throw new IllegalArgumentException("STALE_TARGET");
  }
 }
 static Map<String,Object> receipt(Graph graph,JsonObject request)throws Exception{
  String path=Extension.str(request,"path","");JsonArray args=request.has("args")?request.getAsJsonArray("args"):new JsonArray();
  Method method=graph.resolveMethod(path,Extension.str(request,"method",""),args,Extension.str(request,"signature",""));
  if(!Graph.queryMethod(method))throw new IllegalArgumentException("QUERY_NOT_READ_ONLY");
  // Prepare before scope getters as well: all public method arguments must be valid before requested entry.
  MethodArguments.prepare(graph,method,args);Scope scope=new Scope(graph,path);
  Object raw=graph.invokeRaw(path,method,args);scope.check();Map<String,Object> bindings=new LinkedHashMap<>();Object data=graph.planResult(path,method,raw,bindings);scope.check();graph.nodes.putAll(bindings);
  Map<String,Object> out=new LinkedHashMap<>();out.put("success",true);out.put("verified",true);out.put("executed",true);out.put("executionUnknown",false);out.put("state","PUBLIC_QUERY_RESULT_READ");out.put("data",data);out.put("target",path);out.put("apiCall",method.toGenericString());out.put("projectRootId",scope.root);out.put("context",scope.context);out.put("sourceBindingVerified",true);out.put("resultIdentityVerified",false);out.put("mutationStateVerified",false);out.put("atomic",false);out.put("readAt",System.currentTimeMillis());out.put("verificationScope","public_readonly_query_return_and_observed_source_binding");out.put("executionScope","requested_public_getter_only");
  if(graph.evidence!=null){out.put("enteredApiCalls",graph.evidence.entered);out.put("returnedApiCalls",graph.evidence.returned);out.put("apiEffects",graph.evidence.effects.stream().map(e->new LinkedHashMap<>(e)).toList());}
  return out;
 }
}
