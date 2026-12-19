import { z } from "zod";
import { assertWritableProject, bridgeCall, confirmTrue, sceneIndex, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolDefinition } from "./types.js";

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "scenes",
  status: "supported",
  bitwigTypes: ["SceneBank", "Scene", "Project"],
  bitwigMethods: ["TrackBank.sceneBank()", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: ["Scenes are addressed by index in a 32-scene window starting at the first scene."],
  ...extra,
});

export const sceneTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_scene_list",
    title: "List scenes",
    description: "Lists existing scenes (index, name, clip count) of the scene bank window.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Bank.itemCount()", "ObjectProxy.exists()", "ClipLauncherSlotOrScene.name()", "Scene.clipCount()"]),
    handler: async (_args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "scene.list")) }),
  }),
  defineTool({
    name: "bitwig_scene_create",
    title: "Create scene",
    description: "Creates a new scene via Project.createScene() and verifies that the scene count grew by one.",
    kind: "write",
    destructive: false,
    inputSchema: { confirm: confirmTrue },
    capability: cap(["Project.createScene()", "Bank.itemCount()"], { write: true, readback: true, limitations: ["Verification is a scene-count increase; the API call returns no handle."] }),
    handler: async (_args, ctx) => {
      await assertWritableProject(ctx);
      const before = await bridgeCall(ctx, "scene.list");
      const beforeCount = typeof before.count === "number" ? before.count : -1;
      return writeWithReadback(ctx, {
        mutation: { createScene: true },
        method: "scene.create",
        params: {},
        read: async () => ({ count: (await bridgeCall(ctx, "scene.list")).count, countBefore: beforeCount }),
        verify: (rb) => rb.count === beforeCount + 1,
      });
    },
  }),
  defineTool({
    name: "bitwig_scene_launch",
    title: "Launch scene",
    description: "Launches one scene via ClipLauncherSlotOrScene.launch(). Launching is quantized by Bitwig; readback reports which clip slots are playing or queued on that scene row.",
    kind: "write",
    destructive: false,
    inputSchema: { sceneIndex, confirm: z.literal(true) },
    capability: cap(["ClipLauncherSlotOrScene.launch()", "ClipLauncherSlot.isPlaying()", "ClipLauncherSlot.isPlaybackQueued()"], {
      write: true,
      readback: true,
      limitations: ["A scene with no clips has nothing to verify; readback then requires at least one playing/queued slot and fails otherwise."],
    }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { sceneIndex: args.sceneIndex, launched: true },
        method: "scene.launch",
        params: { sceneIndex: args.sceneIndex },
        read: () => bridgeCall(ctx, "scene.rowState", { sceneIndex: args.sceneIndex }),
        verify: (rb) => typeof rb.playingOrQueued === "number" && rb.playingOrQueued > 0,
      }),
  }),
  defineTool({
    name: "bitwig_scene_duplicate",
    title: "Duplicate scene",
    description: "Duplicates one scene via DuplicableObject.duplicateObject() (Scene extends ClipLauncherSlotOrScene) and verifies that the scene count grew by one.",
    kind: "write",
    destructive: false,
    inputSchema: { sceneIndex, confirm: confirmTrue },
    capability: cap(["DuplicableObject.duplicateObject()", "Bank.itemCount()"], { write: true, readback: true, limitations: ["Verification is a scene-count increase; clip contents of the copy are not compared."] }),
    handler: async (args, ctx) => {
      await assertWritableProject(ctx);
      const before = await bridgeCall(ctx, "scene.list");
      const beforeCount = typeof before.count === "number" ? before.count : -1;
      return writeWithReadback(ctx, {
        mutation: { sceneIndex: args.sceneIndex, duplicate: true },
        method: "scene.duplicate",
        params: { sceneIndex: args.sceneIndex },
        read: async () => ({ count: (await bridgeCall(ctx, "scene.list")).count, countBefore: beforeCount }),
        verify: (rb) => rb.count === beforeCount + 1,
      });
    },
  }),
  defineTool({
    name: "bitwig_scene_delete",
    title: "Delete scene",
    description: "Deletes one scene and the clips in its row (DeleteableObject.deleteObject). Requires expectedName (the scene's current name) and confirm: true; readback checks that the scene count fell by one.",
    kind: "write",
    destructive: true,
    inputSchema: { sceneIndex, expectedName: z.string().min(1), confirm: confirmTrue },
    capability: cap(["DeleteableObject.deleteObject()", "Bank.itemCount()"], { write: true, readback: true, limitations: ["Verification is a scene-count decrease; the scene has no stable id, so expectedName guards against shifted indexes."] }),
    handler: async (args, ctx) => {
      await assertWritableProject(ctx);
      const before = await bridgeCall(ctx, "scene.list");
      const beforeCount = typeof before.count === "number" ? before.count : -1;
      return writeWithReadback(ctx, {
        mutation: { sceneIndex: args.sceneIndex, deleted: args.expectedName },
        method: "scene.delete",
        params: { sceneIndex: args.sceneIndex, expectedName: args.expectedName },
        read: async () => ({ count: (await bridgeCall(ctx, "scene.list")).count, countBefore: beforeCount }),
        verify: (rb) => rb.count === beforeCount - 1,
      });
    },
  }),
];
