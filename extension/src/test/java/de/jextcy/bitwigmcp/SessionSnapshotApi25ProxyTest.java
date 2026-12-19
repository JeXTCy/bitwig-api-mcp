package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.ColorValueChangedCallback;
import com.bitwig.extension.callback.StringValueChangedCallback;
import com.bitwig.extension.controller.api.BooleanValue;
import com.bitwig.extension.controller.api.ClipLauncherSlot;
import com.bitwig.extension.controller.api.IntegerValue;
import com.bitwig.extension.controller.api.ObjectProxy;
import com.bitwig.extension.controller.api.SettableColorValue;
import com.bitwig.extension.controller.api.StringValue;
import com.google.gson.JsonObject;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;

/** API-25 public-interface proxies for SessionSnapshot paging and honest read failures. */
public final class SessionSnapshotApi25ProxyTest {
    private static int checks;

    private static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    private static final class Fixture {
        final Graph graph = new Graph();

        Fixture() {
            graph.register("application.projectName", GraphTest.observedValue(StringValue.class, "Offline Project"), 0);
            graph.register(ProjectIdentity.ROOT + ".channelId", GraphTest.observedValue(StringValue.class, "offline-root"), 0);
            graph.register(ProjectIdentity.ROOT + ".exists", GraphTest.observedValue(BooleanValue.class, true), 0);
        }

        void add(String path, Object value) {
            graph.register(path, value, 0);
        }

        JsonObject request(String prefix, int offset, int limit) {
            JsonObject request = new JsonObject();
            request.addProperty("path", prefix);
            request.addProperty("offset", offset);
            request.addProperty("limit", limit);
            return request;
        }

        Map<String, Object> read(String prefix, int offset, int limit) {
            Map<String, Object> result = SessionSnapshot.read(graph, request(prefix, offset, limit));
            check(Boolean.FALSE.equals(result.get("executed")), "Snapshot read must remain explicitly non-mutating");
            return result;
        }
    }

    private static Map<?, ?> coverage(Map<String, Object> result) {
        return (Map<?, ?>) result.get("coverage");
    }

    private static void pagingUsesSortedPrefixOffsets() {
        Fixture fixture = new Fixture();
        fixture.add("snapshot.values.zeta", GraphTest.observedValue(StringValue.class, "z"));
        fixture.add("snapshot.values.alpha", GraphTest.observedValue(StringValue.class, "a"));
        fixture.add("snapshot.values.bravo", GraphTest.observedValue(StringValue.class, "b"));

        Map<String, Object> middle = fixture.read("snapshot.values.", 1, 1);
        List<?> entries = (List<?>) middle.get("entries");
        check(Boolean.TRUE.equals(middle.get("success")) && Boolean.TRUE.equals(middle.get("verified")),
            "A fully observed page should be verified");
        check(entries.size() == 1 && "snapshot.values.bravo".equals(((Map<?, ?>) entries.get(0)).get("target")),
            "Prefix paging should sort registered paths before applying offset");
        check(Integer.valueOf(3).equals(coverage(middle).get("totalRegisteredValues"))
                && Integer.valueOf(1).equals(coverage(middle).get("offset"))
                && Integer.valueOf(1).equals(coverage(middle).get("returnedEntries"))
                && Integer.valueOf(2).equals(coverage(middle).get("nextOffset")),
            "Coverage should describe the requested prefix page and next offset");
        check(Boolean.FALSE.equals(coverage(middle).get("completeRegistryPrefixCoverage"))
                && Boolean.FALSE.equals(coverage(middle).get("crossPageAtomic")),
            "A noninitial page must not claim complete or cross-page atomic coverage");
        check(((Map<?, ?>) middle.get("data")).keySet().equals(java.util.Set.of("snapshot.values.bravo")),
            "Data must contain only values from the requested page");

        Map<String, Object> first = fixture.read("snapshot.values.", 0, 3);
        check(Boolean.TRUE.equals(coverage(first).get("completeRegistryPrefixCoverage"))
                && coverage(first).get("nextOffset") == null,
            "An observed page covering the entire prefix should advertise complete prefix coverage");

        Map<String, Object> end = fixture.read("snapshot.values.", 3, 1);
        check(((List<?>) end.get("entries")).isEmpty() && coverage(end).get("nextOffset") == null,
            "An exact-end offset should return an empty page without inventing a next page");

        Map<String, Object> beyond = fixture.read("snapshot.values.", 4, 1);
        check(Boolean.FALSE.equals(beyond.get("success"))
                && "SNAPSHOT_OFFSET_OUT_OF_RANGE".equals(((Map<?, ?>) beyond.get("error")).get("code")),
            "An offset beyond the filtered prefix should fail closed");
    }

    private static void unavailableTargetsNeedObservedEvidence() {
        Fixture fixture = new Fixture();
        BooleanValue absent = (BooleanValue) GraphTest.observedValue(BooleanValue.class, false);
        ObjectProxy parent = (ObjectProxy) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{ObjectProxy.class},
            (proxy, method, args) -> method.getName().equals("exists") ? absent : null);
        fixture.graph.nodes.put("absent", parent);
        fixture.add("absent.exists", absent);
        fixture.add("absent.name", GraphTest.observedValue(StringValue.class, "must-not-be-used-as-a-default"));

        Map<String, Object> result = fixture.read("absent.", 0, 8);
        Map<?, ?> coverage = coverage(result);
        List<?> entries = (List<?>) result.get("entries");
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")),
            "A witnessed absent parent should be classified as unavailable rather than as a getter failure");
        check(Integer.valueOf(1).equals(coverage.get("unavailableTargets"))
                && Integer.valueOf(0).equals(coverage.get("failedValues"))
                && ((Map<?, ?>) result.get("data")).containsKey("absent.exists"),
            "Observed exists=false is a real value; only the absent child should be unavailable");
        Map<?, ?> observedExists = entries.stream().map(raw -> (Map<?, ?>) raw)
            .filter(entry -> "absent.exists".equals(entry.get("target"))).findFirst().orElseThrow();
        Map<?, ?> absentChild = entries.stream().map(raw -> (Map<?, ?>) raw)
            .filter(entry -> "absent.name".equals(entry.get("target"))).findFirst().orElseThrow();
        check("OBSERVED_VALUE_READ".equals(observedExists.get("state"))
                && Boolean.TRUE.equals(observedExists.get("verified"))
                && Boolean.FALSE.equals(((Map<?, ?>) ((Map<?, ?>) result.get("data")).get("absent.exists")).get("value")),
            "The public false exists value should remain visible as a confirmed metadata sample");
        check("TARGET_NOT_PRESENT".equals(absentChild.get("state"))
                && Boolean.FALSE.equals(absentChild.get("verified"))
                && absentChild.get("absenceEvidence") instanceof Map<?, ?>,
            "An unavailable child should carry observed parent-absence evidence without a fabricated value");

        Fixture unobservedFixture = new Fixture();
        BooleanValue unobservedAbsent = unobservedBoolean(false);
        ObjectProxy unobservedParent = (ObjectProxy) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{ObjectProxy.class},
            (proxy, method, args) -> method.getName().equals("exists") ? unobservedAbsent : null);
        unobservedFixture.graph.nodes.put("unobserved", unobservedParent);
        unobservedFixture.add("unobserved.exists", unobservedAbsent);
        unobservedFixture.add("unobserved.name", GraphTest.observedValue(StringValue.class, "not-an-absence-proof"));

        Map<String, Object> unobserved = unobservedFixture.read("unobserved.", 0, 8);
        check(Boolean.FALSE.equals(unobserved.get("success"))
                && Integer.valueOf(0).equals(coverage(unobserved).get("unavailableTargets"))
                && Integer.valueOf(2).equals(coverage(unobserved).get("failedValues")),
            "An unobserved default-false getter must not prove that a target is absent");
    }

    private static BooleanValue unobservedBoolean(boolean value) {
        return (BooleanValue) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{BooleanValue.class},
            (proxy, method, args) -> switch (method.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> null;
                case "get" -> value;
                default -> null;
            });
    }

    private static void emptyClipColorIsExplicitlyUnavailable() {
        Fixture fixture = new Fixture();
        BooleanValue exists = (BooleanValue) GraphTest.observedValue(BooleanValue.class, true);
        BooleanValue hasContent = (BooleanValue) GraphTest.observedValue(BooleanValue.class, false);
        IntegerValue sceneIndex = (IntegerValue) GraphTest.observedValue(IntegerValue.class, 0);
        var slotName = GraphTest.observedValue(StringValue.class, "Empty slot");
        int[] colorReads = {0};
        SettableColorValue color = (SettableColorValue) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{SettableColorValue.class},
            (proxy, method, args) -> {
                if (method.getName().equals("markInterested")) return null;
                if (method.getName().equals("addValueObserver")) {
                    ((ColorValueChangedCallback) args[0]).valueChanged(0.1f, 0.2f, 0.3f);
                    return null;
                }
                if (List.of("red", "green", "blue", "alpha").contains(method.getName())) {
                    colorReads[0]++;
                    throw new AssertionError("Empty launcher slot color must not be read as clip content");
                }
                return null;
            });
        ClipLauncherSlot slot = (ClipLauncherSlot) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{ClipLauncherSlot.class},
            (proxy, method, args) -> switch (method.getName()) {
                case "exists" -> exists;
                case "hasContent" -> hasContent;
                case "color" -> color;
                case "sceneIndex" -> sceneIndex;
                case "name" -> slotName;
                default -> null;
            });
        fixture.add("slot", slot);
        fixture.add("slot.exists", exists);
        fixture.add("slot.hasContent", hasContent);
        fixture.add("slot.color", color);

        Map<String, Object> result = fixture.read("slot.color", 0, 8);
        Map<?, ?> entry = (Map<?, ?>) ((List<?>) result.get("entries")).get(0);
        Map<?, ?> coverage = coverage(result);
        check(Boolean.TRUE.equals(result.get("success"))
                && Integer.valueOf(1).equals(coverage.get("unavailableTargets"))
                && Integer.valueOf(0).equals(coverage.get("failedValues")),
            "A proven empty slot should be represented as unavailable clip content");
        check("CLIP_CONTENT_NOT_PRESENT".equals(entry.get("state"))
                && Boolean.FALSE.equals(entry.get("verified"))
                && ((Map<?, ?>) entry.get("absenceEvidence")).containsKey("contentObservedRevision"),
            "The empty-slot entry should expose its exact observed content witness");
        check(((Map<?, ?>) result.get("data")).isEmpty() && colorReads[0] == 0,
            "No color default or clip-color getter should be used for an empty slot");
    }

    private static void getterFailuresStayPerEntryAndSanitized() {
        Fixture fixture = new Fixture();
        fixture.add("snapshot.values.ok", GraphTest.observedValue(StringValue.class, "confirmed"));
        fixture.add("snapshot.values.broken", failingString());

        Map<String, Object> result = fixture.read("snapshot.values.", 0, 8);
        Map<?, ?> coverage = coverage(result);
        List<?> entries = (List<?>) result.get("entries");
        Map<?, ?> broken = entries.stream().map(raw -> (Map<?, ?>) raw)
            .filter(entry -> "snapshot.values.broken".equals(entry.get("target"))).findFirst().orElseThrow();
        check(Boolean.FALSE.equals(result.get("success")) && Boolean.FALSE.equals(result.get("verified"))
                && "SNAPSHOT_INCOMPLETE".equals(result.get("state")),
            "A throwing public getter should make the page incomplete");
        check(Integer.valueOf(1).equals(coverage.get("failedValues"))
                && ((Map<?, ?>) result.get("data")).containsKey("snapshot.values.ok"),
            "A failed getter should not discard other confirmed samples in the page");
        check("VALUE_NOT_VERIFIED".equals(broken.get("state"))
                && "SYNTHETIC_GETTER_FAILURE".equals(((Map<?, ?>) broken.get("error")).get("code")),
            "Getter exceptions should have an explicit sanitized per-value code");
        check(!new com.google.gson.Gson().toJson(result).contains("private proxy failure detail"),
            "Getter exception details must not leak into the snapshot receipt");

        Fixture nullFixture = new Fixture();
        nullFixture.add("snapshot.values.null", observedString(null));
        Map<String, Object> nullResult = nullFixture.read("snapshot.values.", 0, 8);
        Map<?, ?> nullEntry = (Map<?, ?>) ((List<?>) nullResult.get("entries")).get(0);
        check(Boolean.FALSE.equals(nullResult.get("success"))
                && "READBACK_UNAVAILABLE".equals(((Map<?, ?>) nullEntry.get("error")).get("code")),
            "A null getter sample must be classified as unavailable rather than serialized as a value");
    }

    private static StringValue failingString() {
        return observedString("must-not-be-returned", true);
    }

    private static StringValue observedString(String value) {
        return observedString(value, false);
    }

    private static StringValue observedString(String value, boolean failOnGet) {
        return (StringValue) Proxy.newProxyInstance(
            SessionSnapshotApi25ProxyTest.class.getClassLoader(), new Class<?>[]{StringValue.class},
            (proxy, method, args) -> switch (method.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> {
                    ((StringValueChangedCallback) args[0]).valueChanged("observer-ready");
                    yield null;
                }
                case "get" -> {
                    if (failOnGet) throw new IllegalStateException("SYNTHETIC_GETTER_FAILURE: private proxy failure detail");
                    yield value;
                }
                default -> null;
            });
    }

    public static void main(String[] args) {
        pagingUsesSortedPrefixOffsets();
        unavailableTargetsNeedObservedEvidence();
        emptyClipColorIsExplicitlyUnavailable();
        getterFailuresStayPerEntryAndSanitized();
        System.out.println("SessionSnapshotApi25ProxyTest PASS checks=" + checks + " publicInterfaceMocks=true nativeBitwigVerified=false");
    }
}
