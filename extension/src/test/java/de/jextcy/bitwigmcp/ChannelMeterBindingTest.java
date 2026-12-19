package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Proxy;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

/** Offline public-API proxy tests; these do not verify callbacks in a running Bitwig process. */
final class ChannelMeterBindingTest {
    static int checks;

    static final class Fixture {
        final String path = "tracks.0";
        final Graph graph = new Graph();
        final Map<String,Object> legacy = new LinkedHashMap<>();
        final StringValue root;
        final StringValue channelId;
        final SettableStringValue name;
        final BooleanValue exists;
        final Channel channel;
        final ChannelMeterBinding.Binding binding;

        Fixture(int rootFailureGet, boolean rejectFirstChannelId, int channelIdFailureGet) {
            root = stringValue("root-id", rootFailureGet);
            channelId = stringValue("channel-id", channelIdFailureGet);
            StringValue wrongId = stringValue("wrong-id", 0);
            name = settableStringValue("Meter Track", 0);
            exists = (BooleanValue)Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{BooleanValue.class}, (p,m,a) -> switch (m.getName()) {
                case "get", "getAsBoolean" -> true;
                case "toString" -> "observed BooleanValue";
                default -> null;
            });
            AtomicInteger idCalls = new AtomicInteger();
            channel = (Channel)Proxy.newProxyInstance(getClass().getClassLoader(), new Class[]{Channel.class}, (p,m,a) -> switch (m.getName()) {
                case "channelId" -> rejectFirstChannelId && idCalls.getAndIncrement() == 0 ? wrongId : channelId;
                case "name" -> name;
                case "exists" -> exists;
                case "toString" -> "observed Channel";
                default -> null;
            });
            register(graph, LaterReadback.ROOT, root);
            register(graph, path + ".channelId", channelId);
            register(graph, path + ".name", name);
            register(graph, path + ".exists", exists);
            graph.nodes.put(path, channel);
            binding = new ChannelMeterBinding.Binding(graph, path, channel, legacy);
            graph.channelMeterBindings.put(path, binding);
        }

        JsonObject receipt() {
            JsonObject request = new JsonObject();
            request.addProperty("path", path);
            return new Gson().toJsonTree(ChannelMeterBinding.receipt(graph, request)).getAsJsonObject();
        }
    }

    static void register(Graph graph, String path, Object value) {
        graph.nodes.put(path, value);
        graph.revisions.put(path, 1L);
    }

    static StringValue stringValue(String value, int throwOnGet) {
        AtomicInteger getCalls = new AtomicInteger();
        return (StringValue)Proxy.newProxyInstance(ChannelMeterBindingTest.class.getClassLoader(), new Class[]{StringValue.class}, (p,m,a) -> switch (m.getName()) {
            case "get" -> {
                if (throwOnGet > 0 && getCalls.incrementAndGet() == throwOnGet) throw new IllegalStateException("private fixture marker");
                yield value;
            }
            case "toString" -> "observed StringValue";
            default -> null;
        });
    }

    static SettableStringValue settableStringValue(String value, int throwOnGet) {
        AtomicInteger getCalls = new AtomicInteger();
        return (SettableStringValue)Proxy.newProxyInstance(ChannelMeterBindingTest.class.getClassLoader(), new Class[]{SettableStringValue.class}, (p,m,a) -> switch (m.getName()) {
            case "get" -> {
                if (throwOnGet > 0 && getCalls.incrementAndGet() == throwOnGet) throw new IllegalStateException("private fixture marker");
                yield value;
            }
            case "toString" -> "observed SettableStringValue";
            default -> null;
        });
    }

    static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    static Map<String,Object> failure(Fixture fixture, String field, int value, String expectedCategory) {
        fixture.binding.observe(field, value);
        Map<String,Object> receipt = ChannelMeterBinding.receipt(fixture.graph, fixtureRequest(fixture.path));
        check(Boolean.FALSE.equals(receipt.get("success")), "Invalid callback reported success");
        check("METER_CALLBACK_INVALID".equals(((Map<?,?>)receipt.get("error")).get("code")), "Invalid callback error code changed");
        Object evidence = receipt.get("callbackFailureCategories");
        check(evidence instanceof List<?> && ((List<?>)evidence).size() == 1, "Missing allowlisted callback failure category: " + receipt);
        Map<?,?> row = (Map<?,?>)((List<?>)evidence).get(0);
        check(field.equals(row.get("field")) && expectedCategory.equals(row.get("category")), "Wrong callback failure evidence: " + row);
        String serialized = new Gson().toJson(receipt);
        check(!serialized.contains("private fixture marker") && !serialized.contains("wrong-id") && !serialized.contains(String.valueOf(value)), "Callback diagnostics leaked raw details: " + serialized);
        return receipt;
    }

    static JsonObject fixtureRequest(String path) {
        JsonObject request = new JsonObject();
        request.addProperty("path", path);
        return request;
    }

    static void staleSourceScopeNeedsFreshCallback() {
        Fixture fixture = new Fixture(0, false, 0);
        int value = 100;
        for (String field : ChannelMeterBinding.FIELDS) fixture.binding.observe(field, value++);
        Map<String,ChannelMeterBinding.Observation> cached = new LinkedHashMap<>(fixture.binding.observations);
        Map<String,Object> legacy = new LinkedHashMap<>(fixture.legacy);

        fixture.graph.revisions.put(LaterReadback.ROOT, 2L);
        Map<String,Object> stale = ChannelMeterBinding.receipt(fixture.graph, fixtureRequest(fixture.path));
        check(Boolean.FALSE.equals(stale.get("success")), "Old-scope meter callbacks were accepted");
        check("METER_CALLBACK_SCOPE_STALE".equals(((Map<?,?>)stale.get("error")).get("code")), "Stale source returned the wrong error");
        check(Boolean.FALSE.equals(stale.get("sourceBindingVerified")) && stale.get("data") == null, "Stale meter data was promoted into the current scope");
        Map<?,?> diagnostic = (Map<?,?>)stale.get("callbackScopeFailure");
        check(diagnostic != null && "rmsLeft".equals(diagnostic.get("field")), "Stale callback field was not identified");
        check(((List<?>)diagnostic.get("differences")).contains("rootObservedRevision"), "Stale root epoch was not measured: " + diagnostic.get("differences"));
        check(Boolean.TRUE.equals(diagnostic.get("noCallbackRetaggingPerformed")), "Stale callbacks were retagged");
        check(Boolean.FALSE.equals(stale.get("newMeterObserversCreated")), "Read unexpectedly created meter observers");
        for (String field : ChannelMeterBinding.FIELDS) {
            check(fixture.binding.observations.get(field) == cached.get(field), "Stale read replaced a cached callback");
        }
        check(legacy.equals(fixture.legacy), "Stale read changed the compatibility cache");

        value = 200;
        for (String field : ChannelMeterBinding.FIELDS) fixture.binding.observe(field, value++);
        Map<String,Object> refreshed = ChannelMeterBinding.receipt(fixture.graph, fixtureRequest(fixture.path));
        check(Boolean.TRUE.equals(refreshed.get("success")) && Boolean.TRUE.equals(refreshed.get("verified")), "Fresh callbacks for the new scope were not accepted");
        Map<?,?> meters = (Map<?,?>)((Map<?,?>)refreshed.get("data")).get("meter");
        check(Integer.valueOf(200).equals(((Map<?,?>)meters.get("rmsLeft")).get("value")), "Fresh callback value was not read after a new observation");
        check(fixture.binding.observations.get("rmsLeft") != cached.get("rmsLeft"), "New scope reused the prior callback observation");
    }

    static void run() {
        Fixture valid = new Fixture(0, false, 0);
        int[] values = {0, 1023, 1, 1022};
        for (int i=0;i<ChannelMeterBinding.FIELDS.size();i++) valid.binding.observe(ChannelMeterBinding.FIELDS.get(i), values[i]);
        Map<String,Object> validReceipt = ChannelMeterBinding.receipt(valid.graph, fixtureRequest(valid.path));
        check(Boolean.TRUE.equals(validReceipt.get("success")) && Boolean.TRUE.equals(validReceipt.get("verified")), "Valid meter boundaries were not accepted");
        Map<?,?> data = (Map<?,?>)validReceipt.get("data");
        Map<?,?> meters = (Map<?,?>)data.get("meter");
        check(((Map<?,?>)meters.get("rmsLeft")).get("value").equals(0), "Lower meter boundary changed");
        check(((Map<?,?>)meters.get("peakLeft")).get("value").equals(1023), "Upper meter boundary changed");
        check(Boolean.FALSE.equals(validReceipt.get("newMeterObserversCreated")), "Read created meter observers");

        failure(new Fixture(0, false, 0), "peakLeft", 1024, "VALUE_OUT_OF_RANGE");
        failure(new Fixture(0, false, 0), "rmsRight", -1, "VALUE_OUT_OF_RANGE");
        Fixture unknownScope = new Fixture(0, false, 2);
        failure(unknownScope, "rmsLeft", 42, "SCOPE_UNKNOWN");
        failure(new Fixture(0, true, 0), "rmsLeft", 42, "SCOPE_REJECTED");
        failure(new Fixture(1, false, 0), "rmsLeft", 42, "SCOPE_OBSERVATION_FAILED");
        staleSourceScopeNeedsFreshCallback();
        System.out.println("ChannelMeterBindingTest PASS checks=" + checks + " nativeBitwigVerified=false");
    }
}
