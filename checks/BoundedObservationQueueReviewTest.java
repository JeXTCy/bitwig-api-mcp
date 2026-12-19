package de.jextcy.bitwigmcp;
public final class BoundedObservationQueueReviewTest {
 static int checks;
 static void need(boolean value,String why){checks++;if(!value)throw new AssertionError(why);}
 static void burst(Graph g,int n){for(int i=0;i<n;i++)g.bump("review.burst."+i);}
 public static void main(String[] args)throws Exception{
  Graph g=new Graph();need(Graph.EVENT_PATH_CAPACITY==72002,"capacity derivation changed");
  burst(g,Graph.EVENT_PATH_CAPACITY);need(!g.eventObservationGap&&g.changed.size()==72002&&g.droppedChangeNotifications==0,"valid capacity lost paths");
  g.bump("review.burst.0");need(!g.eventObservationGap&&g.revisions.get("review.burst.0")==2L,"coalescing failed");
  g.bump("one.extra.path");need(g.eventObservationGap&&g.changed.size()==72002&&g.droppedChangeNotifications==1,"real overflow bypassed");
  need(g.revisions.get("one.extra.path")==1L&&!g.changed.contains("one.extra.path"),"overflow revision evidence changed");
  g.observationQueueStatus();need(g.eventObservationGap,"diagnostic cleared hold");g.droppedChangeNotifications=Long.MAX_VALUE;g.bump("second.extra.path");need(g.droppedChangeNotifications==Long.MAX_VALUE,"counter overflow");
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.state("tracks",false);f.e.execute(r);need(f.e.pending!=null,"reader not pending");burst(f.g,2049);need(!f.g.eventObservationGap,"old bound still used");
   f.tick(1);need(f.e.pending!=null,"first tick falsely verified");f.tick(2);var out=f.finish("bounded-burst-read",r);
   need(out.get("verified").getAsBoolean()&&f.writes()==0&&out.get("getterPasses").getAsInt()==2,"independent later getters failed");
  }
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.request("tracks",16);f.onSet=()->burst(f.g,2049);f.e.execute(r);f.tick(1);f.tick(2);var out=f.finish("bounded-burst-write",r);
   need(out.get("verified").getAsBoolean()&&out.get("executed").getAsBoolean()&&f.writes()==1,"mutation repeated or unverified");
  }
  try(var f=new TrackBankWindowTest.Fixture()){
   var r=f.state("tracks",false);f.e.execute(r);burst(f.g,Graph.EVENT_PATH_CAPACITY+1);f.tick(1);var out=f.finish("real-overflow-still-held",r);
   need(!out.get("verified").getAsBoolean()&&out.get("state").getAsString().equals("OBSERVATION_GAP"),"real gap accepted");
  }
  System.out.println("BoundedObservationQueueReviewTest PASS checks="+checks+" oldBurstLossAvoided=true realOverflowStillHeld=true nativeBitwigVerified=false");
 }
}
