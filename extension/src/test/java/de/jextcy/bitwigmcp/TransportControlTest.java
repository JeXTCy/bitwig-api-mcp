package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline state-machine checks for typed continue/restart; all API objects are local proxies. */
public final class TransportControlTest {
    private static final String PROJECT = "Offline Transport Test";
    private static final String ROOT_ID = "offline-root-track";
    private static final String BUILD = "b".repeat(64);
    private static final String INSTANCE = "00000000-0000-4000-8000-000000000021";

    private static final Map<String,String> TRANSPORT_EDGES = Map.ofEntries(
        Map.entry("exists", "transport.exists"),
        Map.entry("isPlaying", "transport.isPlaying"),
        Map.entry("isArrangerRecordEnabled", "transport.isArrangerRecordEnabled"),
        Map.entry("isArrangerAutomationWriteEnabled", "transport.isArrangerAutomationWriteEnabled"),
        Map.entry("isClipLauncherAutomationWriteEnabled", "transport.isClipLauncherAutomationWriteEnabled"),
        Map.entry("getPosition", "transport.getPosition"),
        Map.entry("playPosition", "transport.playPosition"),
        Map.entry("tempo", "transport.tempo"),
        Map.entry("playStartPosition", "transport.playStartPosition"),
        Map.entry("isArrangerLoopEnabled", "transport.isArrangerLoopEnabled"),
        Map.entry("isArrangerOverdubEnabled", "transport.isArrangerOverdubEnabled"),
        Map.entry("isClipLauncherOverdubEnabled", "transport.isClipLauncherOverdubEnabled")
    );

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual)) throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
    }

    @SuppressWarnings("unchecked")
    private static <T> T apiProxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(TransportControlTest.class.getClassLoader(), new Class<?>[]{api}, handler);
    }

    private static Object objectMethod(Object proxy, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(proxy);
            case "equals" -> proxy == (args == null ? null : args[0]);
            default -> null;
        };
    }

    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final SettableRangedValue tempoValue;
        int continueInvokes;
        int restartInvokes;
        boolean throwOnContinue;

        Fixture(boolean playing, double position, double playStart) {
            value("application.projectName", StringValue.class, PROJECT);
            value(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            value(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            value(ProjectIdentity.ROOT + ".name", StringValue.class, "Root Track");
            tempoValue = value("transport.tempo.value", SettableRangedValue.class, 120.0);
            handles.put("transport.tempo", apiProxy(Parameter.class, (proxy, method, args) -> switch (method.getName()) {
                case "value" -> tempoValue;
                default -> objectMethod(proxy, method, args, "offline tempo Parameter proxy");
            }));

            LinkedHashSet<String> paths = new LinkedHashSet<>();
            paths.addAll(TransportContinue.PATHS);
            paths.addAll(TransportRestart.PATHS);
            for (String path : paths) {
                if (handles.containsKey(path)) continue;
                if (path.equals("transport.getPosition")) {
                    value(path, SettableBeatTimeValue.class, position);
                } else if (path.equals("transport.playPosition")) {
                    value(path, BeatTimeValue.class, position);
                } else if (path.equals("transport.playStartPosition")) {
                    value(path, SettableBeatTimeValue.class, playStart);
                } else if (path.equals("transport.isPlaying")) {
                    value(path, SettableBooleanValue.class, playing);
                } else if (path.equals("transport.exists")) {
                    value(path, SettableBooleanValue.class, true);
                } else if (path.equals("application.projectName") || path.equals(ProjectIdentity.ROOT + ".channelId")) {
                    continue;
                } else {
                    value(path, SettableBooleanValue.class, false);
                }
            }

            StringValue projectName = (StringValue)handles.get("application.projectName");
            Application application = apiProxy(Application.class, (proxy, method, args) -> switch (method.getName()) {
                case "projectName" -> projectName;
                default -> objectMethod(proxy, method, args, "offline Application proxy");
            });
            StringValue rootId = (StringValue)handles.get(ProjectIdentity.ROOT + ".channelId");
            BooleanValue rootExists = (BooleanValue)handles.get(ProjectIdentity.ROOT + ".exists");
            StringValue rootName = (StringValue)handles.get(ProjectIdentity.ROOT + ".name");
            Channel root = apiProxy(Channel.class, (proxy, method, args) -> switch (method.getName()) {
                case "channelId" -> rootId;
                case "exists" -> rootExists;
                case "name" -> rootName;
                default -> objectMethod(proxy, method, args, "offline root Channel proxy");
            });
            Transport transport = apiProxy(Transport.class, this::transportCall);

            graph.nodes.put("application", application);
            graph.nodes.put(ProjectIdentity.ROOT, root);
            graph.nodes.put("transport", transport);
            graph.nodes.putAll(handles);
            graph.interestedValues.add(tempoValue);
            for (String path : handles.keySet()) graph.revisions.put(path, 1L);

            TransportContinue.install(graph);
            TransportRestart.install(graph);
            check(graph.transportContinueBinding != null, "continue binding fixture failed");
            check(graph.transportRestartBinding != null, "restart binding fixture failed");
        }

        private Object transportCall(Object proxy, Method method, Object[] args) {
            String path = TRANSPORT_EDGES.get(method.getName());
            if (path != null) return handles.get(path);
            return switch (method.getName()) {
                case "continuePlayback" -> {
                    continueInvokes++;
                    if (throwOnContinue) throw new IllegalStateException("synthetic timeout after entry");
                    yield null;
                }
                case "restart" -> {
                    restartInvokes++;
                    yield null;
                }
                default -> objectMethod(proxy, method, args, "offline Transport proxy");
            };
        }

        private <T> T value(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            final StringValue[] display = new StringValue[1];
            if (api == RangedValue.class || api == SettableRangedValue.class) {
                String displayPath = path + ".displayedValue";
                values.put(displayPath, Double.toString(((Number)initial).doubleValue()));
                display[0] = apiProxy(StringValue.class, (proxy, method, args) -> switch (method.getName()) {
                    case "get" -> values.get(displayPath);
                    default -> objectMethod(proxy, method, args, "offline display proxy " + displayPath);
                });
                handles.put(displayPath, display[0]);
            }
            T handle = apiProxy(api, (proxy, method, args) -> switch (method.getName()) {
                case "get", "getRaw" -> values.get(path);
                case "displayedValue" -> display[0];
                case "isSubscribed" -> true;
                default -> objectMethod(proxy, method, args, "offline value proxy " + path);
            });
            handles.put(path, handle);
            return handle;
        }

        void observe(String path, Object value) {
            check(handles.containsKey(path), "no synthetic handle for " + path);
            values.put(path, value);
            // Synthetic observer delivery: no Bitwig runtime or callback source is contacted.
            graph.revisions.compute(path, (key, revision) -> revision == null ? 1L : revision + 1L);
        }

        JsonObject scope() {
            JsonObject scope = new JsonObject();
            scope.addProperty("project", PROJECT);
            scope.addProperty("projectRootId", ROOT_ID);
            scope.addProperty("buildId", BUILD);
            scope.addProperty("extensionInstanceId", INSTANCE);
            return scope;
        }
    }

    private static JsonObject stateRequest() {
        JsonObject request = new JsonObject();
        request.addProperty("action", "state");
        return request;
    }

    private static String continueContext(Fixture fixture, long tick) {
        fixture.graph.evidence = null;
        TransportContinue.Operation state = new TransportContinue.Operation(fixture.graph, stateRequest(), tick, BUILD, INSTANCE);
        Map<String,Object> result = state.result();
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")), "continue state read failed: " + result);
        return (String)result.get("context");
    }

    private static String restartContext(Fixture fixture, long tick) {
        fixture.graph.evidence = null;
        TransportRestart.Operation state = new TransportRestart.Operation(fixture.graph, stateRequest(), tick, BUILD, INSTANCE);
        Map<String,Object> result = state.result();
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")), "restart state read failed: " + result);
        return (String)result.get("context");
    }

    private static JsonObject continueRequest(Fixture fixture, String context, double pausedBeats) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "transportContinue");
        request.addProperty("action", "continue");
        request.add("expectedScope", fixture.scope());
        request.addProperty("context", context);
        request.addProperty("expectedPausedBeats", pausedBeats);
        request.addProperty("targetWindowBeats", 1.0);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgePlaybackStart", true);
        request.addProperty("acknowledgeObservedTargetOnly", true);
        request.addProperty("acknowledgeNoAutomaticRollback", true);
        return request;
    }

    private static JsonObject restartRequest(Fixture fixture, String context, double playStartBeats) {
        JsonObject request = new JsonObject();
        request.addProperty("op", "transportRestart");
        request.addProperty("action", "restart");
        request.add("expectedScope", fixture.scope());
        request.addProperty("context", context);
        request.addProperty("expectedPlaying", false);
        request.addProperty("expectedPlayStartBeats", playStartBeats);
        request.addProperty("targetWindowBeats", 1.0);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgePlaybackStartOrInterruption", true);
        request.addProperty("acknowledgeObservedTargetOnly", true);
        request.addProperty("acknowledgeNoAutomaticRollback", true);
        return request;
    }

    private static void continuePositivePath() {
        Fixture fixture = new Fixture(false, 12.0, 12.0);
        String context = continueContext(fixture, 10);
        JsonObject request = continueRequest(fixture, context, 12.0);
        fixture.graph.evidence = new CommandEvidence.Frame(request);
        TransportContinue.Operation operation = new TransportContinue.Operation(fixture.graph, request, 20, BUILD, INSTANCE);
        checkEquals(1, fixture.continueInvokes, "continuePlayback must be invoked once");
        check(!operation.advance(20), "dispatch tick must not count as a later readback");

        fixture.observe("transport.isPlaying", true);
        fixture.observe("transport.getPosition", 12.1);
        fixture.observe("transport.playPosition", 12.1);
        check(!operation.advance(21), "one later tick must not complete continuation verification");
        fixture.observe("transport.getPosition", 12.2);
        fixture.observe("transport.playPosition", 12.2);
        check(operation.advance(22), "second distinct later tick must complete continuation verification");

        Map<String,Object> result = operation.result();
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")), "continue positive result missing: " + result);
        checkEquals(Boolean.TRUE, result.get("executed"), "continue command return must be recorded");
        checkEquals(2, result.get("getterPasses"), "continue must require two later passes");
        checkEquals(Boolean.TRUE, result.get("noAutomaticRetry"), "continue retry policy must be explicit");
    }

    private static void restartPositivePath() {
        Fixture fixture = new Fixture(false, 0.25, 5.0);
        String context = restartContext(fixture, 30);
        JsonObject request = restartRequest(fixture, context, 5.0);
        fixture.graph.evidence = new CommandEvidence.Frame(request);
        TransportRestart.Operation operation = new TransportRestart.Operation(fixture.graph, request, 40, BUILD, INSTANCE);
        checkEquals(1, fixture.restartInvokes, "restart must be invoked once");
        check(!operation.advance(40), "dispatch tick must not count as a later readback");

        fixture.observe("transport.isPlaying", true);
        fixture.observe("transport.getPosition", 5.1);
        fixture.observe("transport.playPosition", 5.1);
        check(!operation.advance(41), "one later tick must not complete restart verification");
        fixture.observe("transport.getPosition", 5.2);
        fixture.observe("transport.playPosition", 5.2);
        check(operation.advance(42), "second distinct later tick must complete restart verification");

        Map<String,Object> result = operation.result();
        check(Boolean.TRUE.equals(result.get("success")) && Boolean.TRUE.equals(result.get("verified")), "restart positive result missing: " + result);
        checkEquals(Boolean.TRUE, result.get("executed"), "restart command return must be recorded");
        checkEquals(2, result.get("getterPasses"), "restart must require two later passes");
        checkEquals(Boolean.TRUE, result.get("noAutomaticRetry"), "restart retry policy must be explicit");
    }

    private static void restartClipLauncherOverdubFailsClosed() {
        Fixture fixture = new Fixture(false, 7.0, 7.0);
        fixture.observe("transport.isClipLauncherOverdubEnabled", true);
        String context = restartContext(fixture, 50);
        JsonObject request = restartRequest(fixture, context, 7.0);
        fixture.graph.evidence = new CommandEvidence.Frame(request);

        TransportRestart.Operation operation = new TransportRestart.Operation(fixture.graph, request, 60, BUILD, INSTANCE);
        Map<String,Object> result = operation.result();
        Map<?,?> error = (Map<?,?>)result.get("error");
        checkEquals("TRANSPORT_WRITE_ACTIVE", error.get("code"), "active launcher overdub must block restart before dispatch");
        checkEquals(Boolean.FALSE, result.get("executed"), "active launcher overdub must report no restart API entry");
        checkEquals(0, fixture.restartInvokes, "active launcher overdub must not invoke restart");
    }

    private static void continueWriteFlagFailsClosed() {
        Fixture fixture = new Fixture(false, 7.0, 7.0);
        fixture.observe("transport.isArrangerRecordEnabled", true);
        String context = continueContext(fixture, 50);
        JsonObject request = continueRequest(fixture, context, 7.0);
        fixture.graph.evidence = new CommandEvidence.Frame(request);
        TransportContinue.Operation operation = new TransportContinue.Operation(fixture.graph, request, 60, BUILD, INSTANCE);
        Map<String,Object> result = operation.result();
        Map<?,?> error = (Map<?,?>)result.get("error");
        checkEquals("TRANSPORT_WRITE_ACTIVE", error.get("code"), "active recording must fail before continue dispatch");
        checkEquals(Boolean.FALSE, result.get("executed"), "failed preflight must report no command entry");
        checkEquals(0, fixture.continueInvokes, "active recording must not invoke continuePlayback");
        checkEquals(Boolean.TRUE, result.get("noAutomaticRetry"), "preflight failure must retain no-retry policy");
    }

    private static void continueUnknownExecutionIsNeverRetried() {
        Fixture fixture = new Fixture(false, 9.0, 9.0);
        String context = continueContext(fixture, 70);
        JsonObject firstRequest = continueRequest(fixture, context, 9.0);
        fixture.throwOnContinue = true;
        fixture.graph.evidence = new CommandEvidence.Frame(firstRequest);
        TransportContinue.Operation first = new TransportContinue.Operation(fixture.graph, firstRequest, 80, BUILD, INSTANCE);
        Map<String,Object> unknown = first.result();
        Map<?,?> unknownError = (Map<?,?>)unknown.get("error");
        checkEquals("EXECUTION_UNKNOWN", unknownError.get("code"), "throw after API entry must remain unknown");
        checkEquals(null, unknown.get("executed"), "unknown API return must not be converted to false");
        checkEquals(Boolean.TRUE, unknown.get("executionUnknown"), "unknown execution flag must be preserved");
        checkEquals(Boolean.TRUE, unknown.get("writesUncertainUntilReload"), "unknown continue must retain write uncertainty");
        checkEquals(1, fixture.continueInvokes, "first uncertain continue must have one API entry");

        JsonObject followUpRequest = continueRequest(fixture, context, 9.0);
        fixture.graph.evidence = new CommandEvidence.Frame(followUpRequest);
        TransportContinue.Operation followUp = new TransportContinue.Operation(fixture.graph, followUpRequest, 81, BUILD, INSTANCE);
        Map<String,Object> blocked = followUp.result();
        Map<?,?> blockedError = (Map<?,?>)blocked.get("error");
        checkEquals("TRANSPORT_CONTINUE_WRITES_UNCERTAIN", blockedError.get("code"), "follow-up must stop at the uncertainty barrier");
        checkEquals(1, fixture.continueInvokes, "uncertain continue must never be retried");
    }

    public static void main(String[] args) {
        continuePositivePath();
        restartPositivePath();
        restartClipLauncherOverdubFailsClosed();
        continueWriteFlagFailsClosed();
        continueUnknownExecutionIsNeverRetried();
        System.out.println("TransportControlTest PASS: continue/restart one-dispatch, two-later-tick verification; active-write fail-closed; unknown continue never retried");
    }
}
