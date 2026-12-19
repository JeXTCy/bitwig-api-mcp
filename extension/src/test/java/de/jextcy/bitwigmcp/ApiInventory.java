package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.nio.file.*;
import java.lang.reflect.*;
import java.util.*;

/** Metadata only: reflects official public interfaces without instantiating a Bitwig host. */
public final class ApiInventory {
    static Class<?> type(String name)throws ClassNotFoundException{try{return Class.forName(name,false,ApiInventory.class.getClassLoader());}catch(ClassNotFoundException error){int end=name.lastIndexOf('.');if(end<0)throw error;return Class.forName(name.substring(0,end)+"$"+name.substring(end+1),false,ApiInventory.class.getClassLoader());}}
    static int arity(String input){if(input.isBlank())return 0;int count=1,depth=0;for(char c:input.toCharArray()){if(c=='<'||c=='('||c=='[')depth++;else if(c=='>'||c==')'||c==']')depth--;else if(c==','&&depth==0)count++;}return count;}
    public static void main(String[] args)throws Exception{
        Path path=Path.of(args[0]);JsonObject report=JsonParser.parseString(Files.readString(path)).getAsJsonObject();int matched=0;
        for(JsonElement element:report.getAsJsonArray("methods")){JsonObject row=element.getAsJsonObject();String type=row.get("type").getAsString();try{
            Class<?> owner=type(type);String signature=row.get("signature").getAsString();int open=signature.indexOf('('),close=signature.lastIndexOf(')');String arguments=signature.substring(open+1,close).trim();int arity=arity(arguments);
            if(row.get("method").getAsString().equals(owner.getSimpleName())){row.addProperty("readable",false);row.addProperty("writable",false);row.addProperty("observable",false);row.addProperty("initFactory",true);row.addProperty("classificationSource","installed_public_api_constructor");row.addProperty("matchingOverloads",0);matched++;continue;}
            List<Method> methods=Arrays.stream(owner.getDeclaredMethods()).filter(m->!m.isBridge()&&Modifier.isPublic(m.getModifiers())&&m.getName().equals(row.get("method").getAsString())&&m.getParameterCount()==arity).toList();
            if(methods.isEmpty())throw new IllegalArgumentException("No matching declared method");JsonArray variants=new JsonArray();boolean readable=false,writable=false,observable=Value.class.isAssignableFrom(owner),factory=false;
            for(Method method:methods){boolean instance=!Modifier.isStatic(method.getModifiers());boolean read=instance&&Graph.queryMethod(method),call=instance&&Graph.callable(method),initFactory=method.getName().startsWith("create")&&method.getReturnType().getName().startsWith(Graph.API);readable|=read;writable|=call&&!read;observable|=Value.class.isAssignableFrom(method.getReturnType())||method.getName().contains("Observer");factory|=initFactory;JsonObject variant=new JsonObject();variant.addProperty("signature",method.toGenericString());variant.addProperty("readable",read);variant.addProperty("writable",call&&!read);variant.addProperty("runtimeCallable",call);variant.addProperty("initFactory",initFactory);variant.addProperty("staticMetadata",!instance);variants.add(variant);}
            row.addProperty("readable",readable);row.addProperty("writable",writable);row.addProperty("observable",observable);row.addProperty("initFactory",factory);row.addProperty("classificationSource","installed_public_api_reflection");row.addProperty("matchingOverloads",methods.size());row.add("reflectedMethods",variants);matched++;
        }catch(Throwable error){row.addProperty("classificationSource","local_javadoc_only");row.addProperty("reflectionIssue",error.getClass().getSimpleName());}}
        report.addProperty("reflectedMethodRows",matched);report.addProperty("classificationIsRuntimeVerification",false);Files.writeString(path,new GsonBuilder().setPrettyPrinting().create().toJson(report));
        System.out.println("API metadata: "+matched+"/"+report.get("methodCount").getAsInt()+" rows classified from public interfaces; no live Bitwig verification");
    }
}
