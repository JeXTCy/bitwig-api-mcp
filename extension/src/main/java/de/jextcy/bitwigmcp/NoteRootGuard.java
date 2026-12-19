package de.jextcy.bitwigmcp;
import com.google.gson.*;import java.util.*;
/** Explicit existing source-note anchor, re-read before every native move and during later readback. */
final class NoteRootGuard {
 static void need(boolean condition,String code){if(!condition)throw new IllegalArgumentException(code);}
 static Runnable prepare(NoteCursorScope scope,JsonObject request){
  if(!request.has("rootNoteGuard"))return ()->{};
  need(Extension.flag(request,"requireGenerationGuards")&&request.get("rootNoteGuard").isJsonObject(),"INVALID_NOTE_ANCHOR");JsonObject anchor=request.getAsJsonObject("rootNoteGuard");need(anchor.keySet().equals(Set.of("channel","step","pitch","expectedCurrent")),"INVALID_NOTE_ANCHOR");int channel=NoteTransforms.integer(anchor,"channel",0,15),step=NoteTransforms.integer(anchor,"step",0,127),pitch=NoteTransforms.integer(anchor,"pitch",0,127);need(anchor.has("expectedCurrent")&&anchor.get("expectedCurrent").isJsonObject(),"INVALID_NOTE_ANCHOR");JsonObject expected=anchor.getAsJsonObject("expectedCurrent").deepCopy();Map<String,Object> initial=Notes.read(scope.clip().getStep(channel,step,pitch));need(expected.keySet().equals(initial.keySet())&&expected.size()<=128,"INVALID_NOTE_ANCHOR");need("NoteOn".equals(initial.get("state"))&&Objects.equals(initial.get("pressure"),0.0),"INVALID_NOTE_ANCHOR");need(Notes.matches(initial,expected),"NOTE_ANCHOR_CHANGED");
  String[] terminal={null};return ()->{if(terminal[0]!=null)throw new IllegalStateException(terminal[0]);Map<String,Object> actual;try{actual=Notes.read(scope.clip().getStep(channel,step,pitch));}catch(RuntimeException error){terminal[0]="NOTE_ANCHOR_READ_UNKNOWN";throw error;}if(!Notes.matches(actual,expected)){terminal[0]="NOTE_ANCHOR_CHANGED";throw new IllegalArgumentException(terminal[0]);}};
 }
}
