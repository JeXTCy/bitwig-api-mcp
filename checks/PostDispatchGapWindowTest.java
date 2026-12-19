package de.jextcy.bitwigmcp;
import com.google.gson.*;

/** Real installed-candidate dispatcher and later read callbacks; offline proxies only. */
public final class PostDispatchGapWindowTest {
 static int checks;
 static void need(boolean value,String message){checks++;if(!value)throw new AssertionError(message);}
 static void burst(Graph g){for(int i=0;i<2049;i++)g.bump("post.dispatch.burst."+i);need(g.eventObservationGap,"burst did not set outbound gap");}
 public static void main(String[] args)throws Exception{
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.state("tracks",false);f.e.execute(r);need(f.e.pending!=null,"reader did not enter later verification");
   need(!f.g.eventObservationGap,"initial reader began with gap");burst(f.g);f.tick(1);
   var out=f.finish("read-gap-after-dispatch",r);
   need(!out.get("verified").getAsBoolean(),"inflight gap falsely verified");
   need(out.get("state").getAsString().equals("OBSERVATION_GAP"),"wrong later error");
   need(!out.get("executed").getAsBoolean()&&f.writes()==0,"read error manufactured a mutation");
   need(f.g.eventObservationGap,"read result cleared known gap");
  }
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.request("tracks",16);f.onSet=()->burst(f.g);f.e.execute(r);
   need(f.writes()==1&&f.e.pending!=null,"offset setter did not return once");f.tick(1);
   var out=f.finish("write-gap-after-dispatch",r);
   need(out.get("executed").getAsBoolean()&&!out.get("verified").getAsBoolean(),"known mutation promoted or erased");
   need(out.get("state").getAsString().equals("OBSERVATION_GAP"),"wrong postwrite gap error");
   need(f.g.trackBankWindows.banks.get("tracks").writesUncertain,"write uncertainty latch lost");
   need(f.writes()==1,"setter repeated");
  }
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.state("tracks",false);f.e.execute(r);f.tick(1);need(f.e.pending!=null,"one later sample counted twice");f.tick(2);
   var out=f.finish("no-gap-control",r);need(out.get("verified").getAsBoolean()&&out.get("getterPasses").getAsInt()==2,"stable control failed");
  }
  System.out.println("PostDispatchGapWindowTest PASS checks="+checks+" pendingGapReproduced=true realDispatcher=true installedArchiveClasses=true nativeBitwigVerified=false");
 }
}
