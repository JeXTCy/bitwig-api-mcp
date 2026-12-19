package de.jextcy.bitwigmcp;

import com.bitwig.extension.callback.*;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.*;
import java.net.Socket;
import java.util.*;

/** Offline API-25 proxy regression for Extension.execute -> BrowserResults cancel. */
public final class CancelBrowserApi25ProxyTest {
    private static final String PROJECT = "Offline cancel-browser proxy project";
    private static final String ROOT_ID = "synthetic-cancel-browser-root";
    private static final String REQUEST_ID = "offline-cancel-browser-api25";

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
        return (T)Proxy.newProxyInstance(CancelBrowserApi25ProxyTest.class.getClassLoader(),
            new Class<?>[] {api}, handler);
    }

    private static final class Fixture implements AutoCloseable {
        final Extension extension;
        final Graph graph;
        final Map<String,Object> values = new LinkedHashMap<>();
        final Map<String,Object> handles = new LinkedHashMap<>();
        final Map<String,List<Object>> observers = new LinkedHashMap<>();
        final Map<String,Integer> callbackCalls = new HashMap<>();
        final StringValue projectName;
        final StringValue rootId;
        final BooleanValue rootExists;
        final BooleanValue popupExists;
        final PopupBrowser popupBrowser;
        int cancelCalls;
        Method cancelSignature;

        Fixture() throws Exception {
            ControllerHost host = proxy(ControllerHost.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic ControllerHost");
                throw new AssertionError("Unexpected ControllerHost call: " + method.getName());
            });
            extension = new Extension(new Definition(), host);
            graph = extension.graph;

            projectName = registerValue("application.projectName", StringValue.class, PROJECT);
            rootId = registerValue(ProjectIdentity.ROOT + ".channelId", StringValue.class, ROOT_ID);
            rootExists = registerValue(ProjectIdentity.ROOT + ".exists", BooleanValue.class, true);
            popupExists = registerValue("popupBrowser.exists", BooleanValue.class, true);

            Application application = proxy(Application.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic Application");
                if (method.getName().equals("projectName")) return projectName;
                throw new AssertionError("Unexpected Application call: " + method.getName());
            });
            popupBrowser = proxy(PopupBrowser.class, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic PopupBrowser");
                if (method.getName().equals("exists")) return popupExists;
                if (method.getName().equals("cancel")) {
                    check(args == null || args.length == 0, "PopupBrowser.cancel must have no arguments");
                    check(method.getReturnType() == void.class, "API-25 PopupBrowser.cancel must return void");
                    cancelCalls++;
                    cancelSignature = method;
                    // The API return must not fabricate the later public exists callback.
                    return null;
                }
                throw new AssertionError("Unexpected PopupBrowser API call: " + method.getName());
            });

            extension.application = application;
            graph.nodes.put("application", application);
            graph.nodes.put("popupBrowser", popupBrowser);
            // Network.emitResponse needs only a non-null marker. This socket remains unconnected.
            extension.network.client = new Socket();
        }

        private <T> T registerValue(String path, Class<T> api, Object initial) {
            values.put(path, initial);
            List<Object> callbacks = new ArrayList<>();
            observers.put(path, callbacks);
            T handle = proxy(api, (receiver, method, args) -> {
                if (isObjectMethod(method.getName()))
                    return objectMethod(receiver, method, args, "synthetic " + api.getSimpleName() + " " + path);
                return switch (method.getName()) {
                    case "markInterested" -> null;
                    case "addValueObserver" -> { callbacks.add(args[0]); yield null; }
                    case "get" -> values.get(path);
                    default -> throw new AssertionError("Unexpected " + api.getSimpleName()
                        + " call for " + path + ": " + method.getName());
                };
            });
            handles.put(path, handle);
            graph.register(path, handle, 0);
            publish(path, initial);
            return handle;
        }

        void publish(String path, Object value) {
            values.put(path, value);
            callbackCalls.merge(path, 1, Integer::sum);
            for (Object observer : List.copyOf(observers.get(path))) {
                if (observer instanceof BooleanValueChangedCallback callback)
                    callback.valueChanged((Boolean)value);
                else if (observer instanceof StringValueChangedCallback callback)
                    callback.valueChanged((String)value);
                else throw new AssertionError("Unexpected synthetic observer for " + path + ": "
                    + observer.getClass());
            }
        }

        JsonObject request(String context) {
            JsonObject request = new JsonObject();
            request.addProperty("id", REQUEST_ID);
            request.addProperty("deadline", System.currentTimeMillis() + 30_000L);
            request.addProperty("op", "browserResults");
            request.addProperty("action", "cancel");
            request.addProperty("context", context);
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeBrowserCancellation", true);
            request.addProperty("dryRun", false);
            return request;
        }

        @Override public void close() {
            try { extension.network.client.close(); }
            catch (Exception error) {
                throw new AssertionError("Could not close the unconnected response-queue socket", error);
            }
        }
    }

    private static JsonObject takeResponse(Extension extension) {
        String line = extension.network.output.poll();
        check(line != null, "Expected Extension.execute to enqueue the cancel receipt");
        JsonObject envelope = JsonParser.parseString(line).getAsJsonObject();
        checkEquals(REQUEST_ID, envelope.get("id").getAsString(), "Response ID must match the request");
        return envelope.getAsJsonObject("result");
    }

    private static void assertRejectedBeforeCancel(boolean staleContext, boolean omitConfirm,
            boolean omitCancellationAck, String expectedCode) throws Exception {
        try (Fixture fixture = new Fixture()) {
            Map<String,Object> before = BrowserResults.snapshot(fixture.graph,
                new CommandEvidence.Frame(new JsonObject()), false);
            JsonObject request = fixture.request((String)before.get("context"));
            if (staleContext) request.addProperty("context", "stale-browser-context");
            if (omitConfirm) request.remove("confirm");
            if (omitCancellationAck) request.remove("acknowledgeBrowserCancellation");

            fixture.extension.execute(request);
            check(fixture.extension.pending == null,
                "A failed confirmation/context preflight must finish without scheduling readback");
            JsonObject receipt = takeResponse(fixture.extension);
            check(Boolean.FALSE.equals(receipt.get("success").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("verified").getAsBoolean()),
                "A failed confirmation/context preflight must not report success");
            checkEquals(expectedCode, receipt.getAsJsonObject("error").get("code").getAsString(),
                "Unexpected browser-cancel preflight error");
            check(Boolean.FALSE.equals(receipt.get("executed").getAsBoolean()),
                "A failed confirmation/context preflight must prove no cancellation dispatch");
            checkEquals(0, fixture.cancelCalls, "Preflight failure must not call PopupBrowser.cancel");
            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(evidence != null && evidence.get("entered").getAsInt() == 0
                    && evidence.get("returned").getAsInt() == 0
                    && evidence.getAsJsonArray("effects").isEmpty(),
                "Preflight failure must retain zero public cancellation calls");
        }
    }

    public static void main(String[] args) {
        Fixture fixture;
        try { fixture = new Fixture(); }
        catch (Exception error) { throw new AssertionError("Could not create the offline proxy fixture", error); }
        try {
            assertRejectedBeforeCancel(false, true, false, "ACKNOWLEDGEMENT_REQUIRED");
            assertRejectedBeforeCancel(false, false, true, "ACKNOWLEDGEMENT_REQUIRED");
            assertRejectedBeforeCancel(true, false, false, "STALE_TARGET");

            Map<String,Object> before = BrowserResults.snapshot(fixture.graph,
                new CommandEvidence.Frame(new JsonObject()), false);
            check(Boolean.TRUE.equals(before.get("popupBrowser.exists")),
                "Preflight must begin with the synthetic popup browser open");
            long initialRevision = fixture.graph.revisions.get("popupBrowser.exists");
            int initialCallbacks = fixture.callbackCalls.get("popupBrowser.exists");
            String context = (String)before.get("context");

            fixture.extension.execute(fixture.request(context));
            Extension.Pending pending = fixture.extension.pending;
            check(pending != null,
                "Extension.execute must route cancel through BrowserResults.Operation and wait for readback: "
                    + fixture.extension.network.output);
            check(fixture.extension.network.output.isEmpty(), "No receipt may precede later synthetic readback");
            checkEquals(1, fixture.cancelCalls, "Exactly one public PopupBrowser.cancel call is allowed");
            check(PopupBrowser.class.getMethod("cancel").equals(fixture.cancelSignature)
                    && fixture.cancelSignature.getParameterCount() == 0
                    && fixture.cancelSignature.getReturnType() == void.class,
                "The invoked method must retain the exact public API-25 PopupBrowser.cancel() signature");
            checkEquals(Boolean.TRUE, fixture.values.get("popupBrowser.exists"),
                "The cancel method return must not fabricate an exists=false observer callback");
            checkEquals(initialRevision, fixture.graph.revisions.get("popupBrowser.exists"),
                "The cancel method return must not advance the observed exists revision");
            checkEquals(initialCallbacks, fixture.callbackCalls.get("popupBrowser.exists"),
                "The later exists callback must remain separate from the public cancel return");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(),
                "An open getter sample before the callback must not verify browser cancellation");
            fixture.publish("popupBrowser.exists", false);
            checkEquals(initialRevision + 1, fixture.graph.revisions.get("popupBrowser.exists"),
                "One later synthetic exists callback must advance the observer revision once");
            checkEquals(initialCallbacks + 1, fixture.callbackCalls.get("popupBrowser.exists"),
                "Exactly one later synthetic exists callback is allowed");
            checkEquals(Boolean.FALSE, fixture.values.get("popupBrowser.exists"),
                "The proxy browser closes only when the later synthetic callback is published");

            fixture.extension.pumpTick++;
            check(!pending.check().getAsBoolean(),
                "One later exists=false getter tick must not satisfy the two-tick readback");
            fixture.extension.pumpTick++;
            check(pending.check().getAsBoolean(),
                "Two distinct later exists=false getter ticks should verify the bounded cancel receipt");

            Object raw = CommandEvidence.pending(pending.check(), pending.response(), pending.deadline(),
                System.currentTimeMillis(), pending.evidence());
            check(raw instanceof Map<?,?>, "The pending operation must return its scoped result map");
            fixture.extension.pending = null;
            fixture.extension.respond(pending.id(), raw, pending.evidence());
            JsonObject receipt = takeResponse(fixture.extension);

            check(receipt.get("success").getAsBoolean() && receipt.get("verified").getAsBoolean(),
                "The later synthetic exists=false getter ticks should verify the bounded result");
            check(receipt.get("executed").getAsBoolean() && !receipt.get("executionUnknown").getAsBoolean(),
                "The returned public PopupBrowser.cancel call must be reported as executed");
            check("TARGET_STATE_VERIFIED".equals(receipt.get("state").getAsString()),
                "Unexpected browser-cancel receipt state: " + receipt);
            check("cancel".equals(receipt.get("action").getAsString()), "Receipt action must remain cancel");
            check("requested_browser_selection_or_cancellation_only".equals(
                    receipt.get("executionScope").getAsString()),
                "Receipt execution scope must remain limited to the requested browser cancellation");
            check(receipt.get("getterPasses").getAsInt() == 2,
                "Receipt must report the two later synthetic getter ticks");
            check("browser_closed_only_two_later_ticks".equals(receipt.get("verificationScope").getAsString()),
                "Receipt must retain its bounded browser-closed verification scope");
            check(Boolean.FALSE.equals(receipt.get("browserTargetIdentityKnown").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("insertionVerified").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("audioVerified").getAsBoolean()),
                "The receipt must not claim a browser target, insertion, or audio effect");
            check(!receipt.has("contentLoadedVerified") && !receipt.has("commitVerified"),
                "The cancel receipt must not fabricate content-load or commit claims");
            check(Boolean.TRUE.equals(receipt.get("noAutomaticRetry").getAsBoolean())
                    && Boolean.FALSE.equals(receipt.get("automaticRollback").getAsBoolean()),
                "Cancellation must retain no-retry and no-rollback boundaries");

            JsonObject evidence = receipt.getAsJsonObject("nativeCallEvidence");
            check(evidence != null && evidence.get("available").getAsBoolean()
                    && "instrumented_public_api_calls_only".equals(evidence.get("coverage").getAsString()),
                "Receipt must expose only bounded public API entry/return evidence");
            check(evidence.get("entered").getAsInt() == 1 && evidence.get("returned").getAsInt() == 1,
                "The public cancel method must enter and return exactly once");
            JsonArray effects = evidence.getAsJsonArray("effects");
            check(effects.size() == 1, "Expected exactly one instrumented API effect");
            JsonObject effect = effects.get(0).getAsJsonObject();
            check("popupBrowser".equals(effect.get("target").getAsString())
                    && "PopupBrowser.cancel()".equals(effect.get("apiCall").getAsString())
                    && effect.get("returned").getAsBoolean(),
                "The single effect must identify the returned PopupBrowser.cancel() call");
            checkEquals(1, fixture.cancelCalls, "No second public cancel call may occur during getter readback");

            checkEquals(ROOT_ID, fixture.rootId.get(), "The project-root binding must remain stable");
            checkEquals(PROJECT, fixture.projectName.get(), "The project-name binding must remain stable");
            check(Boolean.TRUE.equals(fixture.rootExists.get()), "The observed project root must remain present");
            System.out.println("CancelBrowserApi25ProxyTest PASS: Extension.execute/BrowserResults, one returned PopupBrowser.cancel(), later synthetic exists=false callback and two getter ticks; no content, commit, insertion, audio, or native Bitwig claim");
        } catch (Exception error) {
            throw new AssertionError("Offline API-25 browser-cancel proxy verification failed", error);
        } finally {
            fixture.close();
        }
    }
}
