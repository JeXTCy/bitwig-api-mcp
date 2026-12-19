package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;

/** C3 generic mutation boundary. Object identity also covers alternate handles.
 * Init records existing references only; guards never call a host accessor. */
final class TrackBankGuards {
    static boolean navigationPath(String path){for(String scope:TrackBankWindow.BANKS)if(path.equals(scope+".scrollPosition")||path.equals(scope+".cursorIndex"))return true;return false;}
    static void registered(Graph g,String path,Object object){
        DeviceBankWindow.registered(g,path,object);
        if(TrackBankWindow.BANKS.contains(path)&&object instanceof TrackBank)g.guardedTrackBanks.add(object);
        if(navigationPath(path)&&object!=null)g.guardedTrackBankValues.add(object);
    }
    static boolean bank(Graph g,String path,Object target){
        if(TrackBankWindow.BANKS.contains(path)||g.guardedTrackBanks.contains(target))return true;
        for(String scope:TrackBankWindow.BANKS){if(target!=null&&target==g.nodes.get(scope))return true;if(g.trackBankWindows!=null){var binding=g.trackBankWindows.banks.get(scope);if(binding!=null&&target==binding.bank)return true;}}
        return false;
    }
    static boolean value(Graph g,String path,Object target){
        if(navigationPath(path)||g.guardedTrackBankValues.contains(target))return true;
        for(String scope:TrackBankWindow.BANKS){if(target!=null&&(target==g.nodes.get(scope+".scrollPosition")||target==g.nodes.get(scope+".cursorIndex")))return true;if(g.trackBankWindows!=null){var binding=g.trackBankWindows.banks.get(scope);if(binding!=null&&target==binding.metadata.get("scrollPosition").ref)return true;}}
        return false;
    }
    static void set(Graph g,String path){PunchRecordingRegion.genericGuard(g,path,g.nodes.get(path),"set");TrackMonitoringState.genericGuard(g,path,g.nodes.get(path),"set");PerformanceMixState.genericGuard(g,path,g.nodes.get(path),"set");TransportPreferences.genericGuard(g,path,g.nodes.get(path),"set");ArrangerLoopState.genericGuard(g,path,g.nodes.get(path),"set");TimeSignatureState.genericGuard(g,path,g.nodes.get(path),"set");DeviceBankWindow.setGuard(g,path);if(value(g,path,g.nodes.get(path)))throw new IllegalArgumentException("TRACK_BANK_TYPED_TOOL_REQUIRED");}
    static boolean guarded(Graph g,String path,Object target,String method){
        boolean bankMutation=method.startsWith("set")||method.startsWith("addBinding")||method.equals("followCursorTrack")||method.equals("cursorIndex")||method.startsWith("scroll")&&!method.equals("scrollPosition");
        boolean valueMutation=method.startsWith("set")||method.startsWith("inc");
        return PerformanceMixState.uncertainMutation(g,path,target,method)||TransportPreferences.uncertainMutation(g,path,target,method)||ArrangerLoopState.uncertainMutation(g,path,target,method)||TimeSignatureState.uncertainMutation(g,path,target,method)||DeviceBankWindow.guarded(g,path,target,method)||bank(g,path,target)&&bankMutation||value(g,path,target)&&valueMutation;
    }
    static void invoke(Graph g,String path,Object target,String method){PunchRecordingRegion.genericGuard(g,path,target,method);TrackMonitoringState.genericGuard(g,path,target,method);PerformanceMixState.genericGuard(g,path,target,method);TransportPreferences.genericGuard(g,path,target,method);ArrangerLoopState.genericGuard(g,path,target,method);TimeSignatureState.genericGuard(g,path,target,method);DeviceBankWindow.invokeGuard(g,path,target,method);if(guarded(g,path,target,method))throw new IllegalArgumentException("TRACK_BANK_TYPED_TOOL_REQUIRED");}
    static void result(Graph g,String path,String method,Object result){PunchRecordingRegion.aliasResult(g,path,method,result);TrackMonitoringState.aliasResult(g,path,method,result);PerformanceMixState.aliasResult(g,path,method,result);TransportPreferences.aliasResult(g,path,method,result);ArrangerLoopState.aliasResult(g,path,method,result);DeviceBankWindow.resultGuard(g,path,method,result);if(result!=null&&bank(g,path,g.nodes.get(path))&&(method.equals("scrollPosition")||method.equals("cursorIndex")))g.guardedTrackBankValues.add(result);}
    static void arguments(Graph g,String method,Object[] arguments){DeviceBankWindow.argumentsGuard(g,method,arguments);if(method.contains("Binding"))for(Object argument:arguments)PunchRecordingRegion.genericGuard(g,"",argument,method);if(method.contains("Binding"))for(Object argument:arguments)TrackMonitoringState.genericGuard(g,"",argument,method);if(method.contains("Binding"))for(Object argument:arguments)if(bank(g,"",argument)||value(g,"",argument))throw new IllegalArgumentException("TRACK_BANK_TYPED_TOOL_REQUIRED");}
    static int size(TrackBank bank){int size=bank.getSizeOfBank(),capacity=bank.getCapacityOfBank();if(size<0||size>capacity||capacity>256)throw new IllegalArgumentException("TRACK_BANK_WINDOW_INVALID");return size;}
}
