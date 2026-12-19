package de.jextcy.bitwigmcp;
import com.google.gson.JsonObject;import java.util.*;
/** Public observed root Channel ID, read and checked in the controller thread. */
final class ProjectIdentity {
    static final String ROOT="project.getRootTrackGroup";
    static Map<String,Object> snapshot(Graph g){
        Object name=g.read("application.projectName","normalized"),id=g.read(ROOT+".channelId","normalized");
        if(!Boolean.TRUE.equals(g.read(ROOT+".exists","normalized"))||!(name instanceof String n)||n.isBlank()||!(id instanceof String s)||s.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        return Map.of("project",name,"projectRootId",id);
    }
    static void check(Graph g,JsonObject expected){
        if(!expected.has("project")||!expected.has("projectRootId")||Extension.str(expected,"projectRootId","").isBlank())throw new IllegalArgumentException("INVALID_PRECONDITIONS");
        Map<String,Object> actual=snapshot(g);
        if(!Objects.equals(actual.get("project"),Extension.str(expected,"project",""))||!Objects.equals(actual.get("projectRootId"),Extension.str(expected,"projectRootId","")))throw new IllegalArgumentException("STALE_TARGET");
    }
}
