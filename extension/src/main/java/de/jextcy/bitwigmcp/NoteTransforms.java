package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Public note operations; local cell verification is distinct from whole-clip execution. */
final class NoteTransforms {
    static final Set<String> COORDINATE_METHODS=Set.of("toggleStep","setStep","clearStep","clearStepsAtX","clearStepsAtY","clearSteps","moveStep","transpose","quantize","duplicateContent");
    static final Set<String> CONTEXT_METHODS;
    static {Set<String> methods=new HashSet<>(COORDINATE_METHODS);methods.add("selectStepContents");CONTEXT_METHODS=Set.copyOf(methods);}
    static void invalidateCoordinates(Graph graph,Clip clip){graph.noteGrids.frame(clip).revision++;}
    record Target(int channel,int x,int y,int nextX,int nextY,double targetValue,Map<String,Object> previous,JsonObject expected,boolean unchanged) {}
    static int integer(JsonObject r,String key,int min,int max){
        if(!r.has(key)||!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        double value=r.get(key).getAsDouble();if(!Double.isFinite(value)||value!=Math.rint(value)||value<min||value>max)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return (int)value;
    }
    static double number(JsonObject r,String key,double min,double max){
        if(!r.has(key)||!r.get(key).isJsonPrimitive()||!r.get(key).getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        double value=r.get(key).getAsDouble();if(!Double.isFinite(value)||value<min||value>max)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");return value;
    }
    static String key(int channel,int x,int y){return channel+":"+x+":"+y;}
    static Map<String,Object> failed(String code,String message,Object executed){
        Map<String,Object> out=new LinkedHashMap<>();out.put("success",false);out.put("verified",false);out.put("executed",executed);out.put("state",code);out.put("noAutomaticRetry",true);
        out.put("error",Map.of("code",code,"message",message,"solution","Aktuellen Clip-Kontext und betroffene öffentliche Notenwerte neu lesen. Kein automatischer Retry oder Rollback."));return out;
    }
    static final class Operation {
        final Graph graph;final NoteCursorScope scope;final String previousContext,root,action;final JsonObject request;String context;
        final List<Target> targets=new ArrayList<>();final List<Object> actual=new ArrayList<>(),mismatches=new ArrayList<>();
        final Notes.Readback readback;final boolean whole,dryRun;final Runnable guard;int attempted,completed;boolean unknown,readFailure,contextLost,done,verified;
        Operation(Graph graph,NoteCursorScope scope,JsonObject request,long tick,long nanos){
            this(graph,scope,request,tick,nanos,()->{});
        }
        Operation(Graph graph,NoteCursorScope scope,JsonObject request,long tick,long nanos,Runnable guard){
            if(Set.of("velocityTargets","durationTargets").contains(Extension.str(request,"action",""))&&!Extension.flag(request,"requireGenerationGuards"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            this.guard=guard;guard.run();
            this.graph=graph;this.scope=scope;this.request=request;readback=new Notes.Readback(tick,nanos);
            if(!Extension.flag(request,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            root=NoteGridScopes.root(graph);context=graph.context(scope.path());previousContext=context;
            if(!request.has("context")||!context.equals(Extension.str(request,"context","")))throw new IllegalArgumentException("STALE_TARGET");
            action=Extension.str(request,"action","");whole=Set.of("transposeClip","quantizeClip").contains(action);dryRun=Extension.flag(request,"dryRun");
            if(!whole&&!Set.of("moveStep","velocityScale","velocityTargets","durationTargets").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");
            if(whole){
                if(!Extension.flag(request,"wholeClip"))throw new IllegalArgumentException("WHOLE_CLIP_CONFIRM_REQUIRED");
                if(request.has("notes"))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                if(action.equals("transposeClip"))integer(request,"semitones",Integer.MIN_VALUE,Integer.MAX_VALUE);else number(request,"amount",0,1);
            }else{
                JsonArray notes=request.getAsJsonArray("notes");if(notes==null||notes.size()<1||notes.size()>256)throw new IllegalArgumentException("INVALID_NOTE");
                double factor=action.equals("velocityScale")?number(request,"factor",0,Double.MAX_VALUE):1;
                Set<String> sources=new HashSet<>(),destinations=new HashSet<>();
                for(JsonElement element:notes){
                    JsonObject note=element.getAsJsonObject();int channel=integer(note,"channel",0,15),x=integer(note,"step",0,127),y=integer(note,"pitch",0,127);
                    int dx=action.equals("moveStep")?integer(note,"dx",-127,127):0,dy=action.equals("moveStep")?integer(note,"dy",-127,127):0;
                    int nx=x+dx,ny=y+dy;if(nx<0||nx>127||ny<0||ny>127)throw new IllegalArgumentException("NOTE_DESTINATION_OUT_OF_WINDOW");
                    if(!sources.add(key(channel,x,y))||!destinations.add(key(channel,nx,ny)))throw new IllegalArgumentException("DUPLICATE_NOTE_TARGET");
                    NoteStep before=scope.clip().getStep(channel,x,y);if(!before.state().toString().equals("NoteOn"))throw new IllegalArgumentException("NOTE_NOT_FOUND");
                    Map<String,Object> previous=Notes.read(before);JsonObject current=note.getAsJsonObject("expectedCurrent");
                    if(current==null||current.size()==0||!Notes.matches(previous,current))throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    if(action.equals("durationTargets")&&((Number)previous.get("duration")).doubleValue()!=current.get("duration").getAsDouble())throw new IllegalArgumentException("CONCURRENT_CHANGE");
                    if(Set.of("velocityTargets","durationTargets").contains(action)&&!current.keySet().equals(previous.keySet()))throw new IllegalArgumentException(action.equals("durationTargets")?"DURATION_FULL_PREVALUE_REQUIRED":"VELOCITY_FULL_PREVALUE_REQUIRED");
                    if(Set.of("velocityScale","velocityTargets").contains(action)&&!current.has("velocity"))throw new IllegalArgumentException("VELOCITY_PREVALUE_REQUIRED");
                    boolean still=nx==x&&ny==y;
                    if(!still&&!scope.clip().getStep(channel,nx,ny).state().toString().equals("Empty"))throw new IllegalArgumentException("NOTE_DESTINATION_OCCUPIED");
                    double velocity=action.equals("durationTargets")?number(note,"targetDuration",Double.MIN_VALUE,256):action.equals("velocityTargets")?number(note,"targetVelocity",0,1):((Number)previous.get("velocity")).doubleValue()*factor;
                    if(!action.equals("durationTargets")&&(!Double.isFinite(velocity)||velocity<0||velocity>1))throw new IllegalArgumentException("VELOCITY_OUT_OF_RANGE");
                    JsonObject expected=new Gson().toJsonTree(previous).getAsJsonObject();expected.addProperty("step",nx);expected.addProperty("pitch",ny);
                    if(Set.of("velocityScale","velocityTargets").contains(action))expected.addProperty("velocity",velocity);
                    if(action.equals("durationTargets"))expected.addProperty("duration",velocity);
                    boolean unchanged=action.equals("durationTargets")?Extension.equal(previous.get("duration"),velocity,0):Set.of("velocityScale","velocityTargets").contains(action)?Extension.equal(previous.get("velocity"),velocity,0):still;
                    targets.add(new Target(channel,x,y,nx,ny,velocity,previous,expected,unchanged));
                }
            }
            if(!sameContext())throw new IllegalArgumentException("STALE_TARGET");
            if(dryRun){done=true;return;}
            dispatch();
        }
        boolean sameContext(){
            try{guard.run();return root.equals(NoteGridScopes.root(graph))&&context.equals(graph.context(scope.path()))&&graph.require(scope.path())==scope.clip()&&(!scope.cursor().equals("track")||!graph.trackNoteBindingInvalidated&&scope.clip() instanceof PinnableCursorClip pinned&&pinned.isPinned().get());}
            catch(RuntimeException error){readFailure=true;return false;}
        }
        void dispatch(){
            boolean enteringApi=false;
            try{
                if(whole){invalidateCoordinates(graph,scope.clip());context=graph.context(scope.path());attempted=1;enteringApi=true;if(action.equals("transposeClip"))scope.clip().transpose(integer(request,"semitones",Integer.MIN_VALUE,Integer.MAX_VALUE));else scope.clip().quantize(number(request,"amount",0,1));completed=1;done=true;return;}
                for(Target target:targets){if(target.unchanged())continue;
                    // Re-read all current source properties and target vacancy immediately before each call.
                    if(!sameContext()){contextLost=true;done=true;return;}
                    Map<String,Object> sourceValues=Notes.read(scope.clip().getStep(target.channel(),target.x(),target.y()));
                    if(!Notes.matches(sourceValues,new Gson().toJsonTree(target.previous()).getAsJsonObject())||action.equals("durationTargets")&&((Number)sourceValues.get("duration")).doubleValue()!=((Number)target.previous().get("duration")).doubleValue()){done=true;return;}
                    if(action.equals("moveStep")&&!scope.clip().getStep(target.channel(),target.nextX(),target.nextY()).state().toString().equals("Empty")){done=true;return;}
                    NoteStep setterTarget=Set.of("velocityScale","velocityTargets","durationTargets").contains(action)?scope.clip().getStep(target.channel(),target.x(),target.y()):null;
                    if(action.equals("moveStep")){invalidateCoordinates(graph,scope.clip());context=graph.context(scope.path());}
                    attempted++;enteringApi=true;
                    if(action.equals("moveStep"))scope.clip().moveStep(target.channel(),target.x(),target.y(),target.nextX()-target.x(),target.nextY()-target.y());
                    else if(action.equals("durationTargets"))setterTarget.setDuration(target.targetValue());
                    else setterTarget.setVelocity(target.targetValue());
                    completed++;enteringApi=false;
                }
            }catch(RuntimeException error){if(enteringApi)unknown=true;else readFailure=true;done=true;}
        }
        boolean observe(long tick,long nanos){
            if(done)return true;
            if(!sameContext()){contextLost=true;done=true;return true;}
            if(tick<=readback.lastTick||tick<=readback.dispatchTick||nanos-readback.dispatchNanos<100_000_000L)return false;
            actual.clear();mismatches.clear();boolean matches=true;
            try{
                for(Target target:targets){
                    if(!sameContext()){contextLost=true;done=true;return true;}
                    Map<String,Object> values=Notes.read(scope.clip().getStep(target.channel(),target.nextX(),target.nextY()));actual.add(values);
                    List<Object> fields=new ArrayList<>(Notes.differences(values,target.expected()));
                    if(action.equals("moveStep")&&!target.unchanged()&&!scope.clip().getStep(target.channel(),target.x(),target.y()).state().toString().equals("Empty"))fields.add(Map.of("property","sourceState","requested","Empty"));
                    if(!fields.isEmpty()){matches=false;mismatches.add(Map.of("channel",target.channel(),"step",target.nextX(),"pitch",target.nextY(),"fields",fields));}
                }
            }catch(RuntimeException error){readFailure=true;done=true;return true;}
            if(!sameContext()){contextLost=true;done=true;return true;}
            verified=readback.observe(tick,nanos,true,matches);done=verified;return done;
        }
        Map<String,Object> result(){
            boolean same=sameContext();boolean ok=verified&&same&&!contextLost&&!readFailure&&!unknown&&!dryRun&&!whole;
            Map<String,Object> out=dryRun?new LinkedHashMap<>():failed(unknown?"EXECUTION_UNKNOWN":readFailure?"READBACK_FAILED":!same||contextLost?"STALE_TARGET":whole?"VERIFICATION_UNAVAILABLE":"READBACK_MISMATCH",unknown?"Ein öffentlicher API-Aufruf warf während der Ausführung eine Exception; Teilwirkung ist möglich.":whole?"Clipweiter API-Aufruf ausgeführt; das lokale Raster beweist nicht den gesamten Clip.":"Zielwerte wurden nicht in zwei späteren Controller-Ticks vollständig bestätigt.",unknown?null:completed>0);
            boolean dryOk=dryRun&&same&&!contextLost&&!readFailure;
            if(dryRun&&!dryOk)out.putAll(failed(readFailure?"READBACK_FAILED":"STALE_TARGET","Dry-Run-Kontext beim Ergebnis nicht mehr prüfbar.",false));
            out.put("success",dryOk||ok);out.put("verified",ok);out.put("executed",unknown?null:completed>0);out.put("state",dryOk?"DRY_RUN":ok?"TARGET_STATE_VERIFIED":out.get("state"));if(ok)out.remove("error");
            out.put("action",action);out.put("target",scope.path());out.put("context",context);out.put("previousContext",previousContext);out.put("contextUnchanged",same&&!contextLost);out.put("previous",targets.stream().map(Target::previous).toList());out.put("requested",Extension.plain(request));out.put("actual",new ArrayList<>(actual));out.put("mismatches",new ArrayList<>(mismatches));out.put("attemptedCalls",attempted);out.put("completedCalls",completed);out.put("partialExecution",!whole&&completed<targets.stream().filter(t->!t.unchanged()).count()&&completed>0);out.put("executionUnknown",unknown);out.put("atomic",false);out.put("matchingReadTicks",readback.matches);out.put("verificationScope",whole?"whole_clip_api_execution_only":"explicit_current_grid_note_targets_and_expressions");out.put("globalCoordinatesVerified",false);out.put("fullClipVerified",false);
            out.put("bindingContextStable",same&&!contextLost);
            out.put("contextUnchanged",previousContext.equals(context)&&same&&!contextLost);
            out.put("coordinateContextInvalidated",!previousContext.equals(context));
            return out;
        }
    }
}
