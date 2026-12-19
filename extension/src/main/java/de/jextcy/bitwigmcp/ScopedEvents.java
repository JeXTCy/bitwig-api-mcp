package de.jextcy.bitwigmcp;

import java.util.*;
import java.util.function.Supplier;

/** Current public getters around a payload, not an atomic project snapshot. */
final class ScopedEvents {
    private record Identity(Object name,Object root,long nameRevision,long rootRevision) {}
    private static Identity identity(Graph graph) {
        String namePath="application.projectName",rootPath="project.getRootTrackGroup.channelId";
        Object name=graph.read(namePath,"normalized"),root=graph.read(rootPath,"normalized");
        Long nameRevision=graph.revisions.get(namePath),rootRevision=graph.revisions.get(rootPath);
        if(!(name instanceof String)||!(root instanceof String id)||id.isBlank()||nameRevision==null||nameRevision<1||rootRevision==null||rootRevision<1)throw new IllegalArgumentException("PROJECT_NOT_READY");
        return new Identity(name,root,nameRevision,rootRevision);
    }
    static Map<String,Object> scope(Graph graph,Supplier<Map<String,Object>> read) {
        Identity before=identity(graph);
        Map<String,Object> payload=new LinkedHashMap<>(read.get());
        if(!before.equals(identity(graph)))throw new IllegalArgumentException("STALE_PROJECT");
        if(payload.containsKey("readAt"))payload.put("valueReadAt",payload.get("readAt"));payload.put("readAt",System.currentTimeMillis());
        payload.put("projectName",before.name());payload.put("projectRootId",before.root());payload.put("projectNameRevision",before.nameRevision());payload.put("projectRootRevision",before.rootRevision());payload.put("scopeVerified",true);payload.put("atomic",false);payload.put("schemaVersion",1);
        return payload;
    }
    static Map<String,Object> value(Graph graph,String path) {
        return scope(graph,()->{Map<String,Object> payload=new LinkedHashMap<>(graph.value(path,"normalized"));payload.put("source","public_api_observer_and_current_getters");return payload;});
    }
}
