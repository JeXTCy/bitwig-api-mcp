package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.Track;
import java.lang.reflect.Method;
import java.util.Set;

/** Public API exists; generic topology writes cannot preserve tracked MIDI release ownership. */
final class NoteSourceRoutingGuards {
    static final String CODE="NOTE_SOURCE_ROUTING_REQUIRES_TRACKED_CONTRACT";
    static final Set<String> METHODS=Set.of("addNoteSource","removeNoteSource");
    static boolean guarded(Method method){return Track.class.isAssignableFrom(method.getDeclaringClass())&&METHODS.contains(method.getName());}
    static void check(Object receiver,String method){if(receiver instanceof Track&&METHODS.contains(method))throw new IllegalArgumentException(CODE);}
}
