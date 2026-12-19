package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Fixed public browser bank, callback revisions and bounded result selection. No insertion claims. */
final class BrowserResults {
    static final String BANK="browserResults",COLUMN="popupBrowser.resultsColumn";
    static final List<String> SESSION=List.of("application.projectName",ProjectIdentity.ROOT+".channelId",ProjectIdentity.ROOT+".exists","popupBrowser.exists");
    static final List<String> HEADER=List.of("popupBrowser.title","popupBrowser.selectedContentTypeIndex","popupBrowser.selectedContentTypeName","popupBrowser.canAudition","popupBrowser.shouldAudition",COLUMN+".exists",COLUMN+".entryCount",BANK+".exists",BANK+".itemCount",BANK+".scrollPosition");
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame f,boolean results){
        return snapshot(g,f,results,true);
    }
    static Map<String,Object> snapshot(Graph g,CommandEvidence.Frame f,boolean results,boolean readItems){
        if(g.eventObservationGap)throw new IllegalArgumentException("OBSERVATION_GAP");
        if(!(g.nodes.get("popupBrowser") instanceof PopupBrowser browser))throw new IllegalArgumentException("BROWSER_BINDING_UNAVAILABLE");
        Map<String,Object> refs=new LinkedHashMap<>(),values=new LinkedHashMap<>();Map<String,Long> revisions=new LinkedHashMap<>();List<Object> rows=new ArrayList<>();rows.add(g.drumPadMixSessionId);
        refs.put("popupBrowser",browser);rows.add(List.of("popupBrowser",DrumPadMix.bindingId(g,"popupBrowser",browser)));
        long epoch=g.browserQueryRevision;List<String> paths=new ArrayList<>(SESSION);if(results)paths.addAll(HEADER);
        DrumPadMix.edge(g,f,"popupBrowser.exists","ObjectProxy.exists()",browser::exists);
        BrowserResultsItemBank bank=null;
        if(results){
            if(!(g.nodes.get(BANK) instanceof BrowserResultsItemBank b)||!(g.nodes.get(COLUMN) instanceof BrowserResultsColumn c))throw new IllegalArgumentException("BROWSER_BINDING_UNAVAILABLE");bank=b;
            refs.put(BANK,b);refs.put(COLUMN,c);rows.add(List.of(BANK,DrumPadMix.bindingId(g,BANK,b)));rows.add(List.of(COLUMN,DrumPadMix.bindingId(g,COLUMN,c)));
            edges(g,f,browser,b,c);
        }
        for(String p:paths)sample(g,f,p,refs,values,revisions,rows);
        if(!Boolean.TRUE.equals(values.get(ProjectIdentity.ROOT+".exists"))||!(values.get(ProjectIdentity.ROOT+".channelId") instanceof String root)||root.isBlank()||!(values.get("application.projectName") instanceof String project)||project.isBlank())throw new IllegalArgumentException("PROJECT_NOT_READY");
        List<Map<String,Object>> items=new ArrayList<>();int selected=-1;
        if(results){
            if(!Boolean.TRUE.equals(values.get("popupBrowser.exists")))throw new IllegalArgumentException("BROWSER_NOT_OPEN");
            if(!Boolean.TRUE.equals(values.get(COLUMN+".exists"))||!Boolean.TRUE.equals(values.get(BANK+".exists")))throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
            int count=(int)values.get(BANK+".itemCount"),total=(int)values.get(COLUMN+".entryCount"),offset=(int)values.get(BANK+".scrollPosition");
            if(count<0||total<0||count!=total||(count==0?offset!=0&&offset!=-1:offset<0||offset>=count))throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
            int visible=count==0?0:Math.min(32,count-offset);
            for(int i=0;readItems&&i<visible;i++){
                String p=BANK+"."+i;Object obj=g.nodes.get(p);if(!(obj instanceof BrowserResultsItem item))throw new IllegalArgumentException("BROWSER_BINDING_UNAVAILABLE");refs.put(p,item);rows.add(List.of(p,DrumPadMix.bindingId(g,p,item)));
                final int index=i;DrumPadMix.edge(g,f,p,"Bank.getItemAt(int)",()->((BrowserResultsItemBank)g.nodes.get(BANK)).getItemAt(index));
                itemEdges(g,f,p,item);
                for(String key:List.of("exists","name","isSelected"))sample(g,f,p+"."+key,refs,values,revisions,rows);
                if(!Boolean.TRUE.equals(values.get(p+".exists"))||!(values.get(p+".name") instanceof String name)||name.isBlank())throw new IllegalArgumentException("BROWSER_WINDOW_NOT_READY");
                boolean chosen=(boolean)values.get(p+".isSelected");if(chosen){if(selected>=0)throw new IllegalArgumentException("BROWSER_SELECTION_AMBIGUOUS");selected=offset+i;}
                items.add(Map.of("index",offset+i,"bankIndex",i,"name",name,"selected",chosen,"persistentIdKnown",false));itemEdges(g,f,p,item);
                DrumPadMix.edge(g,f,p,"Bank.getItemAt(int)",()->((BrowserResultsItemBank)g.nodes.get(BANK)).getItemAt(index));
            }
            edges(g,f,browser,bank,(BrowserResultsColumn)g.nodes.get(COLUMN));rows.add(List.of("queryEpoch",epoch));
            values.put("items",readItems?items:null);values.put("selectedIndexInWindow",selected);values.put("complete",readItems&&offset<=0&&count<=32);values.put("totalCount",total);values.put("offset",offset);values.put("queryEpoch",epoch);
        }
        DrumPadMix.edge(g,f,"popupBrowser.exists","ObjectProxy.exists()",browser::exists);
        for(var entry:refs.entrySet())if(g.nodes.get(entry.getKey())!=entry.getValue())throw new IllegalArgumentException("STALE_TARGET");
        for(var entry:revisions.entrySet())if(!entry.getValue().equals(g.revisions.get(entry.getKey())))throw new IllegalArgumentException("STALE_TARGET");
        if(results&&epoch!=g.browserQueryRevision)throw new IllegalArgumentException("STALE_TARGET");
        values.put("context",g.json.toJson(rows));values.put("observedRevisions",revisions);values.put("scope",results?"results":"session");values.put("writesUncertainUntilReload",g.browserResultWritesUncertain);values.put("browserTargetIdentityKnown",false);return values;
    }
    static void sample(Graph g,CommandEvidence.Frame f,String p,Map<String,Object> refs,Map<String,Object> values,Map<String,Long> revisions,List<Object> rows){Object ref=g.nodes.get(p);long revision=g.revisions.getOrDefault(p,0L);if(ref==null)throw new IllegalArgumentException("HANDLE_NOT_FOUND");if(revision<=0||!(ref instanceof Value v)||!g.interestedValues.contains(v))throw new IllegalArgumentException("OBSERVATION_NOT_READY");refs.put(p,ref);revisions.put(p,revision);Object value=DrumPadMix.read(f,p,ref);values.put(p,value);rows.add(Arrays.asList(p,value,revision,DrumPadMix.bindingId(g,p,ref)));}
    static void itemEdges(Graph g,CommandEvidence.Frame f,String p,BrowserResultsItem item){DrumPadMix.edge(g,f,p+".exists","ObjectProxy.exists()",item::exists);DrumPadMix.edge(g,f,p+".name","BrowserItem.name()",item::name);DrumPadMix.edge(g,f,p+".isSelected","BrowserItem.isSelected()",item::isSelected);}
    static void edges(Graph g,CommandEvidence.Frame f,PopupBrowser browser,BrowserResultsItemBank bank,BrowserResultsColumn column){
        DrumPadMix.edge(g,f,COLUMN,"PopupBrowser.resultsColumn()",browser::resultsColumn);DrumPadMix.edge(g,f,"popupBrowser.title","PopupBrowser.title()",browser::title);DrumPadMix.edge(g,f,"popupBrowser.selectedContentTypeIndex","PopupBrowser.selectedContentTypeIndex()",browser::selectedContentTypeIndex);DrumPadMix.edge(g,f,"popupBrowser.selectedContentTypeName","PopupBrowser.selectedContentTypeName()",browser::selectedContentTypeName);DrumPadMix.edge(g,f,"popupBrowser.canAudition","PopupBrowser.canAudition()",browser::canAudition);DrumPadMix.edge(g,f,"popupBrowser.shouldAudition","PopupBrowser.shouldAudition()",browser::shouldAudition);
        DrumPadMix.edge(g,f,COLUMN+".exists","ObjectProxy.exists()",column::exists);DrumPadMix.edge(g,f,COLUMN+".entryCount","BrowserColumn.entryCount()",column::entryCount);DrumPadMix.edge(g,f,BANK+".exists","ObjectProxy.exists()",bank::exists);DrumPadMix.edge(g,f,BANK+".itemCount","Bank.itemCount()",bank::itemCount);DrumPadMix.edge(g,f,BANK+".scrollPosition","Scrollable.scrollPosition()",bank::scrollPosition);
    }
    static String anchor(Graph g,Map<String,Object> s,boolean cancel){JsonArray kept=new JsonArray();for(JsonElement row:JsonParser.parseString((String)s.get("context")).getAsJsonArray()){if(row.isJsonArray()){String p=row.getAsJsonArray().get(0).getAsString();if(cancel?p.equals("popupBrowser.exists"):p.startsWith(BANK+".")&&p.endsWith(".isSelected"))continue;}kept.add(row);}return g.json.toJson(kept);}
    static String scrollAnchor(Graph g,Map<String,Object> s){JsonArray kept=new JsonArray();for(JsonElement row:JsonParser.parseString((String)s.get("context")).getAsJsonArray()){
        if(row.isJsonArray()){JsonArray a=row.getAsJsonArray();String p=a.get(0).getAsString();if(p.matches("browserResults\\.\\d+(\\..*)?"))continue;if(p.equals(BANK+".scrollPosition")){JsonArray binding=new JsonArray();binding.add(p);binding.add(a.get(3));kept.add(binding);continue;}}
        kept.add(row);
    }return g.json.toJson(kept);}
    static final class Operation {
        final Graph g;final String action;final boolean results;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());Map<String,Object> before,actual;long tick;int passes,index=-1;String failure,phase="unavailable",target,previousMatch;boolean done,dry,noOp,verified;
        Operation(Graph graph,JsonObject r,long initialTick){g=graph;action=Extension.str(r,"action","");results=!action.equals("cancel")&&!(action.equals("window")&&Extension.str(r,"scope","results").equals("session"));tick=initialTick;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                if(!Set.of("window","select","navigate","cancel","scroll").contains(action))throw new IllegalArgumentException("INVALID_ARGUMENTS");if(action.equals("window")&&!Set.of("session","results").contains(Extension.str(r,"scope","results")))throw new IllegalArgumentException("INVALID_ARGUMENTS");
                before=actual=snapshot(g,getters,results);phase="preflight";
                if(!action.equals("window")){
                    if(g.browserResultWritesUncertain)throw new IllegalArgumentException("BROWSER_WRITES_UNCERTAIN");CursorDeviceControls.Operation.ack(r,"confirm");if(!Objects.equals(before.get("context"),Extension.str(r,"context","")))throw new IllegalArgumentException("STALE_TARGET");dry=r.has("dryRun")&&BrowserControls.bool(r,"dryRun");
                    if(action.equals("cancel")){CursorDeviceControls.Operation.ack(r,"acknowledgeBrowserCancellation");target="popupBrowser";noOp=Boolean.FALSE.equals(before.get("popupBrowser.exists"));}
                    else if(action.equals("scroll")){CursorDeviceControls.Operation.ack(r,"acknowledgeWindowRetarget");target=BANK+".scrollPosition";if(!(g.nodes.get(target) instanceof SettableIntegerValue))throw new IllegalArgumentException("BROWSER_BINDING_UNAVAILABLE");index=BrowserControls.integer(r,"offset");if(index>Math.max(0,(int)before.get("totalCount")-1))throw new IllegalArgumentException("BROWSER_OFFSET_OUT_OF_RANGE");if(NoteTransforms.integer(r,"expectedCurrent",-1,Integer.MAX_VALUE)!=(int)before.get(target))throw new IllegalArgumentException("CONCURRENT_CHANGE");noOp=index==(int)before.get(target);}
                    else{
                        CursorDeviceControls.Operation.ack(r,"allowUnverifiedAudition");index=BrowserControls.integer(r,"index");String name=DevicePresets.text(r,"expectedName");int local=index-(int)before.get("offset");List<?> items=(List<?>)before.get("items");if(local<0||local>=items.size())throw new IllegalArgumentException("BROWSER_ITEM_OUTSIDE_WINDOW");Map<?,?> item=(Map<?,?>)items.get(local);if(!name.equals(item.get("name")))throw new IllegalArgumentException("STALE_BROWSER_ITEM");target=BANK+"."+local+".isSelected";noOp=Boolean.TRUE.equals(item.get("selected"));
                        if(action.equals("select")){if(!Objects.equals(item.get("selected"),BrowserControls.bool(r,"expectedCurrent")))throw new IllegalArgumentException("CONCURRENT_CHANGE");}
                        else{String direction=Extension.str(r,"direction","");int selected=(int)before.get("selectedIndexInWindow"),total=(int)before.get("totalCount");int wanted=switch(direction){case "first"->0;case "last"->total-1;case "next"->selected+1;case "previous"->selected-1;default->throw new IllegalArgumentException("INVALID_ARGUMENTS");};if((direction.equals("next")||direction.equals("previous"))&&selected<0)throw new IllegalArgumentException("BROWSER_SELECTION_NOT_IN_WINDOW");if(index!=wanted)throw new IllegalArgumentException("INVALID_EXPECTED_DESTINATION");}
                    }
                }
                actual=snapshot(g,getters,results);if(!before.get("context").equals(actual.get("context")))throw new IllegalArgumentException("STALE_TARGET");
                if(action.equals("window")){done=verified=true;passes=2;return;}if(dry){done=true;return;}if(!noOp){
                    if(action.equals("cancel"))CommandEvidence.dispatch(mutation,target,"PopupBrowser.cancel()",((PopupBrowser)g.nodes.get("popupBrowser"))::cancel);
                    else if(action.equals("scroll"))CommandEvidence.dispatch(mutation,target,"SettableIntegerValue.set(int)",()->((SettableIntegerValue)g.nodes.get(target)).set(index));
                    else if(action.equals("select"))CommandEvidence.dispatch(mutation,target,"SettableBooleanValue.set(boolean)",()->((SettableBooleanValue)g.nodes.get(target)).set(true));
                    else{PopupBrowser b=(PopupBrowser)g.nodes.get("popupBrowser");String d=Extension.str(r,"direction","");Runnable call=switch(d){case "first"->b::selectFirstFile;case "last"->b::selectLastFile;case "next"->b::selectNextFile;default->b::selectPreviousFile;};CommandEvidence.dispatch(mutation,"popupBrowser","PopupBrowser.select"+Character.toUpperCase(d.charAt(0))+d.substring(1)+"File()",call);}
                }
            }catch(Exception e){fail(e);}
        }
        void fail(Exception e){done=true;verified=false;String code=e.getMessage()==null?"":e.getMessage().split(":",2)[0];failure=code.matches("[A-Z_]+")?code:"BITWIG_API_ERROR";if(mutation.executed()==null)failure="EXECUTION_UNKNOWN";else if(getters.executed()==null)failure="GUARD_READ_UNKNOWN";if(!Boolean.FALSE.equals(mutation.executed()))g.browserResultWritesUncertain=true;}
        boolean advance(long next){if(done)return true;if(next<=tick)return false;tick=next;try{
            boolean scroll=action.equals("scroll");actual=snapshot(g,getters,results,!scroll);phase="later_readback";boolean cancel=action.equals("cancel");if(!(scroll?scrollAnchor(g,before):anchor(g,before,cancel)).equals(scroll?scrollAnchor(g,actual):anchor(g,actual,cancel)))throw new IllegalArgumentException("STALE_TARGET");
            boolean match=scroll?(int)actual.get(target)==index&&(noOp||DrumPadMix.revision(actual,target)>DrumPadMix.revision(before,target)):cancel?Boolean.FALSE.equals(actual.get("popupBrowser.exists"))&&(noOp||DrumPadMix.revision(actual,"popupBrowser.exists")==DrumPadMix.revision(before,"popupBrowser.exists")+1):(int)actual.get("selectedIndexInWindow")==index&&Boolean.TRUE.equals(actual.get(target))&&(noOp||DrumPadMix.revision(actual,target)>DrumPadMix.revision(before,target));
            if(!scroll&&!cancel&&!noOp)for(var entry:before.entrySet())if(entry.getKey().startsWith(BANK+".")&&entry.getKey().endsWith(".isSelected")&&Boolean.TRUE.equals(entry.getValue())&&!entry.getKey().equals(target))match&=Boolean.FALSE.equals(actual.get(entry.getKey()))&&DrumPadMix.revision(actual,entry.getKey())>DrumPadMix.revision(before,entry.getKey());
            String current=(String)actual.get("context");passes=match?(Objects.equals(current,previousMatch)?passes+1:1):0;previousMatch=match?current:null;if(passes>=2)done=verified=true;return done;
        }catch(Exception e){fail(e);return true;}}
        Map<String,Object> result(){if(!done&&!Boolean.FALSE.equals(mutation.executed()))g.browserResultWritesUncertain=true;Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?action.equals("window")?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("action",action);out.put("before",before);out.put("actual",actual);out.put("actualSnapshotPhase",phase);out.put("noOp",noOp);out.put("getterPasses",passes);out.put("browserTargetIdentityKnown",false);out.put("insertionVerified",false);out.put("audioVerified",false);out.put("undoVerified",false);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("writesUncertainUntilReload",g.browserResultWritesUncertain);out.put("executionScope","requested_browser_selection_or_cancellation_only");out.put("verificationScope",action.equals("cancel")?"browser_closed_only_two_later_ticks":action.equals("window")?"fixed_browser_window_two_same_thread_observed_samples":"one_selected_result_in_fixed_window_two_later_ticks_with_new_callback");if(action.equals("scroll")){out.put("executionScope","requested_result_bank_absolute_offset_only");out.put("verificationScope","absolute_result_offset_only_two_later_stable_metadata_samples");out.put("requiresFreshWindowReadBeforeFurtherWrites",true);out.put("windowItemsSampledAfterWrite",false);out.put("allNewWindowMetadataCallbackConfirmed",false);out.put("selectionOutsideWindowVerified",false);}out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));if(!Boolean.TRUE.equals(out.get("success")))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Browser-Zielzustand ist nicht bestätigt.","solution","Unabhängig neu lesen. Unbestätigte Writes sperren weitere Writes bis zum kontrollierten Extension-Reload; keine Wiederholung, kein Commit und kein automatischer Rollback."));return out;}
    }
}
