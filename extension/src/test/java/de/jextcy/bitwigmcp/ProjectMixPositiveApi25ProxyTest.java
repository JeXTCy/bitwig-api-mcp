package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;

/**
 * Offline API-25 proxy regression for the project-wide mix read and the
 * unsolo/unarm clearing paths. Synthetic only: no native Bitwig effect,
 * individual track state, audio or undo behaviour is claimed.
 */
public final class ProjectMixPositiveApi25ProxyTest {
    private static final String SOLOED = "project.hasSoloedTracks";
    private static final String MUTED = "project.hasMutedTracks";
    private static final String ARMED = "project.hasArmedTracks";

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    private static void checkEquals(Object expected, Object actual, String message) {
        if (!Objects.equals(expected, actual))
            throw new AssertionError(message + ": expected=" + expected + ", actual=" + actual);
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(ProjectMixPositiveApi25ProxyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    /** Stopped transport, all three aggregates initially true; values change only on completeCall(). */
    private static final class Fixture {
        final Graph graph = new Graph();
        final Map<String, Object> values = new LinkedHashMap<>();
        final Map<String, Integer> projectCalls = new LinkedHashMap<>();
        String pendingTarget;

        Fixture() {
            for (String name : List.of("unsoloAll", "unmuteAll", "unarmAll")) projectCalls.put(name, 0);
            Project project = proxy(Project.class, (p, m, a) -> switch (m.getName()) {
                case "unsoloAll" -> { record("unsoloAll", SOLOED); yield null; }
                case "unmuteAll" -> { record("unmuteAll", MUTED); yield null; }
                case "unarmAll" -> { record("unarmAll", ARMED); yield null; }
                case "toString" -> "synthetic Project";
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected Project call: " + m.getName());
            });
            graph.nodes.put("project", project);
            for (String path : ProjectMix.PATHS) {
                Object current;
                Class<?> api;
                if (path.equals("application.projectName")) { current = "Synthetic Mix Project"; api = StringValue.class; }
                else if (path.equals(ProjectIdentity.ROOT + ".channelId")) { current = "synthetic-mix-root"; api = StringValue.class; }
                else {
                    current = path.equals(ProjectIdentity.ROOT + ".exists") || path.equals("transport.exists")
                        || path.equals(SOLOED) || path.equals(MUTED) || path.equals(ARMED);
                    api = BooleanValue.class;
                }
                values.put(path, current);
                graph.nodes.put(path, value(api, path));
                graph.revisions.put(path, 1L);
            }
        }

        private void record(String method, String target) {
            projectCalls.merge(method, 1, Integer::sum);
            pendingTarget = target;
        }

        private Object value(Class<?> api, String path) {
            return proxy(api, (p, m, a) -> switch (m.getName()) {
                case "get" -> values.get(path);
                case "toString" -> "synthetic " + api.getSimpleName() + " " + path;
                case "hashCode" -> System.identityHashCode(p);
                case "equals" -> p == a[0];
                default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
            });
        }

        /** Simulates the later observer callback for the aggregate the project method cleared. */
        void completeCall() {
            check(pendingTarget != null, "A project-wide method must have been dispatched before its callback");
            values.put(pendingTarget, false);
            graph.revisions.merge(pendingTarget, 1L, Long::sum);
            pendingTarget = null;
        }

        JsonObject clearRequest(String action, Map<String, Object> before, String target) {
            JsonObject request = new JsonObject();
            request.addProperty("op", "projectMix");
            request.addProperty("action", action);
            request.addProperty("context", (String) before.get("context"));
            request.addProperty("expectedCurrent", (Boolean) before.get(target));
            request.addProperty("confirm", true);
            request.addProperty("acknowledgeProjectWideChange", true);
            request.addProperty("allowUnverifiedAudibleImpact", true);
            request.addProperty("dryRun", false);
            return request;
        }
    }

    private static void stateReadDoesNotMutate() {
        Fixture fixture = new Fixture();
        JsonObject request = new JsonObject();
        request.addProperty("op", "projectMix");
        request.addProperty("action", "state");
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        ProjectMix.Operation operation = new ProjectMix.Operation(fixture.graph, request, 5);
        Map<String, Object> receipt = operation.result();
        check(operation.done, "A state read completes with two same-thread samples");
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            "The public aggregate read should succeed: " + receipt);
        checkEquals("OBSERVED_STATE_READ", receipt.get("state"), "A read must not claim a verified target change");
        check(Boolean.FALSE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "A read must report no executed mutation: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("guardExecutionUnknown")), "All aggregate getters must return: " + receipt);
        checkEquals(null, receipt.get("requested"), "A read carries no requested value");
        @SuppressWarnings("unchecked") Map<String, Object> actual = (Map<String, Object>) receipt.get("actual");
        checkEquals(true, actual.get(SOLOED), "The read must return hasSoloedTracks");
        checkEquals(true, actual.get(MUTED), "The read must return hasMutedTracks");
        checkEquals(true, actual.get(ARMED), "The read must return hasArmedTracks");
        checkEquals(Map.of("unsoloAll", 0, "unmuteAll", 0, "unarmAll", 0), fixture.projectCalls, "A read must not call any Project clearing method");
        check(mutation.entered == 0 && mutation.effects.isEmpty(), "A read must not record mutation evidence: " + mutation.effects);
    }

    private static void clearIsVerifiedByTwoLaterTicks(String action, String method, String target) {
        Fixture fixture = new Fixture();
        Map<String, Object> before = ProjectMix.snapshot(fixture.graph, new CommandEvidence.Frame(new JsonObject()));
        JsonObject request = fixture.clearRequest(action, before, target);
        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        fixture.graph.evidence = mutation;

        ProjectMix.Operation operation = new ProjectMix.Operation(fixture.graph, request, 10);
        check(operation.failure == null, action + " should pass preflight on a stopped project: " + operation.result());
        checkEquals(1, fixture.projectCalls.get(method), "Exactly one Project." + method + "() call is allowed");
        for (var entry : fixture.projectCalls.entrySet())
            if (!entry.getKey().equals(method)) checkEquals(0, entry.getValue(), action + " must not call Project." + entry.getKey() + "()");
        check(!operation.advance(10), "The dispatch tick cannot count as a later readback");
        check(!operation.advance(11), "Before the callback the cleared aggregate cannot verify");
        checkEquals(0, operation.passes, "An unchanged aggregate must not count as a pass");

        fixture.completeCall();
        check(!operation.advance(12), "One later matching tick is insufficient");
        checkEquals(1, operation.passes, "The first later matching tick counts once");
        check(!operation.advance(12), "A duplicate tick cannot count as a second readback");
        check(operation.advance(13), "The second later matching tick should verify the clear");

        Map<String, Object> receipt = operation.result();
        check(Boolean.TRUE.equals(receipt.get("success")) && Boolean.TRUE.equals(receipt.get("verified")),
            action + " should be verified by two later public aggregate reads: " + receipt);
        checkEquals("TARGET_STATE_VERIFIED", receipt.get("state"), "The receipt must report verified target state");
        check(Boolean.TRUE.equals(receipt.get("executed")) && Boolean.FALSE.equals(receipt.get("executionUnknown")),
            "The returned project method must have known execution evidence: " + receipt);
        checkEquals(target, receipt.get("target"), "The receipt must name the cleared aggregate");
        checkEquals(true, receipt.get("previous"), "The previous aggregate value must be reported");
        checkEquals(false, receipt.get("requested"), "Clearing requests the aggregate false");
        checkEquals(false, fixture.values.get(target), "The cleared aggregate must read false");
        for (String other : List.of(SOLOED, MUTED, ARMED))
            if (!other.equals(target)) checkEquals(true, fixture.values.get(other), action + " must leave " + other + " unchanged");
        check(Boolean.FALSE.equals(receipt.get("individualTrackValuesVerified")) && Boolean.FALSE.equals(receipt.get("audioVerified")),
            "The synthetic proxy must not claim track-level or audio verification");
        check(mutation.entered == 1 && mutation.returned == 1 && mutation.effects.size() == 1,
            "Mutation evidence must show exactly one returned project method: " + mutation.effects);
        checkEquals("Project." + method + "()", mutation.effects.getFirst().get("apiCall"), "The mutation receipt must name the API-25 method");
    }

    private static void concurrentChangeOfAnotherAggregateFailsClosed() {
        Fixture fixture = new Fixture();
        Map<String, Object> before = ProjectMix.snapshot(fixture.graph, new CommandEvidence.Frame(new JsonObject()));
        JsonObject request = fixture.clearRequest("unarm", before, ARMED);
        fixture.graph.evidence = new CommandEvidence.Frame(request);
        ProjectMix.Operation operation = new ProjectMix.Operation(fixture.graph, request, 20);
        check(operation.failure == null, "unarm preflight should pass: " + operation.result());
        fixture.completeCall();
        fixture.values.put(SOLOED, false);
        fixture.graph.revisions.merge(SOLOED, 1L, Long::sum);
        check(operation.advance(21), "A foreign aggregate change must terminate the operation");
        Map<String, Object> receipt = operation.result();
        checkEquals("CONCURRENT_CHANGE", receipt.get("state"), "A changed sibling aggregate must fail closed: " + receipt);
        check(Boolean.FALSE.equals(receipt.get("verified")), "A concurrent change cannot be verified");
        checkEquals(1, fixture.projectCalls.get("unarmAll"), "The failure must not retry the project method");
    }

    public static void main(String[] args) {
        stateReadDoesNotMutate();
        clearIsVerifiedByTwoLaterTicks("unsolo", "unsoloAll", SOLOED);
        clearIsVerifiedByTwoLaterTicks("unarm", "unarmAll", ARMED);
        concurrentChangeOfAnotherAggregateFailsClosed();
        System.out.println("ProjectMixPositiveApi25ProxyTest PASS: state read without mutation, unsolo/unarm each one Project call verified by two later aggregate ticks, sibling change fails closed");
    }
}
