package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.JsonObject;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.*;

/** Offline API-25 guard regression: project-wide unmute must stop during playback. */
public final class ProjectMixSafetyTest {
    private record Fixture(Graph graph, int[] unmuteCalls) {}

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> api, InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(ProjectMixSafetyTest.class.getClassLoader(), new Class<?>[] {api}, handler);
    }

    private static <T> T observedValue(Class<T> api, Object current, String path) {
        return proxy(api, (p, m, a) -> switch (m.getName()) {
            case "get" -> current;
            case "toString" -> "synthetic " + api.getSimpleName() + " " + path;
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> throw new AssertionError("Unexpected " + api.getSimpleName() + " call for " + path + ": " + m.getName());
        });
    }

    private static Fixture activePlaybackFixture() {
        Graph graph = new Graph();
        int[] unmuteCalls = {0};
        Project project = proxy(Project.class, (p, m, a) -> switch (m.getName()) {
            case "unmuteAll" -> { unmuteCalls[0]++; yield null; }
            case "toString" -> "synthetic Project";
            case "hashCode" -> System.identityHashCode(p);
            case "equals" -> p == a[0];
            default -> throw new AssertionError("Unexpected Project call: " + m.getName());
        });
        graph.nodes.put("project", project);

        for (String path : ProjectMix.PATHS) {
            Object value;
            if (path.equals("application.projectName")) {
                value = observedValue(StringValue.class, "Synthetic Project", path);
            } else if (path.equals(ProjectIdentity.ROOT + ".channelId")) {
                value = observedValue(StringValue.class, "synthetic-root", path);
            } else {
                boolean current = path.equals(ProjectIdentity.ROOT + ".exists")
                    || path.equals("transport.exists")
                    || path.equals("transport.isPlaying")
                    || path.equals("project.hasMutedTracks");
                value = observedValue(BooleanValue.class, current, path);
            }
            graph.nodes.put(path, value);
            graph.revisions.put(path, 1L);
        }
        return new Fixture(graph, unmuteCalls);
    }

    public static void main(String[] args) {
        Fixture fixture = activePlaybackFixture();
        Graph graph = fixture.graph();
        Map<String, Object> before = ProjectMix.snapshot(graph, new CommandEvidence.Frame(new JsonObject()));
        if (!Boolean.TRUE.equals(before.get("transport.isPlaying"))
            || !Boolean.TRUE.equals(before.get("project.hasMutedTracks"))) {
            throw new AssertionError("Fixture must show active playback and an existing muted track");
        }

        JsonObject request = new JsonObject();
        request.addProperty("op", "projectMix");
        request.addProperty("action", "unmute");
        request.addProperty("context", (String) before.get("context"));
        request.addProperty("expectedCurrent", true);
        request.addProperty("confirm", true);
        request.addProperty("acknowledgeProjectWideChange", true);
        request.addProperty("allowUnverifiedAudibleImpact", true);
        request.addProperty("dryRun", false);

        CommandEvidence.Frame mutation = new CommandEvidence.Frame(request);
        graph.evidence = mutation;
        ProjectMix.Operation operation = new ProjectMix.Operation(graph, request, 10);
        Map<String, Object> receipt = operation.result();

        if (!(receipt.get("error") instanceof Map<?, ?> error)
            || !"TRANSPORT_WRITE_ACTIVE".equals(error.get("code"))) {
            throw new AssertionError("Expected exact active-transport guard error: " + receipt);
        }
        if (!Boolean.FALSE.equals(receipt.get("success"))
            || !Boolean.FALSE.equals(receipt.get("verified"))
            || !Boolean.FALSE.equals(receipt.get("executed"))
            || !Boolean.FALSE.equals(receipt.get("executionUnknown"))
            || !Boolean.FALSE.equals(receipt.get("guardExecutionUnknown"))
            || !"TRANSPORT_WRITE_ACTIVE".equals(receipt.get("state"))) {
            throw new AssertionError("Guard must produce a known pre-mutation failure: " + receipt);
        }
        if (fixture.unmuteCalls()[0] != 0) {
            throw new AssertionError("Project.unmuteAll() ran despite active playback");
        }
        if (mutation.entered != 0 || mutation.returned != 0 || !mutation.effects.isEmpty()
            || !Boolean.FALSE.equals(mutation.executed())) {
            throw new AssertionError("Mutation evidence must show zero entered/returned calls: " + mutation.effects);
        }
        if (!(receipt.get("guardCallEvidence") instanceof Map<?, ?> guardEvidence)
            || !(guardEvidence.get("entered") instanceof Number entered) || entered.intValue() <= 0
            || !Objects.equals(guardEvidence.get("entered"), guardEvidence.get("returned"))) {
            throw new AssertionError("Completed read-only guard evidence should remain available: " + receipt);
        }
        System.out.println("ProjectMixSafetyTest PASS: active playback blocks project-wide unmute before mutation");
    }
}
