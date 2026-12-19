package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Synthetic API-25 proxy coverage for scene creation through Extension.execute. */
public final class CreateSceneApi25ProxyTest {
    private static final String PROJECT = "Offline Create Scene Proxy Project";
    private static final String ROOT_ID = "offline-create-scene-root";
    private static final String COUNT_PATH = "scenes.itemCount";
    private static final int INITIAL_COUNT = 2;
    private static int checks;

    private static void check(boolean condition, String message) {
        checks++;
        if (!condition) throw new AssertionError(message);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(CreateSceneApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static Object objectMethod(Object target, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(target);
            case "equals" -> target == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected Object method: " + method.getName());
        };
    }

    private static final class ValueCell implements InvocationHandler {
        final Class<?> api;
        final String path;
        final List<Object> observers = new ArrayList<>();
        final Object valueProxy;
        Object current;
        int getterCalls;
        int changeCallbackDispatches;

        ValueCell(Class<?> api, String path, Object initialValue) {
            this.api = api;
            this.path = path;
            this.current = initialValue;
            this.valueProxy = Proxy.newProxyInstance(CreateSceneApi25ProxyTest.class.getClassLoader(),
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
                    yield current;
                }
                default -> throw new AssertionError("Unexpected " + api.getSimpleName()
                    + " call at " + path + ": " + method.getName());
            };
        }

        void change(Object value) {
            current = value;
            changeCallbackDispatches++;
            for (Object observer : observers) publishOne(observer, value);
        }

        private static void publishOne(Object observer, Object value) {
            if (observer instanceof BooleanValueChangedCallback callback)
                callback.valueChanged((Boolean) value);
            else if (observer instanceof IntegerValueChangedCallback callback)
                callback.valueChanged((Integer) value);
            else if (observer instanceof StringValueChangedCallback callback)
                callback.valueChanged((String) value);
            else throw new AssertionError("Unexpected synthetic observer type: "
                + observer.getClass().getName());
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final ValueCell projectName;
        final ValueCell rootId;
        final ValueCell rootExists;
        final ValueCell applicationExists;
        final ValueCell projectExists;
        final ValueCell sceneCount;
        final List<Method> createSceneCalls = new ArrayList<>();
        boolean throwFromCreateScene;

        Fixture() throws Exception {
            ControllerHost host = proxy(ControllerHost.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class)
                    return objectMethod(p, m, a, "synthetic ControllerHost");
                throw new AssertionError("Unexpected offline ControllerHost call: " + m.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            projectName = addValue("application.projectName", StringValue.class, PROJECT);
            rootId = addValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            rootExists = addValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            applicationExists = addValue("application.exists", BooleanValue.class, true);
            projectExists = addValue("project.exists", BooleanValue.class, true);
            sceneCount = addValue(COUNT_PATH, IntegerValue.class, INITIAL_COUNT);

            Application application = proxy(Application.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class)
                    return objectMethod(p, m, a, "synthetic Application");
                if (m.getName().equals("projectName")) return projectName.valueProxy;
                if (m.getName().equals("exists")) return applicationExists.valueProxy;
                throw new AssertionError("Unexpected offline Application call: " + m.getName());
            });
            extension.application = application;
            graph.nodes.put("application", application);

            Project project = proxy(Project.class, (p, m, a) -> {
                if (m.getDeclaringClass() == Object.class)
                    return objectMethod(p, m, a, "synthetic Project");
                if (m.getName().equals("exists")) return projectExists.valueProxy;
                if (m.getName().equals("createScene")) {
                    Method publicMethod = Project.class.getMethod("createScene");
                    check(m.equals(publicMethod), "Receiver must be the exact public Project.createScene() method");
                    check(m.getParameterCount() == 0 && m.getReturnType() == void.class,
                        "Project.createScene must remain a public no-argument void API call");
                    createSceneCalls.add(m);
                    if (throwFromCreateScene) throw new IllegalStateException("synthetic proxy failure");
                    sceneCount.change(INITIAL_COUNT + 1);
                    return null;
                }
                throw new AssertionError("Unexpected offline Project call: " + m.getName());
            });
            graph.nodes.put("project", project);

            extension.network.client = new Socket();
        }

        private ValueCell addValue(String path, Class<?> api, Object value) {
            ValueCell cell = new ValueCell(api, path, value);
            graph.register(path, cell.valueProxy, 0);
            return cell;
        }

        JsonObject mutationRequest(String id, boolean includeConfirm, int expectedCount,
                boolean dryRun) {
            JsonObject request = baseRequest(id, "sceneMutation");
            request.addProperty("action", "create");
            request.addProperty("project", PROJECT);
            request.addProperty("projectRootId", ROOT_ID);
            request.addProperty("expectedCount", expectedCount);
            if (includeConfirm) request.addProperty("confirm", true);
            request.addProperty("dryRun", dryRun);
            JsonArray guards = new JsonArray();
            guards.add(condition("application.projectName", PROJECT));
            guards.add(condition(ProjectIdentity.ROOT + ".channelId", ROOT_ID));
            guards.add(condition(ProjectIdentity.ROOT + ".exists", true));
            guards.add(condition(COUNT_PATH, INITIAL_COUNT));
            request.add("preconditions", guards);
            return request;
        }

        JsonObject readCountRequest(String id) {
            JsonObject request = baseRequest(id, "read");
            request.addProperty("path", COUNT_PATH);
            request.addProperty("mode", "normalized");
            return request;
        }

        private JsonObject baseRequest(String id, String op) {
            JsonObject request = new JsonObject();
            request.addProperty("id", id);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", op);
            return request;
        }

        private JsonObject condition(String path, Object value) {
            JsonObject condition = new JsonObject();
            condition.addProperty("path", path);
            condition.add("value", new Gson().toJsonTree(value));
            return condition;
        }

        JsonObject execute(JsonObject request) {
            extension.execute(request);
            String serialized = extension.network.output.poll();
            check(serialized != null, "Extension.execute did not enqueue a response for "
                + request.get("id").getAsString());
            check(extension.network.output.isEmpty(), "Expected one response per Extension.execute call");
            JsonObject envelope = JsonParser.parseString(serialized).getAsJsonObject();
            check(envelope.get("id").getAsString().equals(request.get("id").getAsString()),
                "Serialized response ID changed");
            check(envelope.has("result") && envelope.get("result").isJsonObject(),
                "Extension response is missing its result object");
            return envelope.getAsJsonObject("result");
        }

        @Override public void close() throws Exception {
            extension.network.client.close();
            extension.network.client = null;
        }
    }

    private static void assertRejected(Fixture fixture, JsonObject request, String code, String label) {
        JsonObject receipt = fixture.execute(request);
        check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()), label + " must fail closed");
        check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()), label + " must not claim verification");
        check("FAILED".equals(receipt.get("state").getAsString()), label + " must be a rejected command");
        check(code.equals(receipt.getAsJsonObject("error").get("code").getAsString()),
            label + " returned an unexpected guard code: " + receipt);
        check(fixture.createSceneCalls.isEmpty(), label + " must not call Project.createScene");
        check(((Number) fixture.sceneCount.current).intValue() == INITIAL_COUNT,
            label + " must leave the synthetic count unchanged");
    }

    private static void assertGetterFrame(JsonObject receipt, String label) {
        check(Boolean.TRUE.equals(receipt.get("success").getAsBoolean()), label + " getter must succeed");
        check(Boolean.TRUE.equals(receipt.get("verified").getAsBoolean()),
            label + " may verify only its requested synthetic getter");
        check(receipt.get("value").getAsInt() == INITIAL_COUNT + 1,
            label + " must observe the callback-updated synthetic itemCount");
        check("requested_public_getter_only".equals(receipt.get("executionScope").getAsString()),
            label + " must retain getter-only scope");
        JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
        check(evidence != null && evidence.get("available").getAsBoolean(),
            label + " should report scoped public getter evidence");
        check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
            label + " should contain one returned count getter");
        JsonArray effects = evidence.getAsJsonArray("effects");
        check(effects.size() == 1, label + " should contain one getter effect");
        JsonObject effect = effects.get(0).getAsJsonObject();
        check(COUNT_PATH.equals(effect.get("target").getAsString())
                && "IntegerValue.get".equals(effect.get("apiCall").getAsString())
                && effect.get("returned").getAsBoolean(),
            label + " getter effect must identify scenes.itemCount");
    }

    public static void main(String[] args) throws Exception {
        long positiveRevisionBefore;
        try (Fixture fixture = new Fixture()) {
            positiveRevisionBefore = fixture.graph.revisions.get(COUNT_PATH);
            int initialGetterCalls = fixture.sceneCount.getterCalls;
            JsonObject receipt = fixture.execute(fixture.mutationRequest("create-scene", true,
                INITIAL_COUNT, false));

            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean()),
                "Project.createScene return must not claim a newly created scene");
            check(Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()),
                "Project.createScene return must not claim scene-state verification");
            check(Boolean.TRUE.equals(receipt.get("executed").getAsBoolean()),
                "Returned Project.createScene call must be reported as executed");
            check("COMMAND_EXECUTED".equals(receipt.get("state").getAsString()),
                "Scene creation must retain the limited command-only receipt state");
            check("Project.createScene".equals(receipt.get("apiCall").getAsString()),
                "Mutation receipt must name the public API route");
            check(!receipt.has("scene") && !receipt.has("sceneIndex") && !receipt.has("createdScene"),
                "Mutation receipt must not invent a created Scene identity");
            JsonObject mutationEvidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(mutationEvidence != null && Boolean.FALSE.equals(mutationEvidence.get("available").getAsBoolean()),
                "sceneMutation is outside CommandEvidence's instrumented native-call set");
            check(fixture.createSceneCalls.size() == 1,
                "Extension.execute must enter Project.createScene exactly once");
            Method createMethod = fixture.createSceneCalls.get(0);
            check(createMethod.equals(Project.class.getMethod("createScene")),
                "Proxy entry must match the public API-25 Project.createScene receiver");
            check(fixture.sceneCount.getterCalls == initialGetterCalls + 2,
                "The scene count must be read only by the two production preflight checks before readback");
            check(((Number) fixture.sceneCount.current).intValue() == INITIAL_COUNT + 1,
                "The proxy fixture should publish only a synthetic itemCount increase");
            check(fixture.sceneCount.changeCallbackDispatches == 1,
                "One synthetic itemCount callback should follow the one API proxy call");
            check(fixture.graph.revisions.get(COUNT_PATH) == positiveRevisionBefore + 1,
                "The registered callback should advance exactly one Graph revision");

            int beforeFirstGetter = fixture.sceneCount.getterCalls;
            JsonObject firstRead = fixture.execute(fixture.readCountRequest("scene-count-read-1"));
            assertGetterFrame(firstRead, "First later getter frame");
            check(fixture.sceneCount.getterCalls == beforeFirstGetter + 1,
                "First later frame must issue one new IntegerValue.get call");

            int beforeSecondGetter = fixture.sceneCount.getterCalls;
            JsonObject secondRead = fixture.execute(fixture.readCountRequest("scene-count-read-2"));
            assertGetterFrame(secondRead, "Second later getter frame");
            check(fixture.sceneCount.getterCalls == beforeSecondGetter + 1,
                "Second later frame must issue a separate new IntegerValue.get call");
            check(fixture.createSceneCalls.size() == 1,
                "Getter frames must not call Project.createScene again");
        }

        try (Fixture fixture = new Fixture()) {
            assertRejected(fixture, fixture.mutationRequest("missing-confirm", false,
                INITIAL_COUNT, false), "CONFIRM_REQUIRED", "Missing confirm");
        }
        try (Fixture fixture = new Fixture()) {
            fixture.projectName.change("Different synthetic project");
            assertRejected(fixture, fixture.mutationRequest("stale-project", true,
                INITIAL_COUNT, false), "STALE_TARGET", "Stale project identity");
        }
        try (Fixture fixture = new Fixture()) {
            fixture.rootId.change("different-synthetic-root");
            assertRejected(fixture, fixture.mutationRequest("stale-root", true,
                INITIAL_COUNT, false), "STALE_TARGET", "Stale project root identity");
        }
        try (Fixture fixture = new Fixture()) {
            JsonObject staleExpectedCount = fixture.mutationRequest("stale-count", true,
                INITIAL_COUNT + 1, false);
            assertRejected(fixture, staleExpectedCount, "STALE_TARGET", "Stale expected scene count");
        }
        try (Fixture fixture = new Fixture()) {
            JsonObject receipt = fixture.execute(fixture.mutationRequest("dry-run", true,
                INITIAL_COUNT, true));
            check(Boolean.TRUE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("executed").getAsBoolean())
                    && "DRY_RUN".equals(receipt.get("state").getAsString()),
                "Dry run must return a nonexecuting DRY_RUN receipt");
            check(fixture.createSceneCalls.isEmpty(), "Dry run must not call Project.createScene");
            check(((Number) fixture.sceneCount.current).intValue() == INITIAL_COUNT,
                "Dry run must not change the synthetic itemCount");
        }
        try (Fixture fixture = new Fixture()) {
            fixture.throwFromCreateScene = true;
            JsonObject receipt = fixture.execute(fixture.mutationRequest("create-scene-unknown", true,
                INITIAL_COUNT, false));
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()),
                "A throwing API proxy must not claim success or verification");
            check(receipt.has("executed") && receipt.get("executed").isJsonNull()
                    && Boolean.TRUE.equals(receipt.get("executionUnknown").getAsBoolean())
                    && "EXECUTION_UNKNOWN".equals(receipt.get("state").getAsString()),
                "A throwing Project.createScene proxy must report execution as unknown");
            check("EXECUTION_UNKNOWN".equals(receipt.getAsJsonObject("error").get("code").getAsString()),
                "Unknown mutation receipt must expose the bounded EXECUTION_UNKNOWN code");
            check(fixture.createSceneCalls.size() == 1,
                "The exception case must enter the public Project.createScene proxy exactly once");
            check(((Number) fixture.sceneCount.current).intValue() == INITIAL_COUNT,
                "The throwing synthetic fixture did not publish an itemCount callback");
            check(Boolean.FALSE.equals(receipt.getAsJsonObject("nativeCallEvidence")
                    .get("available").getAsBoolean()),
                "The scene mutation route must not claim unavailable CommandEvidence coverage");
        }

        System.out.println("CreateSceneApi25ProxyTest PASS checks=" + checks
            + "; Extension.execute sceneMutation; one public Project.createScene proxy entry;"
            + " callback/revision and two separate synthetic getter frames; command-only receipt;"
            + " fail-closed guards, dry run, and execution-unknown exception; no native Bitwig claim");
    }
}
