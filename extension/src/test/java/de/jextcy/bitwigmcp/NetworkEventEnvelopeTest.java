package de.jextcy.bitwigmcp;

import java.util.Map;
import java.util.List;

/** Confirms that asynchronous event envelopes carry the scope accepted by Bridge. */
public final class NetworkEventEnvelopeTest {
    static void require(boolean value,String message) {
        if(!value)throw new AssertionError(message);
    }

    public static void main(String[] args) {
        String instance="11111111-2222-4333-8444-555555555555";
        String build="a".repeat(64);
        Map<String,Object> stateEvent=Map.of("event","state","data",Map.of("projectName","TEST","buildId",build,"extensionInstanceId",instance));
        Map<String,Object> scoped=NativeEventEnvelope.wrap(stateEvent,instance,build);
        require(scoped.get("event").equals("state"),"event name changed");
        require(scoped.get("extensionInstanceId").equals(instance),"top-level instance identity missing");
        require(scoped.get("buildId").equals(build),"top-level build identity missing");
        require(((Map<?,?>)scoped.get("data")).get("projectName").equals("TEST"),"event data changed");
        require(!stateEvent.containsKey("extensionInstanceId"),"input event was mutated");

        Map<String,Object> selectionEvent=Map.of("event","track.selection_changed","data",Map.of("updates",List.of()));
        Map<String,Object> scopedSelection=NativeEventEnvelope.wrap(selectionEvent,instance,build);
        require(scopedSelection.get("extensionInstanceId").equals(instance),"non-state event instance identity missing");
        require(scopedSelection.get("buildId").equals(build),"non-state event build identity missing");
        require(scopedSelection.get("data").equals(selectionEvent.get("data")),"non-state event data changed");

        try {
            NativeEventEnvelope.wrap(stateEvent,null,build);
            throw new AssertionError("unscoped event accepted");
        } catch(IllegalArgumentException expected) {
            require(expected.getMessage().equals("EVENT_IDENTITY_NOT_READY"),"wrong missing-scope error");
        }
        System.out.println("NetworkEventEnvelopeTest: PASS");
    }
}
