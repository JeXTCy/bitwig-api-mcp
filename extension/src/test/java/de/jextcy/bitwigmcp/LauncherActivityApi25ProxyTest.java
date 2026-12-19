package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.*;
import java.util.*;

/** Synthetic API-25 proxy coverage for the launcher-activity getter operation. */
public final class LauncherActivityApi25ProxyTest {
    private static final int BANK_SIZE = 16;
    private static int checks;

    private static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected Object method: " + method.getName());
        };
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(LauncherActivityApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static final class ValueCell implements InvocationHandler {
        final Class<?> api;
        final String path;
        final List<Object> observers = new ArrayList<>();
        Object current;
        Object proxy;
        int getterCalls;
        int emitSameOnGetterCall = -1;

        ValueCell(Class<?> api, String path, Object current) {
            this.api = api;
            this.path = path;
            this.current = current;
            proxy = Proxy.newProxyInstance(LauncherActivityApi25ProxyTest.class.getClassLoader(),
                new Class<?>[] {api}, this);
        }

        @Override public Object invoke(Object receiver, Method method, Object[] args) {
            if (method.getDeclaringClass() == Object.class)
                return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
            return switch (method.getName()) {
                case "markInterested" -> null;
                case "addValueObserver" -> {
                    observers.add(args[0]);
                    publishOne(args[0], current);
                    yield null;
                }
                case "get" -> {
                    getterCalls++;
                    Object value = current;
                    if (getterCalls == emitSameOnGetterCall) {
                        emitSameOnGetterCall = -1;
                        publish(current);
                    }
                    yield value;
                }
                case "set", "setImmediately", "inc", "incImmediately" ->
                    throw new AssertionError("Read-only launcher fixture reached a mutator: " + path + "." + method.getName());
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call at " + path + ": " + method.getName());
            };
        }

        void change(Object value) {
            current = value;
            publish(value);
        }

        void publishCurrent() { publish(current); }

        private void publish(Object value) {
            for (Object observer : observers) publishOne(observer, value);
        }

        private static void publishOne(Object observer, Object value) {
            if (observer instanceof BooleanValueChangedCallback callback) callback.valueChanged((Boolean) value);
            else if (observer instanceof IntegerValueChangedCallback callback) callback.valueChanged((Integer) value);
            else if (observer instanceof StringValueChangedCallback callback) callback.valueChanged((String) value);
            else throw new AssertionError("Unexpected synthetic observer type: " + observer.getClass().getName());
        }
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String, ValueCell> values = new LinkedHashMap<>();
        final Track[] trackItems = new Track[BANK_SIZE];
        final Scene[] sceneItems = new Scene[BANK_SIZE];
        final ClipLauncherSlot[][] slotItems = new ClipLauncherSlot[BANK_SIZE][BANK_SIZE];
        final int[] itemGetterCalls = {0};
        final int[] dimensionGetterCalls = {0};
        final int[] mutatingCalls = {0};
        final TrackBank trackBank;
        final SceneBank sceneBank;

        Fixture() {
            add("application.projectName", StringValue.class, "Synthetic launcher project");
            add(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            add(ProjectIdentity.ROOT + ".channelId", StringValue.class, "synthetic-root-1");
            for (String path : List.of("transport.exists", "transport.isPlaying", "transport.isArrangerRecordEnabled",
                    "transport.isArrangerAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled")) {
                add(path, path.equals("transport.exists") ? BooleanValue.class : SettableBooleanValue.class,
                    path.equals("transport.exists"));
            }
            addBankValues("tracks", 1, 0, true);
            addBankValues("scenes", 1, 0, true);

            for (int i = 0; i < BANK_SIZE; i++) {
                String trackPath = "tracks." + i;
                boolean trackExists = i == 0;
                add(trackPath + ".exists", BooleanValue.class, trackExists);
                add(trackPath + ".channelId", StringValue.class, trackExists ? "synthetic-track-0" : "");
                add(trackPath + ".name", SettableStringValue.class, trackExists ? "Synthetic Track" : "");
                add(trackPath + ".isGroup", BooleanValue.class, false);
                addBankValues(trackPath + ".clipLauncherSlotBank", 1, 0, trackExists);
                add(trackPath + ".clipLauncherSlotBank.isMasterTrackContentShownOnTrackGroups", SettableBooleanValue.class, false);

                for (int j = 0; j < BANK_SIZE; j++) {
                    String slotPath = trackPath + ".clips." + j;
                    boolean slotExists = trackExists && j == 0;
                    add(slotPath + ".exists", BooleanValue.class, slotExists);
                    add(slotPath + ".sceneIndex", IntegerValue.class, j);
                    add(slotPath + ".name", SettableStringValue.class, slotExists ? "Synthetic Clip" : "");
                    for (String field : List.of("hasContent", "isPlaying", "isPlaybackQueued", "isRecording", "isRecordingQueued", "isStopQueued"))
                        add(slotPath + "." + field, BooleanValue.class, false);
                    slotItems[i][j] = slot(slotPath);
                }
                trackItems[i] = track(trackPath);
            }

            for (int i = 0; i < BANK_SIZE; i++) {
                String scenePath = "scenes." + i;
                boolean sceneExists = i == 0;
                add(scenePath + ".exists", BooleanValue.class, sceneExists);
                add(scenePath + ".sceneIndex", IntegerValue.class, i);
                add(scenePath + ".name", SettableStringValue.class, sceneExists ? "Synthetic Scene" : "");
                add(scenePath + ".clipCount", IntegerValue.class, sceneExists ? 1 : 0);
                sceneItems[i] = scene(scenePath);
            }

            sceneBank = bank(SceneBank.class, "scenes", null, sceneItems);
            trackBank = bank(TrackBank.class, "tracks", sceneBank, trackItems);
            graph.nodes.put("application", proxy(Application.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return ref("application.projectName");
                return unexpected("Application", m.getName());
            }));
            graph.nodes.put("project", proxy(Project.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Project");
                return unexpected("Project", m.getName());
            }));
            graph.nodes.put("transport", proxy(Transport.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic Transport");
                String path = "transport." + m.getName();
                if (values.containsKey(path)) return ref(path);
                return unexpected("Transport", m.getName());
            }));
            graph.nodes.put(ProjectIdentity.ROOT, trackRoot());

            for (String path : LauncherActivity.GLOBAL) graph.register(path, ref(path), 0);
            LauncherActivity.install(graph, trackBank);
            if (graph.launcherActivity == null) {
                throw new AssertionError("Synthetic API-25 launcher bank binding was not installed; warnings="
                    + graph.initializationWarnings);
            }
            check(true, "Synthetic API-25 launcher bank binding installed");
        }

        private Object unexpected(String api, String method) {
            if (method.startsWith("set") || method.startsWith("create") || method.startsWith("launch")
                    || method.startsWith("stop") || method.startsWith("scroll")) mutatingCalls[0]++;
            throw new AssertionError("Unexpected " + api + " API call: " + method);
        }

        private void add(String path, Class<?> api, Object current) {
            values.put(path, new ValueCell(api, path, current));
        }

        private void addBankValues(String path, int count, int offset, boolean exists) {
            add(path + ".exists", BooleanValue.class, exists);
            add(path + ".itemCount", IntegerValue.class, count);
            add(path + ".scrollPosition", SettableIntegerValue.class, offset);
        }

        private Object ref(String path) {
            ValueCell cell = values.get(path);
            if (cell == null) throw new AssertionError("Missing fixture value: " + path);
            return cell.proxy;
        }

        private Track trackRoot() {
            return proxy(Track.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic project root");
                if (m.getName().equals("clipLauncherSlotBank")) return unexpected("root Track", m.getName());
                String path = ProjectIdentity.ROOT + "." + m.getName();
                if (values.containsKey(path)) return ref(path);
                return unexpected("root Track", m.getName());
            });
        }

        private Track track(String path) {
            ClipLauncherSlotBank slots = bank(ClipLauncherSlotBank.class, path + ".clipLauncherSlotBank", null, slotItems[Integer.parseInt(path.substring(path.lastIndexOf('.') + 1))]);
            return proxy(Track.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                if (m.getName().equals("clipLauncherSlotBank")) return slots;
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("Track " + path, m.getName());
            });
        }

        private ClipLauncherSlot slot(String path) {
            return proxy(ClipLauncherSlot.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("ClipLauncherSlot " + path, m.getName());
            });
        }

        private Scene scene(String path) {
            return proxy(Scene.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + path);
                String valuePath = path + "." + m.getName();
                if (values.containsKey(valuePath)) return ref(valuePath);
                return unexpected("Scene " + path, m.getName());
            });
        }

        private <T> T bank(Class<T> api, String path, SceneBank scenes, Object[] items) {
            return proxy(api, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class) return objectMethod(p, m, a, "synthetic " + api.getSimpleName() + " " + path);
                return switch (m.getName()) {
                    case "exists" -> ref(path + ".exists");
                    case "itemCount" -> ref(path + ".itemCount");
                    case "scrollPosition" -> ref(path + ".scrollPosition");
                    case "getCapacityOfBank" -> { dimensionGetterCalls[0]++; yield BANK_SIZE; }
                    case "getSizeOfBank" -> { dimensionGetterCalls[0]++; yield BANK_SIZE; }
                    case "getItemAt" -> {
                        itemGetterCalls[0]++;
                        int index = (Integer) a[0];
                        if (index < 0 || index >= items.length) throw new AssertionError("Out-of-range public bank getter: " + path + "[" + index + "]");
                        yield items[index];
                    }
                    case "sceneBank" -> {
                        if (scenes == null) throw new AssertionError("Only the TrackBank owns the synthetic SceneBank");
                        yield scenes;
                    }
                    case "isMasterTrackContentShownOnTrackGroups" -> ref(path + ".isMasterTrackContentShownOnTrackGroups");
                    default -> unexpected(api.getSimpleName() + " " + path, m.getName());
                };
            });
        }

        JsonObject request(String freshness) {
            JsonObject request = new JsonObject();
            request.addProperty("op", "launcherActivity");
            request.addProperty("id", "launcher-api25-proxy");
            request.addProperty("deadline", 100_000L);
            request.addProperty("valueFreshness", freshness);
            return request;
        }

        Map<String, Object> operationResult(LauncherActivity.Operation operation) {
            return operation.result();
        }

        void requireNoMutation(String scenario) {
            check(mutatingCalls[0] == 0, scenario + " entered a launcher mutator");
        }
    }

    private static void assertLaterTickSuccess(Fixture fixture, LauncherActivity.Operation operation, String scenario) {
        if (operation.done) throw new AssertionError(scenario + " failed in constructor: " + fixture.operationResult(operation));
        check(!operation.advance(operation.startTick), scenario + " counted the constructor tick");
        check(!operation.advance(operation.startTick + 1), scenario + " completed after only one later frame");
        check(!operation.advance(operation.startTick + 1), scenario + " counted a repeated tick twice");
        check(operation.advance(operation.startTick + 2), scenario + " did not complete after two distinct later frames");
        Map<String, Object> result = fixture.operationResult(operation);
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")), scenario + " readback was not verified");
        check(Boolean.FALSE.equals(result.get("executed")) && Boolean.FALSE.equals(result.get("executionUnknown")), scenario + " claimed a mutation");
        check(Boolean.FALSE.equals(result.get("sceneCaptureExecuted")) && Boolean.FALSE.equals(result.get("audioVerified")), scenario + " overclaimed scope");
        check(Integer.valueOf(2).equals(result.get("getterPasses")), scenario + " did not report two getter frames");
        check(Integer.valueOf(2).equals(operation.passes) && operation.lastTick == operation.startTick + 2, scenario + " frame ticks were not distinct and later");
        check(result.get("actual") instanceof Map<?, ?> actual && Integer.valueOf(1).equals(actual.get("trackCount"))
                && Integer.valueOf(1).equals(actual.get("sceneCount")), scenario + " did not return the synthetic bank state");
        Map<?, ?> guardEvidence = (Map<?, ?>) result.get("guardCallEvidence");
        check(guardEvidence != null && guardEvidence.get("entered") instanceof Number entered && entered.intValue() > 0
                && Objects.equals(guardEvidence.get("entered"), guardEvidence.get("returned")), scenario + " public getter receipt was incomplete");
        check(fixture.itemGetterCalls[0] > 0 && fixture.dimensionGetterCalls[0] > 0, scenario + " skipped the public bank item/dimension getters");
        fixture.requireNoMutation(scenario);
    }

    private static void stableCallbacksAndTwoLaterBankFrames() {
        Fixture fixture = new Fixture();
        int itemReadsBefore = fixture.itemGetterCalls[0];
        int dimensionReadsBefore = fixture.dimensionGetterCalls[0];
        LauncherActivity.Operation operation = new LauncherActivity.Operation(fixture.graph, fixture.request("callbacks"), 100);
        assertLaterTickSuccess(fixture, operation, "callback-mode");
        check(fixture.itemGetterCalls[0] > itemReadsBefore && fixture.dimensionGetterCalls[0] > dimensionReadsBefore,
            "Operation did not independently read the public track/scene/slot bank window");
    }

    private static void callbackFenceFailsClosedUntilFreshCallbacksArrive() {
        Fixture fixture = new Fixture();
        String rootId = ProjectIdentity.ROOT + ".channelId";
        fixture.values.get(rootId).change("synthetic-root-2");
        LauncherActivity.Bindings bindings = fixture.graph.launcherActivity;
        boolean staleObservationExists = bindings.observations.entrySet().stream()
            .anyMatch(entry -> entry.getValue().epoch <= bindings.minimumEpochs.getOrDefault(entry.getKey(), 0L));
        check(staleObservationExists, "Root change did not fence the prior launcher callback observations");

        LauncherActivity.Operation blocked = new LauncherActivity.Operation(fixture.graph, fixture.request("callbacks"), 200);
        Map<String, Object> rejected = fixture.operationResult(blocked);
        check(Boolean.FALSE.equals(rejected.get("verified")) && rejected.get("actual") == null,
            "Stale callback frame published unconfirmed launcher state");
        check("LAUNCHER_CALLBACK_NOT_FRESH".equals(((Map<?, ?>) rejected.get("error")).get("code")),
            "Stale callback fence returned the wrong failure");
        check(rejected.get("freshnessFailure") instanceof Map<?, ?> evidence
                && Boolean.FALSE.equals(evidence.get("callbackAfterFence")),
            "Failure did not preserve the actual pre-fence callback evidence");
        fixture.requireNoMutation("stale-callback-rejection");

        for (var entry : bindings.observations.entrySet()) {
            if (entry.getValue().epoch <= bindings.minimumEpochs.getOrDefault(entry.getKey(), 0L)) {
                ValueCell cell = fixture.values.get(entry.getKey());
                check(cell != null, "No synthetic public Value receiver for fenced path " + entry.getKey());
                cell.publishCurrent();
            }
        }
        LauncherActivity.Operation refreshed = new LauncherActivity.Operation(fixture.graph, fixture.request("callbacks"), 300);
        assertLaterTickSuccess(fixture, refreshed, "post-fence-callback-mode");
    }

    private static void revisionFenceRejectsCallbackDuringGetterFrame() {
        Fixture fixture = new Fixture();
        String path = "tracks.0.clips.0.name";
        ValueCell cell = fixture.values.get(path);
        LauncherActivity.Operation operation = new LauncherActivity.Operation(fixture.graph, fixture.request("callbacks"), 400);
        long oldRevision = fixture.graph.revisions.get(path);
        long oldEpoch = fixture.graph.launcherActivity.observations.get(path).epoch;
        cell.emitSameOnGetterCall = cell.getterCalls + 2;

        check(!operation.advance(401), "Revision-fence fixture completed before its second later frame");
        check(operation.advance(402), "Callback/revision change inside the getter frame did not terminate the operation");
        Map<String, Object> rejected = fixture.operationResult(operation);
        check(Boolean.FALSE.equals(rejected.get("verified")) && rejected.get("actual") == null,
            "Revision-fenced frame published unconfirmed launcher state");
        check("STALE_TARGET".equals(((Map<?, ?>) rejected.get("error")).get("code")),
            "Callback during a getter frame was not rejected as stale");
        check(fixture.graph.revisions.get(path) > oldRevision
                && fixture.graph.launcherActivity.observations.get(path).epoch > oldEpoch,
            "Synthetic callback did not advance the actual Graph revision and launcher observer epoch");
        fixture.requireNoMutation("revision-fence-rejection");
    }

    private static void bankItemReceiverFenceRejectsReboundTrack() {
        Fixture fixture = new Fixture();
        LauncherActivity.Operation operation = new LauncherActivity.Operation(fixture.graph, fixture.request("callbacks"), 500);
        check(!operation.advance(501), "Receiver-fence fixture completed before its second later frame");
        Track original = fixture.trackItems[0];
        fixture.trackItems[0] = fixture.track("tracks.0");
        check(fixture.trackItems[0] != original, "Fixture failed to replace the public Bank.getItemAt receiver");

        check(operation.advance(502), "Rebound Bank.getItemAt receiver did not terminate the operation");
        Map<String, Object> rejected = fixture.operationResult(operation);
        check(Boolean.FALSE.equals(rejected.get("verified")) && rejected.get("actual") == null,
            "Receiver-fenced frame published unconfirmed launcher state");
        check("STALE_TARGET".equals(((Map<?, ?>) rejected.get("error")).get("code")),
            "Rebound public bank item was not rejected as stale");
        check(fixture.itemGetterCalls[0] > 0, "Receiver-fence fixture skipped public Bank.getItemAt");
        fixture.requireNoMutation("bank-receiver-fence-rejection");
    }

    public static void main(String[] args) {
        stableCallbacksAndTwoLaterBankFrames();
        callbackFenceFailsClosedUntilFreshCallbacksArrive();
        revisionFenceRejectsCallbackDuringGetterFrame();
        bankItemReceiverFenceRejectsReboundTrack();
        System.out.println("LauncherActivityApi25ProxyTest PASS checks=" + checks
            + " mode=synthetic-callbacks laterGetterFrames=2 callbackRevisionReceiverFences=true mutations=0 nativeAcceptance=false");
    }
}
