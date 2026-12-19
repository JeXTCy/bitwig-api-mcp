package de.jextcy.bitwigmcp;

/** Real cc53b7 Graph code, no DAW connection and no simulated success receipt. */
public final class GraphEventGapReproduction {
 public static void main(String[] args){
  Graph g=new Extension(new Definition(),null).graph;
  g.changed.clear();g.eventObservationGap=false;
  for(int i=0;i<2048;i++)g.bump("fixture."+i);
  if(g.changed.size()!=2048||g.eventObservationGap)throw new AssertionError("unexpected bound");
  g.bump("fixture.0");
  if(g.eventObservationGap||g.revisions.get("fixture.0")!=2L)throw new AssertionError("coalescing lost");
  g.bump("fixture.2048");
  if(!g.eventObservationGap||g.changed.contains("fixture.2048")||g.revisions.get("fixture.2048")!=1L)
   throw new AssertionError("overflow not reproduced");
  g.changed.remove("fixture.0");g.bump("fixture.later");
  if(!g.eventObservationGap||!g.changed.contains("fixture.later"))throw new AssertionError("gap not retained");
  System.out.println("GraphEventGapReproduction PASS: 2049th distinct pending path sets OBSERVATION_GAP; native burst size not measured");
 }
}
