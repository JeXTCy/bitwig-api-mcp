package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Own start/end/index browser origin and one commit; metadata preservation is not full device-state parity. */
final class TrackChainBrowser {
    record Ticket(String id,String token,String build,String instance,String track,Map<String,Object> chain,Map<String,Object> browser,String originId) {}
    record Origin(String id,String placement,int position,String build,String instance,String track,Map<String,Object> chain,long browserRevision) {}
    static final Set<String> INPUT=Set.of("op","id","deadline","action","expectedTrackId","expectedScope","context","placement","position","expectedSelectedResultName","expectedDeviceName","confirm","acknowledgeBrowserTarget","allowUnverifiedAudibleImpact","acknowledgeNoAutomaticRollback","dryRun");
    static void need(boolean value,String code){TrackChainBrowserState.need(value,code);}
    static void invalidateGeneric(Graph g,Object receiver,String method){
        if(receiver instanceof InsertionPoint||receiver instanceof DeviceBank&&method.equals("browseToInsertDevice")||receiver instanceof PopupBrowser&&Set.of("commit","cancel").contains(method)){
            g.trackChainBrowserTicket=null;g.trackChainBrowserOrigin=null;
        }
    }
    static void available(Graph g,String build,String instance){
        need(!g.trackChainBrowserReadUnknown&&!g.trackChainBrowserWritesUncertain&&!g.browserResultWritesUncertain,"TRACK_CHAIN_BROWSER_WRITES_UNCERTAIN");
        need(NativeEventEnvelope.validIdentity(instance,build),"EXTENSION_IDENTITY_UNKNOWN");TrackChainBrowserState.require(g,g.trackChainBrowserBinding);
    }
    static void idle(Map<String,Object> chain){need(Boolean.TRUE.equals(chain.get("writeFlagsOffObserved")),"TRANSPORT_WRITE_ACTIVE");}
    static Ticket ticket(Graph g,String build,String instance,Map<String,Object> chain,Map<String,Object> browser,String origin){
        need(g.trackChainBrowserGeneration<Long.MAX_VALUE,"TRACK_CHAIN_BROWSER_READ_BUDGET_EXHAUSTED");String id=UUID.randomUUID().toString();long generation=++g.trackChainBrowserGeneration;
        String token=BrowserDeviceCommit.digest(g.json.toJson(Arrays.asList(id,generation,build,instance,chain.get("context"),browser==null?null:browser.get("context"),origin)));
        Ticket t=new Ticket(id,token,build,instance,(String)chain.get("cursorTrack.channelId"),chain,browser,origin);g.trackChainBrowserTicket=t;return t;
    }
    static Map<String,Object> publicState(Graph g,Ticket t){Map<String,Object> out=new LinkedHashMap<>();out.put("context",t.token);out.put("chain",t.chain);out.put("browser",t.browser);out.put("originId",t.originId);out.put("expectedScope",Map.of("project",t.chain.get("application.projectName"),"projectRootId",t.chain.get(ProjectIdentity.ROOT+".channelId"),"buildId",t.build,"extensionInstanceId",t.instance));return out;}
    static Map<String,Object> chain(Graph g,CommandEvidence.Frame f){return TrackChainBrowserState.sample(g,g.trackChainBrowserBinding,f);}
    static long revision(Map<String,Object> s,String p){return DrumPadMix.revision(s,p);}
    static void originGuard(Graph g,Origin origin,Map<String,Object> current,String build,String instance){
        need(origin!=null&&origin==g.trackChainBrowserOrigin,"TRACK_CHAIN_BROWSER_ORIGIN_UNKNOWN");need(origin.build.equals(build)&&origin.instance.equals(instance)&&origin.track.equals(current.get("cursorTrack.channelId")),"STALE_TARGET");
        need(origin.chain.get("chainAnchor").equals(current.get("chainAnchor")),"STALE_TRACK_CHAIN");
        need(Boolean.TRUE.equals(current.get("popupBrowser.exists"))&&revision(current,"popupBrowser.exists")==origin.browserRevision,"STALE_BROWSER_ORIGIN");idle(current);
    }
    static final class Operation {
        final Graph g;final String action,build,instance;final CommandEvidence.Frame mutation,getters=new CommandEvidence.Frame(new JsonObject());
        Map<String,Object> before,actual;Ticket selected;Origin origin;String failure,placement,deviceName,lastContext,phase="unavailable";long tick;int passes,position;boolean done,dry,verified,consumed;
        Operation(Graph graph,JsonObject r,long initial,String build,String instance){g=graph;this.build=build;this.instance=instance;action=Extension.str(r,"action","");tick=initial;mutation=g.evidence==null?new CommandEvidence.Frame(r):g.evidence;
            try{
                need(r.keySet().stream().allMatch(INPUT::contains)&&Set.of("state","open","openAt","commitState","commit").contains(action),"INVALID_ARGUMENTS");
                Set<String> allowed=switch(action){case "state","commitState"->Set.of("op","id","deadline","action","expectedTrackId");case "openAt"->Set.of("op","id","deadline","action","expectedTrackId","expectedScope","context","position","confirm","acknowledgeBrowserTarget","allowUnverifiedAudibleImpact","acknowledgeNoAutomaticRollback","dryRun");case "open"->Set.of("op","id","deadline","action","expectedTrackId","expectedScope","context","placement","confirm","acknowledgeBrowserTarget","allowUnverifiedAudibleImpact","acknowledgeNoAutomaticRollback","dryRun");default->Set.of("op","id","deadline","action","expectedTrackId","expectedScope","context","expectedSelectedResultName","expectedDeviceName","confirm","allowUnverifiedAudibleImpact","acknowledgeNoAutomaticRollback","dryRun");};
                need(r.keySet().stream().allMatch(allowed::contains),"INVALID_ARGUMENTS");String track=DevicePresets.text(r,"expectedTrackId");need(!track.isBlank()&&track.length()<=512,"INVALID_ARGUMENTS");
                available(g,build,instance);
                if(action.equals("state")||action.equals("commitState")){
                    before=actual=chain(g,getters);need(track.equals(before.get("cursorTrack.channelId")),"STALE_TARGET");
                    Map<String,Object> browser=null;if(action.equals("commitState")){origin=g.trackChainBrowserOrigin;originGuard(g,origin,before,build,instance);browser=BrowserResults.snapshot(g,getters,true);}
                    indexedBank();Map<String,Object> second=chain(g,getters);indexedBank();need(before.get("context").equals(second.get("context")),"CONCURRENT_CHANGE");if(browser!=null){Map<String,Object> again=BrowserResults.snapshot(g,getters,true);need(browser.get("context").equals(again.get("context")),"CONCURRENT_CHANGE");originGuard(g,origin,second,build,instance);}
                    selected=ticket(g,build,instance,second,browser,origin==null?null:origin.id);actual=publicState(g,selected);before=actual;done=verified=true;passes=2;phase="read";return;
                }
                CursorDeviceControls.Operation.ack(r,"confirm");CursorDeviceControls.Operation.ack(r,"allowUnverifiedAudibleImpact");CursorDeviceControls.Operation.ack(r,"acknowledgeNoAutomaticRollback");if(isOpen())CursorDeviceControls.Operation.ack(r,"acknowledgeBrowserTarget");
                need(!r.has("dryRun")||CueLaunch.Operation.isBoolean(r,"dryRun"),"INVALID_ARGUMENTS");dry=Extension.flag(r,"dryRun");
                selected=g.trackChainBrowserTicket;need(selected!=null&&selected.token.equals(DevicePresets.text(r,"context")),"STALE_TARGET");need(selected.build.equals(build)&&selected.instance.equals(instance)&&selected.track.equals(track),"STALE_TARGET");
                need(r.has("expectedScope")&&r.get("expectedScope").isJsonObject(),"INVALID_ARGUMENTS");JsonObject scope=r.getAsJsonObject("expectedScope");need(scope.keySet().equals(Set.of("project","projectRootId","buildId","extensionInstanceId")),"INVALID_ARGUMENTS");for(String key:scope.keySet())need(scope.get(key).isJsonPrimitive()&&scope.getAsJsonPrimitive(key).isString(),"INVALID_ARGUMENTS");
                need(build.equals(Extension.str(scope,"buildId",""))&&instance.equals(Extension.str(scope,"extensionInstanceId",""))&&selected.chain.get("application.projectName").equals(Extension.str(scope,"project",""))&&selected.chain.get(ProjectIdentity.ROOT+".channelId").equals(Extension.str(scope,"projectRootId","")),"STALE_TARGET");
                before=actual=chain(g,getters);phase="preflight";need(selected.chain.get("context").equals(before.get("context")),"STALE_TARGET");idle(before);
                if(isOpen()){
                    need(selected.originId==null&&selected.browser==null,"INVALID_OPEN_CONTEXT");if(action.equals("openAt")){placement="index";need(r.has("position")&&r.get("position").isJsonPrimitive()&&r.getAsJsonPrimitive("position").isNumber(),"INVALID_ARGUMENTS");try{position=r.get("position").getAsBigDecimal().intValueExact();}catch(Exception e){throw new IllegalArgumentException("INVALID_ARGUMENTS");}need(position>=0&&position<128&&position<=(int)before.get("count"),"INSERTION_POSITION_OUT_OF_RANGE");need(((Number)before.get(TrackChainBrowserState.BANK+".scrollPosition")).intValue()==0,"INDEX_INSERTION_REQUIRES_ZERO_OFFSET");}else{placement=DevicePresets.text(r,"placement");need(Set.of("start","end").contains(placement),"INVALID_ARGUMENTS");position=placement.equals("start")?0:(int)before.get("count");}need(Boolean.FALSE.equals(before.get("popupBrowser.exists")),"BROWSER_ALREADY_OPEN");need((int)before.get("count")<128,"COMPLETE_TRACK_CHAIN_REQUIRED");
                }else{
                    origin=g.trackChainBrowserOrigin;need(selected.originId!=null&&origin!=null&&selected.originId.equals(origin.id),"TRACK_CHAIN_BROWSER_ORIGIN_UNKNOWN");originGuard(g,origin,before,build,instance);placement=origin.placement;position=origin.position;deviceName=DevicePresets.text(r,"expectedDeviceName");need(!deviceName.isBlank()&&deviceName.length()<=1024,"INVALID_ARGUMENTS");
                    Map<String,Object> browser=BrowserResults.snapshot(g,getters,true);need(selected.browser!=null&&selected.browser.get("context").equals(browser.get("context")),"STALE_BROWSER_ITEM");int index=(int)browser.get("selectedIndexInWindow");need(index>=0,"BROWSER_SELECTION_NOT_IN_WINDOW");int local=index-(int)browser.get("offset");need(((List<Map<String,Object>>)browser.get("items")).get(local).get("name").equals(DevicePresets.text(r,"expectedSelectedResultName")),"STALE_BROWSER_ITEM");
                }
                indexedBank();Map<String,Object> second=chain(g,getters);indexedBank();need(before.get("context").equals(second.get("context")),"CONCURRENT_CHANGE");if(action.equals("commit")){Map<String,Object> again=BrowserResults.snapshot(g,getters,true);need(selected.browser.get("context").equals(again.get("context")),"CONCURRENT_CHANGE");originGuard(g,origin,second,build,instance);}
                actual=second;if(dry){done=true;return;}
                need(g.trackChainBrowserTicket==selected,"STALE_TARGET");g.trackChainBrowserTicket=null;g.trackChainBrowserOrigin=null;g.browserCommitOrigin=null;g.launcherClipBrowserTicket=null;consumed=true;
                if(action.equals("openAt")){CommandEvidence.dispatch(mutation,TrackChainBrowserState.BANK,"DeviceBank.browseToInsertDevice(int)",()->g.trackChainBrowserBinding.bank().browseToInsertDevice(position));}
                else if(isOpen()){InsertionPoint point=placement.equals("start")?g.trackChainBrowserBinding.start():g.trackChainBrowserBinding.end();CommandEvidence.dispatch(mutation,"trackChainBrowser."+placement,"InsertionPoint.browse()",point::browse);}
                else CommandEvidence.dispatch(mutation,"popupBrowser","PopupBrowser.commit()",g.trackChainBrowserBinding.browser()::commit);
            }catch(Exception e){fail(e);}
        }
        void indexedBank(){if(!action.equals("openAt")&&(origin==null||!origin.placement.equals("index")))return;DeviceBank bank=g.trackChainBrowserBinding.bank();int size=TransportNavigation.getter(getters,TrackChainBrowserState.BANK,"Bank.getSizeOfBank()",bank::getSizeOfBank),capacity=TransportNavigation.getter(getters,TrackChainBrowserState.BANK,"Bank.getCapacityOfBank()",bank::getCapacityOfBank);need(size==128&&capacity==128,"COMPLETE_TRACK_CHAIN_REQUIRED");}
        boolean isOpen(){return action.equals("open")||action.equals("openAt");}
        void fail(Exception e){done=true;verified=false;String code=e instanceof IllegalArgumentException&&e.getMessage()!=null&&e.getMessage().matches("[A-Z_]+")?e.getMessage():"BITWIG_API_ERROR";failure=mutation.executed()==null?"EXECUTION_UNKNOWN":getters.executed()==null?"GUARD_READ_UNKNOWN":code;if(mutation.executed()==null||getters.executed()==null||!Boolean.FALSE.equals(mutation.executed()))lock();}
        void lock(){g.trackChainBrowserWritesUncertain=true;g.browserResultWritesUncertain=true;if(getters.executed()==null)g.trackChainBrowserReadUnknown=true;g.trackChainBrowserTicket=null;g.trackChainBrowserOrigin=null;}
        boolean advance(long next){if(done)return true;if(next<=tick)return false;tick=next;try{
            available(g,build,instance);indexedBank();actual=chain(g,getters);indexedBank();phase="later_readback";idle(actual);boolean match;
            if(isOpen()){
                need(before.get("chainAnchor").equals(actual.get("chainAnchor")),"STALE_TRACK_CHAIN");match=Boolean.TRUE.equals(actual.get("popupBrowser.exists"))&&revision(actual,"popupBrowser.exists")==revision(before,"popupBrowser.exists")+1;
            }else{
                need(origin.chain.get("identityAnchor").equals(actual.get("identityAnchor")),"STALE_TARGET");int count=(int)origin.chain.get("count");List<Map<String,Object>> items=(List<Map<String,Object>>)actual.get("items"),previous=(List<Map<String,Object>>)origin.chain.get("items");
                match=Boolean.FALSE.equals(actual.get("popupBrowser.exists"))&&revision(actual,"popupBrowser.exists")==origin.browserRevision+1&&(int)actual.get("count")==count+1&&revision(actual,TrackChainBrowserState.BANK+".itemCount")>revision(origin.chain,TrackChainBrowserState.BANK+".itemCount");
                if(position>=items.size())match=false;else{Map<String,Object> loaded=items.get(position);match&=deviceName.equals(loaded.get("name"))&&revision(actual,TrackChainBrowserState.BANK+"."+position+".name")>((Number)((Map<?,?>)origin.chain.get("nameRevisionBaselines")).get(TrackChainBrowserState.BANK+"."+position+".name")).longValue();List<Map<String,Object>> expected=new ArrayList<>(previous);expected.add(position,loaded);for(int i=0;i<expected.size();i++){Map<String,Object> row=new LinkedHashMap<>(expected.get(i));row.put("position",i);expected.set(i,row);}match&=expected.equals(items);}
            }
            String current=(String)actual.get("context");passes=match?(Objects.equals(current,lastContext)?passes+1:1):0;lastContext=match?current:null;
            if(passes>=2){done=verified=true;if(isOpen())g.trackChainBrowserOrigin=new Origin(UUID.randomUUID().toString(),placement,position,build,instance,(String)actual.get("cursorTrack.channelId"),actual,revision(actual,"popupBrowser.exists"));}return done;
        }catch(Exception e){fail(e);return true;}}
        Map<String,Object> result(){if(!done&&!Boolean.FALSE.equals(mutation.executed()))lock();Map<String,Object> out=new LinkedHashMap<>();out.put("success",failure==null&&(dry||verified));out.put("verified",verified);out.put("executed",mutation.executed());out.put("executionUnknown",mutation.executed()==null);out.put("guardExecutionUnknown",getters.executed()==null);out.put("state",failure!=null?failure:dry?"DRY_RUN":verified?(action.equals("state")||action.equals("commitState"))?"OBSERVED_STATE_READ":"TARGET_STATE_VERIFIED":"READBACK_MISMATCH");out.put("action",action);if(action.equals("openAt")||action.equals("commit")&&"index".equals(placement))out.put("insertionPosition",position);out.put("before",before);out.put("actual",actual);out.put("actualSnapshotPhase",phase);out.put("getterPasses",passes);out.put("commandContextConsumed",consumed);out.put("originConsumed",action.equals("commit")&&consumed);out.put("browserOpened",isOpen()&&verified);out.put("originPrepared",isOpen()&&verified&&g.trackChainBrowserOrigin!=null);out.put("insertionVerified",action.equals("commit")&&verified);out.put("writesUncertainUntilReload",g.trackChainBrowserWritesUncertain);out.put("preservedDeviceNamesTypesAndEnabledOnly",true);out.put("persistentDeviceIdentitiesVerified",false);out.put("fullPluginStateVerified",false);out.put("browserTargetIdentityNativeVerified",false);out.put("audioVerified",false);out.put("persistenceVerified",false);out.put("undoVerified",false);out.put("noAutomaticRetry",true);out.put("automaticRollback",false);out.put("executionScope","explicit_bound_track_chain_browser_only");out.put("guardCallEvidence",((Map<?,?>)CommandEvidence.withReceipt(getters,Map.of())).get("nativeCallEvidence"));if(!Boolean.TRUE.equals(out.get("success")))out.put("error",Map.of("code",failure==null?"READBACK_MISMATCH":failure,"message","Trackketten-Browserzustand oder Einbau ist nicht unabhängig bestätigt; keine automatische Wiederholung oder Rückstellung."));return out;}
    }
}
