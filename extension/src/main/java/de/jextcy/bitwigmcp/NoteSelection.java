package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** One explicit public grid note selection; no whole-editor selection assertion. */
final class NoteSelection {
    static final Set<String> INPUT=Set.of("op","id","deadline","cursor","context","channel","step","pitch","expectedCurrent","clearCurrentSelection","allowUnverifiedSelectionOutsideTarget","confirm","dryRun");
    static final Set<String> FAILURES=Set.of("INVALID_ARGUMENTS","CONFIRM_REQUIRED","SELECTION_SCOPE_ACK_REQUIRED","NOTE_SELECTION_WRITES_UNCERTAIN","STALE_TARGET","NOTE_NOT_FOUND","CONCURRENT_CHANGE","NOTE_SELECTION_SCOPE_CHANGED","READBACK_MISMATCH","OBSERVATION_GAP","OBSERVATION_NOT_READY","CLIP_SETTINGS_BINDING_UNAVAILABLE","PROJECT_NOT_READY","CLIP_NOT_BOUND","CLIP_NOT_PINNED");
    record Sample(ClipPlaybackSettings.Sample guard,String noteContext,Map<String,Object> note,boolean selected) {}
    static final class Operation {
        final Graph g;final JsonObject r;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());final long dispatchTick;
        ClipPlaybackSettings.Bindings binding;Sample before,actual,previous;String cursor="track",failure;int channel,x,y,passes;long lastTick;boolean clear,dry,noOp,done,verified,attempted;
        Operation(Graph g,JsonObject r,long tick){this.g=g;this.r=r;dispatchTick=tick;lastTick=tick;mutation=g.evidence;
            try{
                need(r.keySet().stream().allMatch(INPUT::contains),"INVALID_ARGUMENTS");need(!g.noteSelectionWritesUncertain,"NOTE_SELECTION_WRITES_UNCERTAIN");
                need(literal(r,"confirm",true),"CONFIRM_REQUIRED");need(literal(r,"allowUnverifiedSelectionOutsideTarget",true),"SELECTION_SCOPE_ACK_REQUIRED");
                cursor=Extension.str(r,"cursor","track");need(Set.of("track","selection").contains(cursor),"INVALID_ARGUMENTS");
                channel=NoteTransforms.integer(r,"channel",0,15);x=NoteTransforms.integer(r,"step",0,127);y=NoteTransforms.integer(r,"pitch",0,127);
                need(r.has("clearCurrentSelection")&&r.get("clearCurrentSelection").isJsonPrimitive()&&r.get("clearCurrentSelection").getAsJsonPrimitive().isBoolean(),"INVALID_ARGUMENTS");clear=r.get("clearCurrentSelection").getAsBoolean();
                need(!r.has("dryRun")||r.get("dryRun").isJsonPrimitive()&&r.get("dryRun").getAsJsonPrimitive().isBoolean(),"INVALID_ARGUMENTS");dry=Extension.flag(r,"dryRun");
                need(r.has("expectedCurrent")&&r.get("expectedCurrent").isJsonPrimitive()&&r.get("expectedCurrent").getAsJsonPrimitive().isBoolean(),"INVALID_ARGUMENTS");
                binding=ClipPlaybackSettings.require(g,cursor);before=sample();need(before.noteContext.equals(Extension.str(r,"context","")),"STALE_TARGET");need(before.selected==r.get("expectedCurrent").getAsBoolean(),"CONCURRENT_CHANGE");
                Sample second=sample();need(before.equals(second),"STALE_TARGET");actual=second;noOp=before.selected&&!clear;
                if(dry){done=true;return;}if(noOp){passes=2;verified=true;done=true;return;}
                attempted=true;CommandEvidence.dispatch(mutation,binding.path()+".notes","Clip.selectStepContents(int,int,int,boolean)",()->binding.clip().selectStepContents(channel,x,y,clear));
            }catch(Exception error){fail(error);done=true;}
        }
        static boolean literal(JsonObject r,String key,boolean expected){return r.has(key)&&r.get(key).isJsonPrimitive()&&r.get(key).getAsJsonPrimitive().isBoolean()&&r.get(key).getAsBoolean()==expected;}
        void need(boolean ok,String code){if(!ok)throw new IllegalArgumentException(code);}
        Sample sample(){
            var guard=ClipPlaybackSettings.snapshot(g,binding,getters);String context=context();
            getters.enter(binding.path()+".notes","Clip.getStep(int,int,int)");NoteStep step=binding.clip().getStep(channel,x,y);getters.returned();need(step!=null,"NOTE_NOT_FOUND");
            getters.enter(binding.path()+".notes","NoteStep public expression getters");Map<String,Object> values=Notes.read(step);getters.returned();need("NoteOn".equals(values.get("state")),"NOTE_NOT_FOUND");
            need(Objects.equals(values.get("channel"),channel)&&Objects.equals(values.get("step"),x)&&Objects.equals(values.get("pitch"),y),"STALE_TARGET");
            getters.enter(binding.path()+".notes","NoteStep.isIsSelected()");boolean selected=step.isIsSelected();getters.returned();
            need(guard.equals(ClipPlaybackSettings.snapshot(g,binding,getters))&&context.equals(context()),"STALE_TARGET");return new Sample(guard,context,Map.copyOf(values),selected);
        }
        String context(){getters.enter(binding.path(),"Graph.context public clip identity getter group");String value=g.context(binding.path());getters.returned();return value;}
        void fail(Exception error){failure=getters.executed()==null?"GUARD_READ_UNKNOWN":mutation!=null&&mutation.executed()==null?"EXECUTION_UNKNOWN":error instanceof IllegalArgumentException&&FAILURES.contains(error.getMessage())?error.getMessage():"BITWIG_API_ERROR";if(attempted)g.noteSelectionWritesUncertain=true;}
        boolean advance(long tick){if(done)return true;if(tick<=lastTick||tick<=dispatchTick)return false;lastTick=tick;
            try{Sample now=sample();actual=now;need(before.guard.equals(now.guard)&&before.noteContext.equals(now.noteContext)&&before.note.equals(now.note),"NOTE_SELECTION_SCOPE_CHANGED");if(!now.selected){passes=0;previous=null;return false;}passes=now.equals(previous)?passes+1:1;previous=now;if(passes>=2){verified=true;done=true;}}
            catch(Exception error){fail(error);done=true;}return done;
        }
        Map<String,Object> result(){if(attempted&&!verified)g.noteSelectionWritesUncertain=true;Boolean executed=mutation==null?Boolean.FALSE:mutation.executed();boolean success=failure==null&&(dry||verified);
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",success);out.put("verified",verified);out.put("executed",executed);out.put("executionUnknown",executed==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("cursor",cursor);out.put("channel",channel);out.put("step",x);out.put("pitch",y);out.put("clearCurrentSelection",clear);out.put("noOp",noOp);out.put("getterPasses",passes);
            out.put("before",before==null?null:Map.of("selected",before.selected,"note",before.note,"context",before.noteContext));out.put("actual",actual==null?null:Map.of("selected",actual.selected,"note",actual.note,"context",actual.noteContext));
            out.put("verificationScope","explicit_current_grid_target_selection_and_its_public_expression_getters_only");for(String key:List.of("selectionOutsideTargetVerified","fullEditorSelectionVerified","fullClipVerified","persistentClipIdentityVerified","audioVerified","rollbackPerformed"))out.put(key,false);out.put("noAutomaticRetry",true);out.put("noteSelectionWritesUncertain",g.noteSelectionWritesUncertain);out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));
            if(!success)out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Notenauswahl nicht bestätigt; Teilwirkung ist möglich.","solution","Zielzelle und Auswahl unabhängig lesen; keine Wiederholung oder automatische Rückstellung. Unbestätigte Fachwrites bleiben bis Extension-Reload gesperrt."));return out;
        }
    }
}
