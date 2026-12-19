package de.jextcy.bitwigmcp;
import java.util.*;

/** Diagnostic-only shadow build of the exact frozen production classes. */
public final class ObservationQueueDiagnosticsTest {
 static void need(boolean ok,String reason){if(!ok)throw new AssertionError(reason);}
 public static void main(String[] args)throws Exception{
  Graph original=new Extension(new Definition(),null).graph;
  Map<String,Object> baseline=original.observationQueueStatus();need(baseline.get("pending").equals(0),"initial pending");
  for(int i=0;i<2048;i++)original.bump("fixture."+i);
  original.bump("fixture.0");need(original.droppedChangeNotifications==0&&!original.eventObservationGap,"coalesced callback changed guard");
  original.bump("fixture.2048");need(original.droppedChangeNotifications==1&&original.eventObservationGap,"overflow guard changed");
  need(original.revisions.get("fixture.2048")==1L&&!original.changed.contains("fixture.2048"),"production semantics changed");
  Map<String,Object> a=original.observationQueueStatus(),b=original.observationQueueStatus();need(a.equals(b),"reader mutated diagnostics");
  need(a.get("capacity").equals(2048)&&a.get("pendingHighWater").equals(2048)&&a.get("droppedChangeNotifications").equals(1L),"wrong counters");
  original.changed.clear();need(original.eventObservationGap,"reader or drain reset safety gap");
  need(original.observationQueueStatus().get("pendingHighWater").equals(2048),"high water lost");
  try(var f=new TrackBankWindowTest.Fixture()){
   for(int i=0;i<2049;i++)f.g.bump("fixture."+i);
   var out=f.run("diagnostic-gap-still-fail-closed",f.state("tracks",false));
   need(!out.get("verified").getAsBoolean()&&!out.get("executed").getAsBoolean(),"diagnostics weakened native preflight");
   need(out.getAsJsonObject("error").get("code").getAsString().equals("OBSERVATION_GAP"),"wrong guard result");
   need(f.writes()==0,"fixture dispatched write");
  }
  System.out.println("ObservationQueueDiagnosticsTest PASS: counters exact, pure read, capacity/gap guard unchanged, real track dispatcher refuses gap");
 }
}
