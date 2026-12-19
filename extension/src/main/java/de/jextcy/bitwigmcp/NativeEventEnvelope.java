package de.jextcy.bitwigmcp;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Actual loaded Extension identity; does not alter command replies or API payloads. */
final class NativeEventEnvelope {
    private static final Pattern INSTANCE=Pattern.compile("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
    private static final Pattern BUILD=Pattern.compile("[0-9a-f]{64}");
    static boolean validIdentity(String instance,String build) {
        return instance!=null&&INSTANCE.matcher(instance).matches()&&build!=null&&BUILD.matcher(build).matches();
    }
    static Map<String,Object> wrap(Map<String,Object> event,String instance,String build) {
        if(!validIdentity(instance,build))throw new IllegalArgumentException("EVENT_IDENTITY_NOT_READY");
        if(!(event.get("event") instanceof String type)||type.isBlank()||!event.containsKey("data"))throw new IllegalArgumentException("INVALID_NATIVE_EVENT");
        if(type.equals("state")&&(!(event.get("data") instanceof Map<?,?> state)||!instance.equals(state.get("extensionInstanceId"))||!build.equals(state.get("buildId"))))
            throw new IllegalArgumentException("EVENT_STATE_IDENTITY_MISMATCH");
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("event",type);result.put("data",event.get("data"));
        result.put("extensionInstanceId",instance);result.put("buildId",build);
        return result;
    }
}
