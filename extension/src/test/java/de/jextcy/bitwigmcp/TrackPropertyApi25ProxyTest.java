package de.jextcy.bitwigmcp;

import com.bitwig.extension.api.Color;
import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/**
 * Offline API-25 proxy coverage for representative generic track-property setter branches.
 * It covers mute, volume, name, and color only; it does not cover the full tool property
 * surface, enum/monitor properties, group-only properties, MCP track resolution, or native Bitwig state.
 */
public final class TrackPropertyApi25ProxyTest {
    private static final String PROJECT = "Offline Track Property API-25 Test";
    private static final String ROOT_ID = "offline-track-property-root";
    private static final String TRACK_PATH = "tracks.0";
    private static final String TRACK_ID = "offline-track-property-track";

    private record PropertyCase(String property, Object initial, Object requested,
                                String setter, String apiCall) {
        String path() { return TRACK_PATH + "." + property; }
    }

    private record SetterCall(String method, Class<?>[] parameterTypes, Object[] args) {}

    private static final List<PropertyCase> REPRESENTATIVE_PROPERTIES = List.of(
        new PropertyCase("mute", false, true, "set", "SettableBooleanValue.set"),
        new PropertyCase("volume", 0.4d, 0.75d, "setImmediately", "SettableRangedValue.setImmediately"),
        new PropertyCase("name", "Bass", "Bass API-25", "set", "SettableStringValue.set"),
        new PropertyCase("color", List.of(0.0d, 1.0d, 0.0d, 1.0d), List.of(1.0d, 0.0d, 1.0d, 1.0d),
            "set", "SettableColorValue.set")
    );

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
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
        return (T)Proxy.newProxyInstance(
            TrackPropertyApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static final class ValueState {
        final Graph graph;
        final String path;
        final List<Object> observers = new ArrayList<>();
        Object current;

        ValueState(Graph graph, String path, Object initial) {
            this.graph = graph;
            this.path = path;
            current = initial;
        }

        void publish(Object value) {
            current = value;
            for (Object observer : List.copyOf(observers)) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)value);
                else if (observer instanceof DoubleValueChangedCallback callback)
                    callback.valueChanged(((Number)value).doubleValue());
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else if (observer instanceof ColorValueChangedCallback callback) {
                    List<?> rgba = (List<?>)value;
                    callback.valueChanged(((Number)rgba.get(0)).floatValue(),
                        ((Number)rgba.get(1)).floatValue(), ((Number)rgba.get(2)).floatValue());
                } else throw new AssertionError("Unexpected synthetic observer: " + observer.getClass());
            }
        }
    }

    private record RegisteredValue<T>(T handle, ValueState state) {}

    private static final class Fixture {
        final Extension extension;
        final Graph graph;
        final PropertyCase property;
        final List<SetterCall> setterCalls = new ArrayList<>();
        final ValueState propertyState;
        final String requestId;

        Fixture(PropertyCase property) {
            this.property = property;
            requestId = "offline-track-property-" + property.property();
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic ControllerHost");
                if (method.getName().equals("scheduleTask")) return null;
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            RegisteredValue<StringValue> projectName = registerValue(
                "application.projectName", StringValue.class, PROJECT);
            extension.application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName.handle();
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);

            BooleanValue exists = simpleValue(BooleanValue.class, true, "synthetic track exists");
            StringValue channelId = simpleValue(StringValue.class, TRACK_ID, "synthetic track ID");
            SettableStringValue ordinaryName = simpleValue(SettableStringValue.class, "Track label", "synthetic track name");
            ValueState targetState = new ValueState(graph, property.path(), property.initial());
            Object targetValue = propertyValue(property, targetState);
            StringValue trackName = property.property().equals("name")
                ? (StringValue)targetValue
                : ordinaryName;
            Track track = proxy(Track.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic Track");
                return switch (method.getName()) {
                    case "exists" -> exists;
                    case "channelId" -> channelId;
                    case "name" -> trackName;
                    default -> throw new AssertionError("Unexpected Track call: " + method.getName());
                };
            });
            graph.register(TRACK_PATH, track, 0);
            graph.register(property.path(), targetValue, 0);
            targetState.publish(property.initial());
            propertyState = targetState;

            // A non-connected marker lets Extension.respond enqueue a local JSON result.
            // This fixture never opens a listener or contacts Bitwig/MCP.
            extension.network.client = new Socket();
        }

        private <T> RegisteredValue<T> registerValue(String path, Class<T> api, Object initial) {
            ValueState state = new ValueState(graph, path, initial);
            T handle = simpleValue(api, state, "synthetic " + path);
            graph.register(path, handle, 0);
            state.publish(initial);
            return new RegisteredValue<>(handle, state);
        }

        private <T> T simpleValue(Class<T> api, Object initial, String label) {
            ValueState state = new ValueState(graph, label, initial);
            return simpleValue(api, state, label);
        }

        private <T> T simpleValue(Class<T> api, ValueState state, String label) {
            return proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, label);
                return switch (method.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> { state.observers.add(args[0]); yield null; }
                    case "get" -> state.current;
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
                };
            });
        }

        private Object propertyValue(PropertyCase spec, ValueState state) {
            StringValue display = simpleValue(StringValue.class, "synthetic volume display", "synthetic volume display");
            Class<?> api = switch (spec.property()) {
                case "mute" -> SettableBooleanValue.class;
                case "volume" -> SettableRangedValue.class;
                case "name" -> SettableStringValue.class;
                case "color" -> SettableColorValue.class;
                default -> throw new AssertionError("Unlisted property in this partial fixture: " + spec.property());
            };
            return Proxy.newProxyInstance(TrackPropertyApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api},
                (receiver, method, args) -> {
                    if (isObjectMethod(method.getName())) return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName());
                    if (method.getName().equals("markInterested")) return null;
                    if (method.getName().equals("addValueObserver")) {
                        state.observers.add(args[0]);
                        return null;
                    }
                    if (method.getName().equals("get")) {
                        if (spec.property().equals("color")) {
                            List<?> rgba = (List<?>)state.current;
                            return Color.fromRGBA(((Number)rgba.get(0)).doubleValue(),
                                ((Number)rgba.get(1)).doubleValue(), ((Number)rgba.get(2)).doubleValue(),
                                ((Number)rgba.get(3)).doubleValue());
                        }
                        return state.current;
                    }
                    if (spec.property().equals("volume")) {
                        if (method.getName().equals("getRaw")) return state.current;
                        if (method.getName().equals("displayedValue")) return display;
                    }
                    if (spec.property().equals("color") && Set.of("red", "green", "blue", "alpha").contains(method.getName())) {
                        List<?> rgba = (List<?>)state.current;
                        int channel = switch (method.getName()) {
                            case "red" -> 0;
                            case "green" -> 1;
                            case "blue" -> 2;
                            default -> 3;
                        };
                        double value = ((Number)rgba.get(channel)).doubleValue();
                        if (method.getReturnType() == float.class) return Float.valueOf((float)value);
                        return Double.valueOf(value);
                    }
                    if (method.getName().equals(spec.setter())) {
                        setterCalls.add(new SetterCall(method.getName(), method.getParameterTypes(), args.clone()));
                        Object next = switch (spec.property()) {
                            case "mute", "volume", "name" -> args[0];
                            case "color" -> {
                                check(args[0] instanceof Color, "Color setter must receive the public Color API type");
                                Color color = (Color)args[0];
                                // End-point test color maps exactly to public RGB bytes; the requested alpha is 1.
                                yield List.of(color.getRed255() / 255.0, color.getGreen255() / 255.0,
                                    color.getBlue255() / 255.0, 1.0d);
                            }
                            default -> throw new AssertionError("Unsupported fixture setter: " + spec.property());
                        };
                        state.publish(next);
                        return null;
                    }
                    throw new AssertionError("Unexpected " + api.getSimpleName() + " call: " + method.getName());
                });
        }

        JsonObject request() {
            JsonObject request = new JsonObject();
            request.addProperty("id", requestId);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "set");
            request.addProperty("path", property.path());
            request.addProperty("mode", "normalized");
            request.add("context", new JsonPrimitive(graph.context(property.path())));
            request.add("expectedCurrent", graph.json.toJsonTree(property.initial()));
            request.add("value", graph.json.toJsonTree(property.requested()));
            request.addProperty("confirm", true);
            request.addProperty("dryRun", false);
            return request;
        }

        void close() {
            try { extension.network.client.close(); }
            catch (Exception error) { throw new AssertionError("Could not close offline socket marker", error); }
        }
    }

    private static JsonObject finishSyntheticReadback(Fixture fixture) {
        fixture.extension.execute(fixture.request());
        Extension.Pending pending = fixture.extension.pending;
        check(pending != null, "Extension.execute must dispatch a generic track setter and await observed-value readback: "
                + fixture.extension.network.output);
        check(fixture.extension.network.output.isEmpty(), "The result must wait for later synthetic observation passes");

        // The setter proxy published a local synthetic observer event. Advance the
        // actual pending check closure across two later ticks without running a build,
        // test runner, network listener, controller scheduler, or native Bitwig host.
        fixture.extension.pumpTick++;
        check(!pending.check().getAsBoolean(), "One later observation must not satisfy the two-pass readback");
        fixture.extension.pumpTick++;
        check(pending.check().getAsBoolean(), "Two matching later observations should complete the scoped proxy readback");
        Object raw = pending.response().get();
        fixture.extension.pending = null;
        fixture.extension.respond(pending.id(), raw, pending.evidence());

        String line = fixture.extension.network.output.poll();
        check(line != null, "Expected Extension response after the synthetic readback closure completed");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        check(fixture.requestId.equals(envelope.get("id").getAsString()), "Response ID must match the request");
        return envelope.getAsJsonObject("result");
    }

    private static void assertProperty(PropertyCase property) {
        Fixture fixture = new Fixture(property);
        try {
            JsonObject receipt = finishSyntheticReadback(fixture);
            check(fixture.setterCalls.size() == 1, "Expected exactly one public setter for " + property.property());
            SetterCall call = fixture.setterCalls.getFirst();
            check(property.setter().equals(call.method()), "Wrong setter for " + property.property());
            check(call.parameterTypes().length == 1, "Expected one setter argument for " + property.property());
            check(Objects.deepEquals(property.requested(), fixture.propertyState.current),
                "Synthetic observed value should match the request for " + property.property());

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
                "The fixture's synthetic callback/readback should match the requested property");
            check(receipt.get("executed").getAsBoolean(),
                "A returned public setter should be recorded as executed in this proxy fixture");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
                "Expected the two-pass synthetic readback state");
            check(property.path().equals(receipt.get("target").getAsString()), "Receipt target must match the selected property");
            check("setImmediately/set".equals(receipt.get("apiCall").getAsString()),
                "Generic normalized set receipt must keep its documented API-family label");
            check(receipt.get("getterPasses").getAsInt() == 2, "Receipt must show two later synthetic getter passes");
            check("requested_observed_value_and_bound_project_scope".equals(receipt.get("verificationScope").getAsString()),
                "Receipt must preserve its bounded value-and-project verification scope");
            check(receipt.get("actual").equals(receipt.get("requested")),
                "Final synthetic readback must match the requested JSON value");

            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(evidence != null && evidence.get("available").getAsBoolean()
                    && evidence.get("entered").getAsInt() == 1
                    && evidence.get("returned").getAsInt() == 1,
                "Expected exactly one returned instrumented setter call");
            JsonArray effects = evidence.getAsJsonArray("effects");
            check(effects.size() == 1, "Expected exactly one instrumented setter effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check(property.path().equals(effect.get("target").getAsString())
                    && property.apiCall().equals(effect.get("apiCall").getAsString())
                    && effect.get("returned").getAsBoolean(),
                "Instrumented effect must identify one returned typed setter call");

            if (property.property().equals("color")) {
                check(call.parameterTypes()[0] == Color.class && call.args()[0] instanceof Color,
                    "Color property must dispatch SettableColorValue.set(Color)");
            } else if (property.property().equals("volume")) {
                check(call.parameterTypes()[0] == double.class && ((Number)call.args()[0]).doubleValue() == 0.75d,
                    "Normalized volume must dispatch SettableRangedValue.setImmediately(double)");
            } else if (property.property().equals("mute")) {
                check(call.parameterTypes()[0] == boolean.class && Boolean.TRUE.equals(call.args()[0]),
                    "Mute must dispatch SettableBooleanValue.set(boolean)");
            } else if (property.property().equals("name")) {
                check(call.parameterTypes()[0] == String.class && "Bass API-25".equals(call.args()[0]),
                    "Name must dispatch SettableStringValue.set(String)");
            }
        } finally {
            fixture.close();
        }
    }

    public static void main(String[] args) {
        REPRESENTATIVE_PROPERTIES.forEach(TrackPropertyApi25ProxyTest::assertProperty);
        System.out.println("TrackPropertyApi25ProxyTest: Extension.execute generic Graph.set covers representative Boolean, Ranged, String, and Color setters; later readbacks use synthetic local callbacks only; no full-property or native Bitwig claim");
    }
}
