package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import java.util.*;
/** Public bank size bounds every item lookup; capacity is never an item count. */
final class BankRegistration {
 record Bounds(int size,int capacity){}
 static final class ReadUnknown extends IllegalArgumentException {ReadUnknown(){super("GUARD_READ_UNKNOWN");}}
 static Bounds bounds(Bank bank){
  final int size,capacity;try{size=bank.getSizeOfBank();capacity=bank.getCapacityOfBank();}catch(RuntimeException e){throw new ReadUnknown();}
  if(size<0||capacity<0||size>capacity)throw new IllegalArgumentException("BANK_WINDOW_INVALID");return new Bounds(size,capacity);
 }
 static Object item(Bank bank,int index,int size){if(index<0||index>=size)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");try{return bank.getItemAt(index);}catch(RuntimeException e){throw new ReadUnknown();}}
 static void generic(Graph g,String path,Bank bank,int depth){
  int size=bank instanceof TrackBank t?TrackBankGuards.size(t):bounds(bank).size;
  int visible=Math.min(size,256);if(visible<size&&g.initializationWarnings.size()<100)g.initializationWarnings.add("BANK_REGISTRATION_PARTIAL:"+path+":"+visible+"/"+size);
  for(int i=0;i<visible;i++)g.register(path+"."+i,item(bank,i,size),depth-1);
 }
 static void aliases(Graph g,String prefix,Bank bank,int limit,int depth,Class<?> type){
  Bounds before=bounds(bank);int visible=Math.min(before.size,limit);List<Object> items=new ArrayList<>();
  for(int i=0;i<visible;i++){Object item=item(bank,i,before.size);if(!type.isInstance(item))throw new IllegalArgumentException("BANK_ITEM_BINDING_INVALID");items.add(item);}
  if(!before.equals(bounds(bank)))throw new IllegalArgumentException("BANK_WINDOW_CHANGED");
  if(visible<before.size&&g.initializationWarnings.size()<100)g.initializationWarnings.add("LAUNCHER_ALIAS_WINDOW_PARTIAL:"+prefix+":"+visible+"/"+before.size);
  for(int i=0;i<items.size();i++)g.register(prefix+"."+i,items.get(i),depth);
 }
}
