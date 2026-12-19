package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import java.util.*;
/** Explicit init windows, observable extents and separately configured controls. */
final class InitRegistration {
 static void need(boolean ok,String code){if(!ok)throw new IllegalArgumentException(code);}
 static <T>List<T> window(Graph g,String path,Bank bank,int limit,Class<T> type){
  need(limit>=0&&limit<=256,"INIT_WINDOW_INVALID");var bounds=BankRegistration.bounds(bank);int count=Math.min(bounds.size(),limit);List<T> items=new ArrayList<>();
  for(int i=0;i<count;i++){Object item=BankRegistration.item(bank,i,bounds.size());need(type.isInstance(item),"INIT_ITEM_BINDING_INVALID");items.add(type.cast(item));}
  need(bounds.equals(BankRegistration.bounds(bank)),"BANK_WINDOW_CHANGED");
  if(count<bounds.size()&&g.initializationWarnings.size()<100)g.initializationWarnings.add("INIT_WINDOW_PARTIAL:"+path+":"+count+"/"+bounds.size());
  g.initDimensions.put(path,Map.of("extentSource","public_bank_size","actualCountKnown",true,"actualSize",bounds.size(),"capacity",bounds.capacity(),"configuredLimit",limit,"registeredCount",count,"complete",count==bounds.size()));return List.copyOf(items);
 }
 static void bank(Graph g,String path,Bank bank,int limit,int depth,Class<?> type){List<?> items=window(g,path,bank,limit,type);for(int i=0;i<items.size();i++)g.register(path+"."+i,items.get(i),depth);}
 static int parameterCount(ParameterBank bank){final int count;try{count=bank.getParameterCount();}catch(RuntimeException e){throw new BankRegistration.ReadUnknown();}need(count>=0,"INIT_PARAMETER_COUNT_INVALID");return count;}
 static void parameters(Graph g,String path,ParameterBank bank,int limit,int depth){
  need(limit>=0&&limit<=256,"INIT_WINDOW_INVALID");int actual=parameterCount(bank),count=Math.min(actual,limit);List<Parameter> items=new ArrayList<>();
  for(int i=0;i<count;i++){Parameter parameter;try{parameter=bank.getParameter(i);}catch(RuntimeException e){throw new BankRegistration.ReadUnknown();}need(parameter!=null,"INIT_ITEM_BINDING_INVALID");items.add(parameter);}
  need(actual==parameterCount(bank),"INIT_PARAMETER_COUNT_CHANGED");if(count<actual&&g.initializationWarnings.size()<100)g.initializationWarnings.add("INIT_PARAMETER_WINDOW_PARTIAL:"+path+":"+count+"/"+actual);
  for(int i=0;i<items.size();i++)g.register(path+"."+i,items.get(i),depth);
  g.initDimensions.put(path,Map.of("extentSource","public_parameter_count","actualCountKnown",true,"actualCount",actual,"configuredLimit",limit,"registeredCount",count,"complete",count==actual));
 }
 static void controls(Graph g,String path,UserControlBank bank,int configuredCount,int depth){
  // UserControlBank has no public count getter. Bound only by the same explicit
  // count passed to ControllerHost.createUserControls; do not invent a readback.
  need(configuredCount>=0&&configuredCount<=256,"INIT_WINDOW_INVALID");List<Parameter> items=new ArrayList<>();
  for(int i=0;i<configuredCount;i++){Parameter control;try{control=bank.getControl(i);}catch(RuntimeException e){throw new BankRegistration.ReadUnknown();}need(control!=null,"INIT_ITEM_BINDING_INVALID");items.add(control);}
  for(int i=0;i<items.size();i++)g.register(path+"."+i,items.get(i),depth);
  g.initDimensions.put(path,Map.of("extentSource","configured_factory_argument_only","actualCountKnown",false,"configuredLimit",configuredCount,"registeredCount",items.size(),"countGetterSupported",false));
 }
}
