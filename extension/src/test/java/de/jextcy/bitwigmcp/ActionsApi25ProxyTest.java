package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.io.IOException;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy regression for Extension.execute -> actions metadata. */
public final class ActionsApi25ProxyTest {
    private static final String PROJECT = "Offline actions proxy project";
    private static final String REQUEST_ID = "offline-actions-api25";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual))
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
    }

    private static boolean isObjectMethod(String name) {
        return Set.of("toString", "hashCode", "equals").contains(name);
    }

    private static Object objectMethod(Object receiver, Method method, Object[] args, String label) {
        return switch (method.getName()) {
            case "toString" -> label;
            case "hashCode" -> System.identityHashCode(receiver);
            case "equals" -> receiver == (args == null ? null : args[0]);
            default -> throw new AssertionError("Unexpected object method: " + method.getName());
        };
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T)Proxy.newProxyInstance(ActionsApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static final class ActionSpec {
        final String id;
        final String name;
        final String menu;
        final Action api;
        int idCalls;
        int nameCalls;
        int menuCalls;
        int invokeCalls;

        ActionSpec(String id, String name, String menu) {
            this.id = id;
            this.name = name;
            this.menu = menu;
            api = proxy(Action.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Action " + id);
                return switch (method.getName()) {
                    case "getId" -> { idCalls++; yield id; }
                    case "getName" -> { nameCalls++; yield name; }
                    case "getMenuItemText" -> { menuCalls++; yield menu; }
                    case "invoke" -> { invokeCalls++; yield null; }
                    default -> throw new AssertionError("Unexpected Action API call: " + method.getName());
                };
            });
        }
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final List<ActionSpec> actions = List.of(
            new ActionSpec("synthetic.play", "Synthetic Play", "Transport/Play"),
            new ActionSpec("synthetic.stop", "Synthetic Stop", "Transport/Stop"),
            new ActionSpec("synthetic.record", "Synthetic Record", "Transport/Record"));
        final StringValue projectName;
        final Application application;
        final Socket responseQueueMarker = new Socket();
        int projectNameReads;
        int getActionsCalls;

        Fixture() {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            projectName = proxy(StringValue.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application.projectName");
                return switch (method.getName()) {
                    case "get" -> { projectNameReads++; yield PROJECT; }
                    default -> throw new AssertionError("Unexpected StringValue call: " + method.getName());
                };
            });
            application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                return switch (method.getName()) {
                    case "projectName" -> projectName;
                    case "getActions" -> {
                        getActionsCalls++;
                        yield actions.stream().map(action -> action.api).toArray(Action[]::new);
                    }
                    default -> throw new AssertionError("Unexpected Application API call: " + method.getName());
                };
            });
            extension.application = application;
            // Network.emitResponse needs a non-null marker; no network connection is opened.
            extension.network.client = responseQueueMarker;
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "actions");
            return request;
        }

        @Override public void close() throws IOException {
            responseQueueMarker.close();
        }
    }

    private static JsonObject takeResponse(Extension extension) {
        String line = extension.network.output.poll();
        check(line != null, "Extension.execute should enqueue the actions metadata response");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        checkEquals(REQUEST_ID, envelope.get("id").getAsString(), "Response ID must match the request");
        return envelope.getAsJsonObject("result");
    }

    public static void main(String[] args) throws Exception {
        try (Fixture fixture = new Fixture()) {
            fixture.extension.execute(fixture.request());
            JsonObject result = takeResponse(fixture.extension);

            check(result.get("success").getAsBoolean(), "Synthetic public action metadata should be returned");
            check(result.get("verified").getAsBoolean(), "The read receipt should mark its API result verified");
            checkEquals("TARGET_STATE_READ", result.get("state").getAsString(),
                "The actions operation must remain a metadata read");
            check(!result.has("nativeBitwigVerified"),
                "The synthetic proxy receipt must not claim native Bitwig verification");
            JsonObject nativeEvidence = result.getAsJsonObject("nativeCallEvidence");
            check(nativeEvidence != null && !nativeEvidence.get("available").getAsBoolean(),
                "A synthetic metadata proxy must not claim instrumented native-call evidence");
            checkEquals(1, fixture.projectNameReads, "Project readiness should be checked once");
            checkEquals(1, fixture.getActionsCalls, "Application.getActions() must be called exactly once");

            JsonArray data = result.getAsJsonArray("data");
            checkEquals(fixture.actions.size(), data.size(), "All synthetic actions should be returned");
            for (int index = 0; index < fixture.actions.size(); index++) {
                ActionSpec expected = fixture.actions.get(index);
                JsonObject actual = data.get(index).getAsJsonObject();
                checkEquals(Set.of("id", "name", "menu"), actual.keySet(),
                    "Each row should contain only the three public metadata fields");
                checkEquals(expected.id, actual.get("id").getAsString(), "Action order and ID must be preserved");
                checkEquals(expected.name, actual.get("name").getAsString(), "Action name must be returned");
                checkEquals(expected.menu, actual.get("menu").getAsString(), "Action menu text must be returned");
                checkEquals(1, expected.idCalls, "Action.getId() must be called once per action");
                checkEquals(1, expected.nameCalls, "Action.getName() must be called once per action");
                checkEquals(1, expected.menuCalls, "Action.getMenuItemText() must be called once per action");
                checkEquals(0, expected.invokeCalls, "The metadata operation must not call Action.invoke()");
            }
            check(fixture.extension.network.output.isEmpty(), "Only one response should be queued");
            System.out.println("ActionsApi25ProxyTest PASS: Extension.execute(op=actions) reads ordered synthetic action metadata without invoking an action or claiming UI/project effects");
        }
    }
}
