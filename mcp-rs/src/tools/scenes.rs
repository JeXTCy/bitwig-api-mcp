//! Scene tools: list, create, launch, duplicate, delete with readback.
//! Port of mcp-ts/src/tools/scenes.ts.
use super::schema::{self, string_len};
use super::{
    Args, Capability, Ctx, ToolDef, ToolKind, confirm_true, fields, scene_index,
    write_with_readback,
};
use crate::errors::BitwigResult;
use crate::util::{JsonMap, ok_with};
use serde_json::{Value, json};

fn cap(methods: &[&str]) -> Capability {
    Capability::new("scenes")
        .types(&["SceneBank", "Scene", "Project"])
        .methods(&["TrackBank.sceneBank()"])
        .more_methods(methods)
        .limits(&[
            "Scenes are addressed by index in a 32-scene window starting at the first scene.",
        ])
}

/// Scene count of `scene.list`, kept as sent (`-1` when it is not a number).
async fn scene_count(ctx: &Ctx) -> BitwigResult<Value> {
    let list = ctx.call("scene.list", json!({})).await?;
    Ok(list
        .get("count")
        .filter(|v| v.is_number())
        .cloned()
        .unwrap_or(json!(-1)))
}

/// Shared by create, duplicate and delete: the mutation is verified by a scene-count change of `delta`.
async fn count_change(
    ctx: &Ctx,
    mutation: Value,
    method: &str,
    params: Value,
    delta: f64,
) -> BitwigResult<JsonMap> {
    ctx.assert_writable_project().await?;
    let before_count = scene_count(ctx).await?;
    let expected = before_count.as_f64().unwrap_or(-1.0) + delta;
    write_with_readback(
        ctx,
        mutation,
        method,
        params,
        || {
            let before_count = before_count.clone();
            async move {
                let list = ctx.call("scene.list", json!({})).await?;
                let mut rb = JsonMap::new();
                if let Some(count) = list.get("count") {
                    rb.insert("count".into(), count.clone());
                }
                rb.insert("countBefore".into(), before_count);
                Ok(rb)
            }
        },
        |rb| rb.get("count").and_then(Value::as_f64) == Some(expected),
    )
    .await
}

async fn scene_launch(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let index = args.i64("sceneIndex");
    let c = &ctx;
    write_with_readback(
        c,
        json!({ "sceneIndex": index, "launched": true }),
        "scene.launch",
        json!({ "sceneIndex": index }),
        || async move {
            c.call("scene.rowState", json!({ "sceneIndex": index }))
                .await
        },
        |rb| {
            rb.get("playingOrQueued")
                .and_then(Value::as_f64)
                .is_some_and(|n| n > 0.0)
        },
    )
    .await
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_scene_list", "List scenes", ToolKind::Read)
            .describe("Lists existing scenes (index, name, clip count) of the scene bank window.")
            .capability(cap(&[
                "Bank.itemCount()",
                "ObjectProxy.exists()",
                "ClipLauncherSlotOrScene.name()",
                "Scene.clipCount()",
            ]))
            .handler(|_args, ctx| async move {
                Ok(ok_with(Value::Object(ctx.call("scene.list", json!({})).await?)))
            }),
        ToolDef::new("bitwig_scene_create", "Create scene", ToolKind::Write)
            .describe("Creates a new scene via Project.createScene() and verifies that the scene count grew by one.")
            .input(fields(vec![("confirm", confirm_true())]))
            .capability(
                cap(&["Project.createScene()", "Bank.itemCount()"])
                    .writes()
                    .limits(&["Verification is a scene-count increase; the API call returns no handle."]),
            )
            .handler(|_args, ctx| async move {
                count_change(&ctx, json!({ "createScene": true }), "scene.create", json!({}), 1.0).await
            }),
        ToolDef::new("bitwig_scene_launch", "Launch scene", ToolKind::Write)
            .describe("Launches one scene via ClipLauncherSlotOrScene.launch(). Launching is quantized by Bitwig; readback reports which clip slots are playing or queued on that scene row.")
            .input(fields(vec![
                ("sceneIndex", scene_index()),
                ("confirm", schema::literal_true()),
            ]))
            .capability(
                cap(&[
                    "ClipLauncherSlotOrScene.launch()",
                    "ClipLauncherSlot.isPlaying()",
                    "ClipLauncherSlot.isPlaybackQueued()",
                ])
                .writes()
                .limits(&["A scene with no clips has nothing to verify; readback then requires at least one playing/queued slot and fails otherwise."]),
            )
            .handler(scene_launch),
        ToolDef::new("bitwig_scene_duplicate", "Duplicate scene", ToolKind::Write)
            .describe("Duplicates one scene via DuplicableObject.duplicateObject() (Scene extends ClipLauncherSlotOrScene) and verifies that the scene count grew by one.")
            .input(fields(vec![
                ("sceneIndex", scene_index()),
                ("confirm", confirm_true()),
            ]))
            .capability(
                cap(&["DuplicableObject.duplicateObject()", "Bank.itemCount()"])
                    .writes()
                    .limits(&["Verification is a scene-count increase; clip contents of the copy are not compared."]),
            )
            .handler(|args, ctx| async move {
                let index = args.i64("sceneIndex");
                count_change(
                    &ctx,
                    json!({ "sceneIndex": index, "duplicate": true }),
                    "scene.duplicate",
                    json!({ "sceneIndex": index }),
                    1.0,
                )
                .await
            }),
        ToolDef::new("bitwig_scene_delete", "Delete scene", ToolKind::Write)
            .describe("Deletes one scene and the clips in its row (DeleteableObject.deleteObject). Requires expectedName (the scene's current name) and confirm: true; readback checks that the scene count fell by one.")
            .destructive(true)
            .input(fields(vec![
                ("sceneIndex", scene_index()),
                ("expectedName", string_len(1, None)),
                ("confirm", confirm_true()),
            ]))
            .capability(
                cap(&["DeleteableObject.deleteObject()", "Bank.itemCount()"])
                    .writes()
                    .limits(&["Verification is a scene-count decrease; the scene has no stable id, so expectedName guards against shifted indexes."]),
            )
            .handler(|args, ctx| async move {
                let index = args.i64("sceneIndex");
                let name = args.str("expectedName");
                count_change(
                    &ctx,
                    json!({ "sceneIndex": index, "deleted": name }),
                    "scene.delete",
                    json!({ "sceneIndex": index, "expectedName": name }),
                    -1.0,
                )
                .await
            }),
    ]
}
