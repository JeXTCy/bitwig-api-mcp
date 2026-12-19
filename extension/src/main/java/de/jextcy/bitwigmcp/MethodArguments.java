package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.lang.reflect.Array;import java.lang.reflect.Method;import java.math.*;import java.util.UUID;
/** Exact JSON-to-public-signature representation; no undocumented musical range assumptions. */
final class MethodArguments {
 static IllegalArgumentException invalid(){return new IllegalArgumentException("INVALID_ARGUMENTS");}
 static IllegalArgumentException range(){return new IllegalArgumentException("VALUE_OUT_OF_RANGE");}
 static JsonPrimitive primitive(JsonElement value){if(value==null||!value.isJsonPrimitive())throw invalid();return value.getAsJsonPrimitive();}
 static BigDecimal number(JsonElement value){JsonPrimitive p=primitive(value);if(!p.isNumber())throw invalid();try{return p.getAsBigDecimal();}catch(NumberFormatException e){throw range();}}
 static String string(JsonElement value){JsonPrimitive p=primitive(value);if(!p.isString())throw invalid();return p.getAsString();}
 static BigInteger integer(JsonElement value,long min,long max){BigInteger n;try{n=number(value).toBigIntegerExact();}catch(ArithmeticException e){throw invalid();}if(n.compareTo(BigInteger.valueOf(min))<0||n.compareTo(BigInteger.valueOf(max))>0)throw range();return n;}
 static Object convert(Graph graph,JsonElement value,Class<?> type){
  if(value==null||value.isJsonNull())throw invalid();
  if(type.getName().startsWith(Graph.API)&&!type.isEnum()){
   if(!value.isJsonObject()||!value.getAsJsonObject().has("handle"))throw invalid();String path=string(value.getAsJsonObject().get("handle"));if(path.isBlank())throw invalid();Object node=graph.require(path);if(!type.isInstance(node))throw new IllegalArgumentException("INVALID_HANDLE_TYPE");return node;
  }
  if(type.isArray()){if(!value.isJsonArray())throw invalid();JsonArray a=value.getAsJsonArray();Object out=Array.newInstance(type.componentType(),a.size());for(int i=0;i<a.size();i++)Array.set(out,i,convert(graph,a.get(i),type.componentType()));return out;}
  if(type==boolean.class){JsonPrimitive p=primitive(value);if(!p.isBoolean())throw invalid();return p.getAsBoolean();}
  if(type==String.class)return string(value);
  if(type==char.class){String s=string(value);if(s.length()!=1)throw invalid();return s.charAt(0);}
  if(type==byte.class)return integer(value,Byte.MIN_VALUE,Byte.MAX_VALUE).byteValue();
  if(type==short.class)return integer(value,Short.MIN_VALUE,Short.MAX_VALUE).shortValue();
  if(type==int.class)return integer(value,Integer.MIN_VALUE,Integer.MAX_VALUE).intValue();
  if(type==long.class)return integer(value,Long.MIN_VALUE,Long.MAX_VALUE).longValue();
  if(type==double.class||type==Number.class){double d=number(value).doubleValue();if(!Double.isFinite(d))throw range();return d;}
  if(type==float.class){float f=number(value).floatValue();if(!Float.isFinite(f))throw range();return f;}
  if(type==UUID.class){String s=string(value);try{UUID id=UUID.fromString(s);if(!id.toString().equalsIgnoreCase(s))throw invalid();return id;}catch(IllegalArgumentException e){throw invalid();}}
  if(type.isEnum()){String s=string(value);for(Object constant:type.getEnumConstants())if(((Enum<?>)constant).name().equals(s))return constant;throw invalid();}
  throw new IllegalArgumentException("BITWIG_API_UNSUPPORTED");
 }
 static Object[] prepare(Graph graph,Method method,JsonArray args){if(args==null||args.size()!=method.getParameterCount())throw invalid();Object[] out=new Object[args.size()];for(int i=0;i<args.size();i++)out[i]=convert(graph,args.get(i),method.getParameterTypes()[i]);NormalizedInvocations.check(method,args);return out;}
}
