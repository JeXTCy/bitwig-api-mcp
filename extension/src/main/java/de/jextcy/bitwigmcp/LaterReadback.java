package de.jextcy.bitwigmcp;

import java.util.function.BooleanSupplier;

/** Two controller ticks after dispatch, with a latched project/target scope guard. */
final class LaterReadback {
    static final String ROOT = "project.getRootTrackGroup.channelId";
    final Graph graph;
    final String root;
    final long rootRevision, startTick;
    final BooleanSupplier scope, observation;
    long lastTick;
    int passes;
    boolean stale;

    LaterReadback(Graph graph, long tick, BooleanSupplier scope, BooleanSupplier observation) {
        this.graph=graph;this.root=NoteGridScopes.root(graph);
        this.rootRevision=graph.revisions.getOrDefault(ROOT,0L);
        this.startTick=this.lastTick=tick;this.scope=scope;this.observation=observation;
    }
    boolean scopeCurrent() {
        if(stale)return false;
        if(!root.equals(NoteGridScopes.root(graph))||rootRevision!=graph.revisions.getOrDefault(ROOT,0L)||!scope.getAsBoolean()) {
            stale=true;passes=0;return false;
        }
        return true;
    }
    boolean advance(long tick) {
        if(tick<=startTick||tick<=lastTick)return false;
        lastTick=tick;
        if(!scopeCurrent())return true; // Terminal scope failure; response remains unverified.
        passes=observation.getAsBoolean()?Math.min(2,passes+1):0;
        return passes>=2;
    }
    boolean verified() {
        return scopeCurrent()&&passes>=2&&observation.getAsBoolean();
    }
    String state(boolean verified) {return verified?"TARGET_STATE_VERIFIED":stale?"STALE_TARGET":"READBACK_MISMATCH";}
}
