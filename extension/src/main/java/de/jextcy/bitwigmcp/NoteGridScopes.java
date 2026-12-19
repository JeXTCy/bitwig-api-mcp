package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Own cursor-grid generations, not an invented global note offset or note UUID. */
final class NoteGridScopes {
    static final Set<String> METHODS=Set.of("scrollToStep","scrollStepsPageForward","scrollStepsPageBackwards","scrollStepsStepForward","scrollStepsStepBackwards","scrollToKey","scrollKeysPageUp","scrollKeysPageDown","scrollKeysStepUp","scrollKeysStepDown","setStepSize");
    static final class Frame {
        long revision=1;Double requestedStepBeats;String lastMethod;List<Object> lastArguments=List.of();
        boolean executionUnknown;int width,height;
    }
    final Map<Clip,Frame> frames=new IdentityHashMap<>();
    Frame frame(Clip clip){return frames.computeIfAbsent(clip,c->new Frame());}
    void attach(Clip clip,int width,int height,Double requestedStepBeats){
        Frame f=frame(clip);f.width=width;f.height=height;f.requestedStepBeats=requestedStepBeats;
        for(BooleanValue value:List.of(clip.canScrollStepsBackwards(),clip.canScrollStepsForwards(),clip.canScrollKeysDown(),clip.canScrollKeysUp()))value.markInterested();
    }
    long revision(Clip clip){return frame(clip).revision;}
    static String root(Graph graph){Object root=graph.read("project.getRootTrackGroup.channelId","normalized");if(!(root instanceof String id)||id.isBlank()||graph.revisions.getOrDefault("project.getRootTrackGroup.channelId",0L)<1)throw new IllegalArgumentException("PROJECT_NOT_READY");return id;}
    static void validate(String method,JsonArray args){
        if(!METHODS.contains(method))throw new IllegalArgumentException("BITWIG_API_UNSUPPORTED");
        boolean parameter=Set.of("scrollToStep","scrollToKey","setStepSize").contains(method);
        if(args.size()!=(parameter?1:0))throw new IllegalArgumentException("INVALID_ARGUMENTS");
        if(parameter){JsonElement e=args.get(0);if(!e.isJsonPrimitive()||!e.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");double n=e.getAsDouble();
            if(!Double.isFinite(n)||method.equals("setStepSize")&&n<=0||!method.equals("setStepSize")&&(n!=Math.rint(n)||n<0||n>Integer.MAX_VALUE)||method.equals("scrollToKey")&&n>127)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        }
    }
    void beforeInvoke(Clip clip,String method,JsonArray args){
        if(!METHODS.contains(method))return;validate(method,args);Frame f=frame(clip);f.revision++;
        f.lastMethod=method;f.lastArguments=new ArrayList<>();for(JsonElement e:args)f.lastArguments.add(Extension.plain(e));
        // Invalidate before entering the API: even a throwing call can change it.
        f.executionUnknown=true;if(method.equals("setStepSize"))f.requestedStepBeats=args.get(0).getAsDouble();
    }
    void completed(Clip clip,String method){if(METHODS.contains(method))frame(clip).executionUnknown=false;}
    /** A normal return from the documented scrollToKey call establishes exactly one absolute-key anchor: y=0. */
    KeyOrigin keyOriginAtY0(Clip clip){
        Frame f=frame(clip);if(f.executionUnknown||!"scrollToKey".equals(f.lastMethod)||f.lastArguments.size()!=1)return null;
        Object raw=f.lastArguments.get(0);if(!(raw instanceof Number number))return null;double value=number.doubleValue();int key=number.intValue();
        return Double.isFinite(value)&&value==key&&key>=0&&key<=127?new KeyOrigin(key,f.revision):null;
    }
    record KeyOrigin(int midiNote,long revision){}
    boolean keyOriginMatches(Clip clip,int midiNote,long revision){KeyOrigin origin=keyOriginAtY0(clip);return origin!=null&&origin.midiNote()==midiNote&&origin.revision()==revision;}
    /**
     * Re-check precondition values after this operation has intentionally moved
     * the note grid. Only a changed noteGrid revision in an otherwise identical
     * context may be refreshed; track/project/clip context changes stay stale.
     */
    static JsonArray rebaseOwnGridRevision(JsonArray conditions,java.util.function.Function<String,String> currentContext){
        JsonArray adjusted=new JsonArray();
        for(JsonElement element:conditions){
            JsonObject condition=element.getAsJsonObject().deepCopy();
            if(condition.has("context")&&condition.has("path")){
                String expected=condition.get("context").getAsString();
                String current=currentContext.apply(condition.get("path").getAsString());
                if(onlyNoteGridRevisionChanged(expected,current))condition.addProperty("context",current);
            }
            adjusted.add(condition);
        }
        return adjusted;
    }
    private static boolean onlyNoteGridRevisionChanged(String expected,String current){
        try{
            JsonArray before=JsonParser.parseString(expected).getAsJsonArray();
            JsonArray after=JsonParser.parseString(current).getAsJsonArray();
            if(before.size()!=after.size())return false;
            boolean foundGrid=false,revisionChanged=false;
            for(int i=0;i<before.size();i++){
                JsonElement left=before.get(i),right=after.get(i);
                if(isGridRevision(left)&&isGridRevision(right)){
                    if(foundGrid)return false;
                    foundGrid=true;
                    JsonArray oldGrid=left.getAsJsonArray(),newGrid=right.getAsJsonArray();
                    revisionChanged=!oldGrid.get(1).equals(newGrid.get(1));
                }else if(!left.equals(right))return false;
            }
            return foundGrid&&revisionChanged;
        }catch(RuntimeException invalidContext){return false;}
    }
    private static boolean isGridRevision(JsonElement element){
        if(!element.isJsonArray())return false;
        JsonArray part=element.getAsJsonArray();
        return part.size()==2&&part.get(0).isJsonPrimitive()&&part.get(0).getAsString().equals("noteGrid")
            &&part.get(1).isJsonPrimitive()&&part.get(1).getAsJsonPrimitive().isNumber();
    }
    Map<String,Object> metadata(Clip clip){
        Frame f=frame(clip);Map<String,Object> out=new LinkedHashMap<>();out.put("revision",f.revision);out.put("windowSteps",f.width);out.put("windowKeys",f.height);
        out.put("coordinates","current_cursor_grid");out.put("absoluteStepOffset",null);out.put("absoluteKeyOffset",null);out.put("absoluteCoordinatesVerified",false);
        KeyOrigin origin=keyOriginAtY0(clip);out.put("keyOriginAtY0",origin==null?null:origin.midiNote());
        out.put("keyOriginAttestedByDocumentedScrollCall",origin==null?null:origin.midiNote());out.put("keyOriginIndependentlyRead",false);
        out.put("keyOriginSource",origin==null?null:"Clip.scrollToKey_returned_normally");
        out.put("stepBeatsRequested",f.requestedStepBeats);out.put("stepBeatsObserved",false);out.put("lastNavigationMethod",f.lastMethod);out.put("lastNavigationArguments",f.lastArguments);out.put("navigationExecutionUnknown",f.executionUnknown);
        out.put("canScrollStepsBackwards",clip.canScrollStepsBackwards().get());out.put("canScrollStepsForwards",clip.canScrollStepsForwards().get());out.put("canScrollKeysDown",clip.canScrollKeysDown().get());out.put("canScrollKeysUp",clip.canScrollKeysUp().get());
        return out;
    }
    static Map<String,Object> navigate(Graph graph,NoteCursorScope scope,JsonObject request){
        root(graph);
        JsonObject navigation=request.getAsJsonObject("navigate");String method=Extension.str(navigation,"method","");JsonArray args=navigation.has("args")?navigation.getAsJsonArray("args"):new JsonArray();validate(method,args);
        if(!request.has("context")||!scope.context().equals(Extension.str(request,"context","")))throw new IllegalArgumentException("STALE_TARGET");
        try{
            var m=graph.resolveMethod(scope.path(),method,args,"");graph.invoke(scope.path(),m,args);
            return Map.of("executed",true,"verified",false,"method",method,"arguments",Extension.plain(args),"state","COMMAND_EXECUTED");
        }catch(IllegalArgumentException error){throw error;}catch(Exception error){
            Map<String,Object> receipt=new LinkedHashMap<>();receipt.put("executed",null);receipt.put("verified",false);receipt.put("executionUnknown",true);receipt.put("noAutomaticRetry",true);receipt.put("method",method);receipt.put("state","EXECUTION_UNKNOWN");return receipt;
        }
    }
    record Cell(int step,int pitch) {}
    /** Validate before navigation; requested cells never imply a whole-window read. */
    static List<Cell> requestedCells(JsonObject request){
        if(!request.has("cells"))return null;
        if(!request.get("cells").isJsonArray())throw new IllegalArgumentException("INVALID_NOTE_CELLS");
        JsonArray array=request.getAsJsonArray("cells");
        if(array.isEmpty()||array.size()>256)throw new IllegalArgumentException("INVALID_NOTE_CELLS");
        List<Cell> result=new ArrayList<>();Set<Cell> seen=new HashSet<>();
        for(JsonElement item:array){
            if(!item.isJsonObject())throw new IllegalArgumentException("INVALID_NOTE_CELLS");
            JsonObject cell=item.getAsJsonObject();if(!cell.keySet().equals(Set.of("step","pitch")))throw new IllegalArgumentException("INVALID_NOTE_CELLS");
            int x=cellCoordinate(cell.get("step")),y=cellCoordinate(cell.get("pitch"));Cell value=new Cell(x,y);
            if(!seen.add(value))throw new IllegalArgumentException("DUPLICATE_NOTE_CELL");result.add(value);
        }
        return List.copyOf(result);
    }
    private static int cellCoordinate(JsonElement value){
        if(!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_NOTE_CELLS");
        try{int n=value.getAsBigDecimal().intValueExact();if(n<0||n>=128)throw new ArithmeticException();return n;}
        catch(ArithmeticException|NumberFormatException error){throw new IllegalArgumentException("INVALID_NOTE_CELLS");}
    }
    /** Two later complete getter passes. This proves local values, never the global origin. */
    static final class Readback {
        final Graph graph;final NoteCursorScope scope;final int channel;final long dispatchTick,dispatchNanos;final String context,projectRoot;final List<Cell> cells;
        long lastTick,firstReadAt;int matchingPasses,nextX;boolean contextLost,readFailure;List<Object> previousPass,lastRead=List.of(),partialPass=new ArrayList<>();
        Readback(Graph graph,NoteCursorScope scope,int channel,long tick,long nanos){
            this(graph,scope,channel,tick,nanos,null);
        }
        Readback(Graph graph,NoteCursorScope scope,int channel,long tick,long nanos,List<Cell> cells){
            this.graph=graph;this.scope=scope;this.channel=channel;dispatchTick=tick;lastTick=tick;dispatchNanos=nanos;
            this.cells=cells;
            String capturedRoot=null,capturedContext=null;
            // Getters can fail immediately after navigation returned. Keep its receipt.
            try{capturedRoot=root(graph);capturedContext=graph.context(scope.path());}catch(RuntimeException error){readFailure=true;}
            projectRoot=capturedRoot;context=capturedContext;
        }
        boolean sameContext(){if(projectRoot==null||context==null)return false;try{return graph.require(scope.path())==scope.clip()&&scope.clip().exists().get()&&projectRoot.equals(root(graph))&&context.equals(graph.context(scope.path()))&&(!scope.cursor().equals("track")||!graph.trackNoteBindingInvalidated&&scope.clip() instanceof PinnableCursorClip pinned&&pinned.isPinned().get());}catch(IllegalArgumentException error){return false;}catch(RuntimeException error){readFailure=true;return false;}}
        boolean observe(long tick,long nanos){
            if(contextLost)return true;
            if(!sameContext()){contextLost=true;return true;}
            if(tick<=lastTick||tick<=dispatchTick||nanos-dispatchNanos<100_000_000L)return false;
            if(firstReadAt==0)firstReadAt=System.currentTimeMillis();int end=cells==null?Math.min(nextX+8,Extension.NOTE_WINDOW):cells.size();
            try{if(cells!=null){for(Cell cell:cells){
                NoteStep note=scope.clip().getStep(channel,cell.step(),cell.pitch());
                Map<String,Object> value=new LinkedHashMap<>(Notes.read(note));
                value.put("selected",note.isIsSelected());value.put("requestedCell",Map.of("step",cell.step(),"pitch",cell.pitch()));partialPass.add(value);
            }}else for(int x=nextX;x<end;x++)for(int y=0;y<128;y++){
                NoteStep note=scope.clip().getStep(channel,x,y);if(note.state().toString().equals("NoteOn"))partialPass.add(Notes.read(note));
            }}catch(RuntimeException error){readFailure=true;return true;}
            if(!sameContext()){contextLost=true;return true;}
            lastTick=tick;nextX=end;if(cells==null&&nextX<Extension.NOTE_WINDOW)return false;
            List<Object> actual=partialPass;partialPass=new ArrayList<>();nextX=0;
            matchingPasses=previousPass!=null&&previousPass.equals(actual)?matchingPasses+1:1;previousPass=actual;lastRead=actual;return matchingPasses>=2;
        }
        Map<String,Object> result(Map<String,Object> navigation){
            boolean same=sameContext();if(!same)contextLost=true;
            Map<String,Object> grid=new LinkedHashMap<>();grid.put("coordinates","current_cursor_grid");grid.put("actualKnown",false);grid.put("absoluteCoordinatesVerified",false);
            if(same&&!contextLost)try{grid=graph.noteGrids.metadata(scope.clip());}catch(RuntimeException error){readFailure=true;}
            same=same&&sameContext();if(!same)contextLost=true;
            boolean notesRead=same&&!contextLost&&!readFailure&&matchingPasses>=2,hasNavigation=navigation!=null;grid.put("scopeVerified",same&&!contextLost&&!readFailure);
            List<Object> samples=notesRead?lastRead:List.of();
            Map<String,Object> data=new LinkedHashMap<>();data.put("notes",samples);data.put("context",context);data.put("cursor",scope.cursor());data.put("bindingRoot",scope.path());data.put("pinSupported",scope.cursor().equals("track"));data.put("grid",grid);data.put("windowSteps",Extension.NOTE_WINDOW);data.put("coordinates","current_cursor_grid");data.put("noteIdAvailable",false);data.put("matchingReadPasses",matchingPasses);data.put("contextUnchanged",same&&!contextLost);data.put("notesReadbackVerified",notesRead);data.put("atomic",false);data.put("maxCellsPerControllerTick",1024);data.put("readStartedAt",firstReadAt==0?null:firstReadAt);data.put("readAt",System.currentTimeMillis());
            Map<String,Object> out=new LinkedHashMap<>();out.put("success",notesRead&&!hasNavigation);out.put("verified",notesRead&&!hasNavigation);out.put("executed",hasNavigation?navigation.get("executed"):false);out.put("data",data);out.put("navigation",navigation);out.put("state",readFailure?"READBACK_FAILED":!same||contextLost?"STALE_TARGET":!notesRead?"READBACK_FAILED":hasNavigation?"COMMAND_EXECUTED":"TARGET_STATE_READ");
            data.put("readScope",cells==null?"complete_cursor_window":"requested_cells");data.put("completeCursorWindow",cells==null&&notesRead);data.put("cellsPerPass",cells==null?Extension.NOTE_WINDOW*128:cells.size());
            if(cells!=null){data.put("cells",samples);data.put("notes",samples.stream().filter(v->"NoteOn".equals(((Map<?,?>)v).get("state"))).toList());data.put("maxCellsPerControllerTick",cells.size());}
            out.put("verificationScope","public_note_getters_in_current_cursor_grid");if(hasNavigation)out.put("noAutomaticRetry",true);
            if(!Boolean.TRUE.equals(out.get("success")))out.put("error",Map.of("code",readFailure?"READBACK_FAILED":!same||contextLost?"STALE_TARGET":!notesRead?"READBACK_FAILED":"VERIFICATION_UNAVAILABLE","message",readFailure?"Ein öffentlicher Getter konnte nach Dispatch nicht gelesen werden; der Navigations-Receipt bleibt erhalten.":!same||contextLost?"Der Clip- oder Raster-Kontext hat sich während der Abfrage geändert.":!notesRead?"Zwei spätere vollständige Noten-Getter-Abfragen stimmen noch nicht überein.":"Raster-Navigation ausgeführt; die öffentliche API liefert keinen Getter für den absoluten Raster-Offset.","solution","Den neuen Kontext und die lokal gelesenen Rasterkoordinaten verwenden. Kein globaler Offset oder stabiler Note-ID-Nachweis; Navigation nicht automatisch wiederholen."));
            if(scope.cursor().equals("arranger")){
                // Matching samples cannot exclude a cursor switch between two
                // indistinguishable clips. Do not upgrade that to clip identity.
                data.put("samplesConsistent",notesRead);data.put("notesReadbackVerified",false);
                data.put("stableClipIdentityKnown",false);data.put("clipIdentityVerified",false);
                data.put("fullClipVerified",false);data.put("cursorMayFollowUiSelection",true);
                data.put("contextMeaning","project_track_and_grid_binding_only_no_stable_arranger_clip_id");
                grid.put("scopeVerified",false);grid.put("bindingScopeConsistent",same&&!contextLost&&!readFailure);
                out.put("verified",false);out.put("verificationScope","sampled_public_arranger_cursor_note_getters_without_clip_identity");
                if(notesRead&&!hasNavigation)out.put("state","SAMPLED_CURSOR_STATE_READ");
            }
            return out;
        }
    }
}
