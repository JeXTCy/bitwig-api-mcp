package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;
record NoteCursorScope(Clip clip,String path,String cursor,String context) {
    boolean current(Graph graph){if(cursor.equals("track")&&clip instanceof PinnableCursorClip pinned)try{NoteOwnerScope.bound(graph,pinned);}catch(IllegalArgumentException error){if(NoteBindingNavigation.localFailure(error))return false;throw error;}return graph.nodes.get(path)==clip&&clip.exists().get()&&(!cursor.equals("track")||!graph.trackNoteBindingInvalidated&&clip instanceof PinnableCursorClip pinned&&pinned.isPinned().get())&&context.equals(graph.context(path));}
    static NoteCursorScope resolve(Graph graph,JsonObject request,PinnableCursorClip track,Clip selection,boolean write){String cursor=Extension.str(request,"cursor","track");
        // Arranger offers a public current cursor but no stable clip address.
        // Expose samples only; reject navigation/writes before touching any API.
        if(cursor.equals("arranger")){
            if(write||request.has("navigate"))throw new IllegalArgumentException("TARGET_IDENTITY_UNAVAILABLE: arranger notes are sampled read-only; navigation and mutation are unavailable");
            Object value=graph.require("arrangerClip");if(!(value instanceof Clip clip))throw new IllegalArgumentException("BITWIG_API_UNSUPPORTED");
            return new NoteCursorScope(clip,"arrangerClip",cursor,graph.context("arrangerClip"));
        }
        if(!cursor.equals("track")&&!cursor.equals("selection"))throw new IllegalArgumentException("INVALID_NOTE_CURSOR");String path=cursor.equals("selection")?"launcherSelection":"clip";graph.require(path);if(cursor.equals("track")&&graph.trackNoteBindingInvalidated)throw new IllegalArgumentException("STALE_TARGET: track note binding invalidated by move; bind the verified destination again");if(cursor.equals("track")&&!track.isPinned().get())throw new IllegalArgumentException("CLIP_NOT_PINNED");if(cursor.equals("track"))NoteOwnerScope.bound(graph,track);String context=graph.context(path);if(write&&(!request.has("context")||!context.equals(Extension.str(request,"context",""))))throw new IllegalArgumentException("STALE_TARGET");return new NoteCursorScope(cursor.equals("selection")?selection:track,path,cursor,context);}
}
