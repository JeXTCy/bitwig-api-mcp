//! Tool framework: definitions, JSON-Schema builder and validator, call context and shared helpers.
//! Every tool returns `{ ok: true, ... }`; failures become `{ ok: false, error }` in the MCP layer.
pub mod arranger_notes;
pub mod clips;
pub mod devices;
pub mod events;
pub mod markers;
pub mod mixer;
pub mod notes;
pub mod registry;
pub mod scenes;
pub mod schema;
pub mod status;
pub mod tracks;
pub mod transport;

use crate::adapter::{BitwigAdapter, BoxFuture, CallOptions};
use crate::errors::{BitwigError, BitwigResult, ErrorCode};
use crate::logger::Logger;
use crate::util::{JsonMap, to_map};
use regex::Regex;
use serde::Serialize;
use serde_json::{Value, json};
use std::future::Future;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio_util::sync::CancellationToken;

pub use registry::Registry;
pub use schema::{Prop, fields};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ToolKind {
    Meta,
    Read,
    Write,
}

impl ToolKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ToolKind::Meta => "meta",
            ToolKind::Read => "read",
            ToolKind::Write => "write",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum CapStatus {
    Supported,
    Unsupported,
    Partial,
    Unknown,
}

/// Capability metadata of one tool (shown in the capability matrix).
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Capability {
    pub area: String,
    pub status: CapStatus,
    /// Bitwig control-surface API types used (checked against bitwig.jar / local Javadoc).
    pub bitwig_types: Vec<String>,
    /// Exact API members used, `Type.method(signature)`.
    pub bitwig_methods: Vec<String>,
    pub api_version: u32,
    pub read: bool,
    pub write: bool,
    pub events: bool,
    pub readback: bool,
    pub limitations: Vec<String>,
}

fn strings(items: &[&str]) -> Vec<String> {
    items.iter().map(|s| (*s).to_string()).collect()
}

impl Capability {
    /// Supported, API 25, read-only, no events, no readback.
    pub fn new(area: &str) -> Self {
        Self {
            area: area.into(),
            status: CapStatus::Supported,
            bitwig_types: vec![],
            bitwig_methods: vec![],
            api_version: 25,
            read: true,
            write: false,
            events: false,
            readback: false,
            limitations: vec![],
        }
    }
    pub fn types(mut self, types: &[&str]) -> Self {
        self.bitwig_types = strings(types);
        self
    }
    pub fn methods(mut self, methods: &[&str]) -> Self {
        self.bitwig_methods = strings(methods);
        self
    }
    /// Appends methods after the ones already set.
    pub fn more_methods(mut self, methods: &[&str]) -> Self {
        self.bitwig_methods.extend(strings(methods));
        self
    }
    /// Marks a write tool with independent readback.
    pub fn writes(mut self) -> Self {
        self.write = true;
        self.readback = true;
        self
    }
    pub fn write_flag(mut self, write: bool) -> Self {
        self.write = write;
        self
    }
    pub fn readback_flag(mut self, readback: bool) -> Self {
        self.readback = readback;
        self
    }
    pub fn read_flag(mut self, read: bool) -> Self {
        self.read = read;
        self
    }
    pub fn events(mut self) -> Self {
        self.events = true;
        self
    }
    pub fn limits(mut self, limitations: &[&str]) -> Self {
        self.limitations = strings(limitations);
        self
    }
    pub fn status(mut self, status: CapStatus) -> Self {
        self.status = status;
        self
    }
}

/// Validated tool arguments with lenient accessors (the schema guarantees presence and type).
#[derive(Debug, Clone, Default)]
pub struct Args(pub JsonMap);

fn as_i64(value: &Value) -> Option<i64> {
    value.as_i64().or_else(|| {
        value
            .as_f64()
            .filter(|f| f.fract() == 0.0)
            .map(|f| f as i64)
    })
}

impl Args {
    pub fn get(&self, key: &str) -> Option<&Value> {
        self.0.get(key).filter(|v| !v.is_null())
    }
    pub fn has(&self, key: &str) -> bool {
        self.get(key).is_some()
    }
    pub fn i64(&self, key: &str) -> i64 {
        self.opt_i64(key).unwrap_or_default()
    }
    pub fn opt_i64(&self, key: &str) -> Option<i64> {
        self.get(key).and_then(as_i64)
    }
    pub fn f64(&self, key: &str) -> f64 {
        self.opt_f64(key).unwrap_or_default()
    }
    pub fn opt_f64(&self, key: &str) -> Option<f64> {
        self.get(key).and_then(Value::as_f64)
    }
    pub fn bool(&self, key: &str) -> bool {
        self.opt_bool(key).unwrap_or_default()
    }
    pub fn opt_bool(&self, key: &str) -> Option<bool> {
        self.get(key).and_then(Value::as_bool)
    }
    pub fn str(&self, key: &str) -> String {
        self.opt_str(key).unwrap_or_default()
    }
    pub fn opt_str(&self, key: &str) -> Option<String> {
        self.get(key).and_then(Value::as_str).map(String::from)
    }
    /// The raw value, `null` when missing.
    pub fn value(&self, key: &str) -> Value {
        self.get(key).cloned().unwrap_or(Value::Null)
    }
}

/// Event subscription of the MCP session a call belongs to.
pub trait SessionEvents: Send + Sync {
    /// Replaces the session's event filter (event names, "prefix.*" or "*"); matching events become notifications/message.
    fn subscribe(&self, patterns: Vec<String>) -> Vec<String>;
    fn unsubscribe(&self);
    fn subscribed(&self) -> Vec<String>;
}

/// True when `name` matches an event pattern: "*", an exact name, or "prefix.*".
pub fn matches_event_pattern(name: &str, pattern: &str) -> bool {
    pattern == "*"
        || pattern == name
        || (pattern.ends_with(".*") && name.starts_with(&pattern[..pattern.len() - 1]))
}

/// Everything a tool handler may use.
#[derive(Clone)]
pub struct Ctx {
    pub adapter: Arc<dyn BitwigAdapter>,
    pub logger: Logger,
    pub timeout_ms: u64,
    pub readback_timeout_ms: u64,
    pub write_pattern: Arc<Regex>,
    pub cancel: CancellationToken,
    pub request_id: String,
    pub registry: Arc<Registry>,
    pub session: Option<Arc<dyn SessionEvents>>,
    pub server: Arc<ServerInfo>,
}

/// Process facts shown by status tools.
#[derive(Debug, Clone)]
pub struct ServerInfo {
    pub version: String,
    pub started: Instant,
}

impl ServerInfo {
    pub fn new(version: impl Into<String>) -> Self {
        Self {
            version: version.into(),
            started: Instant::now(),
        }
    }
    pub fn json(&self) -> Value {
        json!({
            "running": true,
            "pid": std::process::id(),
            "uptimeSeconds": self.started.elapsed().as_secs(),
            "runtime": "rust",
            "version": self.version,
        })
    }
}

impl Ctx {
    /// Calls one bridge method with the tool's timeout and cancellation. `params` must be a JSON object (or null).
    pub async fn call(&self, method: &str, params: Value) -> BitwigResult<JsonMap> {
        let options = CallOptions {
            timeout_ms: self.timeout_ms,
            cancel: Some(self.cancel.clone()),
        };
        self.adapter.call(method, to_map(params), options).await
    }

    /// Write tools only act on projects whose name matches BITWIG_MCP_WRITE_PROJECT_PATTERN.
    pub async fn assert_writable_project(&self) -> BitwigResult<String> {
        let project = self.call("project.get", json!({})).await?;
        let name = project
            .get("projectName")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        if !self.write_pattern.is_match(&name) {
            return Err(BitwigError::new(
                ErrorCode::BitwigPermissionDenied,
                format!(
                    "Write refused: the active project does not match BITWIG_MCP_WRITE_PROJECT_PATTERN ({})",
                    self.write_pattern.as_str()
                ),
            )
            .with_details(json!({ "projectName": name })));
        }
        Ok(name)
    }
}

/// Runs a mutation, then polls an independent read until `verify` accepts the value.
/// Bitwig applies changes asynchronously (observers update on later flushes), so one immediate read is not enough.
/// A readback that never matches fails with BITWIG_READBACK_FAILED: the mutation is reported, but never as success.
pub async fn write_with_readback<R, Fut, V>(
    ctx: &Ctx,
    mutation: Value,
    method: &str,
    params: Value,
    mut read: R,
    verify: V,
) -> BitwigResult<JsonMap>
where
    R: FnMut() -> Fut,
    Fut: Future<Output = BitwigResult<JsonMap>>,
    V: Fn(&JsonMap) -> bool,
{
    ctx.assert_writable_project().await?;
    let mutation_result = ctx.call(method, params).await?;
    let deadline = Instant::now() + Duration::from_millis(ctx.readback_timeout_ms);
    let mut attempts = 0u32;
    let mut last;
    loop {
        if ctx.cancel.is_cancelled() {
            return Err(
                BitwigError::new(ErrorCode::BitwigTimeout, "Readback cancelled").with_details(
                    json!({ "mutation": mutation, "mutationResult": mutation_result }),
                ),
            );
        }
        attempts += 1;
        last = read().await?;
        if verify(&last) {
            let mut out = JsonMap::new();
            out.insert("ok".into(), Value::Bool(true));
            out.insert("mutation".into(), mutation);
            out.insert("mutationResult".into(), Value::Object(mutation_result));
            out.insert("readback".into(), Value::Object(last));
            out.insert("readbackVerified".into(), Value::Bool(true));
            out.insert("readbackAttempts".into(), json!(attempts));
            return Ok(out);
        }
        if Instant::now() >= deadline {
            break;
        }
        tokio::time::sleep(Duration::from_millis(60)).await;
    }
    Err(BitwigError::new(
        ErrorCode::BitwigReadbackFailed,
        "Mutation was sent but the independent readback did not confirm the requested state",
    )
    .with_details(json!({
        "mutation": mutation,
        "mutationResult": mutation_result,
        "readback": last,
        "readbackVerified": false,
        "readbackAttempts": attempts,
    })))
}

pub type Handler =
    Arc<dyn Fn(Args, Ctx) -> BoxFuture<'static, BitwigResult<JsonMap>> + Send + Sync>;

/// One MCP tool.
#[derive(Clone)]
pub struct ToolDef {
    pub name: String,
    pub title: String,
    pub description: String,
    pub kind: ToolKind,
    pub destructive: bool,
    /// JSON Schema of the input object (also used for validation).
    pub input: Value,
    pub capability: Capability,
    pub handler: Handler,
}

impl ToolDef {
    pub fn new(name: impl Into<String>, title: impl Into<String>, kind: ToolKind) -> Self {
        Self {
            name: name.into(),
            title: title.into(),
            description: String::new(),
            kind,
            destructive: false,
            input: fields(vec![]),
            capability: Capability::new("host"),
            handler: Arc::new(|_, _| {
                Box::pin(async { Err(BitwigError::internal("tool has no handler")) })
            }),
        }
    }
    pub fn describe(mut self, description: impl Into<String>) -> Self {
        self.description = description.into();
        self
    }
    pub fn destructive(mut self, destructive: bool) -> Self {
        self.destructive = destructive;
        self
    }
    pub fn input(mut self, input: Value) -> Self {
        self.input = input;
        self
    }
    pub fn capability(mut self, capability: Capability) -> Self {
        self.capability = capability;
        self
    }
    pub fn handler<F, Fut>(mut self, f: F) -> Self
    where
        F: Fn(Args, Ctx) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = BitwigResult<JsonMap>> + Send + 'static,
    {
        self.handler = Arc::new(move |args, ctx| Box::pin(f(args, ctx)));
        self
    }
}

// ---- Shared input schemas (same limits as the TypeScript server) ----

pub const MAIN_TRACK_BANK_SIZE: i64 = 64;
pub const SCENE_BANK_SIZE: i64 = 32;

pub fn track_index() -> Prop {
    schema::int(0, MAIN_TRACK_BANK_SIZE - 1)
        .desc("0-based index in the main track bank (track-<index>)")
}

pub fn scene_index() -> Prop {
    schema::int(0, SCENE_BANK_SIZE - 1).desc("0-based scene / clip-slot index")
}

pub fn channel_id_guard() -> Prop {
    schema::string_len(1, None)
        .desc("Optional Channel.channelId() from a previous read; the call fails with BITWIG_INVALID_ID if the track at the index changed")
        .opt()
}

pub fn confirm_true() -> Prop {
    schema::literal_true().desc("Must be true: confirms this project-changing action")
}

pub fn unit_interval() -> Prop {
    schema::num(0.0, 1.0)
}

/// All tools in registration order (same order as the TypeScript registry).
pub fn all_tools() -> Vec<ToolDef> {
    let mut tools = Vec::new();
    tools.extend(status::tools());
    tools.extend(transport::tools());
    tools.extend(tracks::tools());
    tools.extend(scenes::tools());
    tools.extend(clips::tools());
    tools.extend(mixer::tools());
    tools.extend(markers::tools());
    tools.extend(devices::tools());
    tools.extend(notes::tools());
    tools.extend(arranger_notes::tools());
    tools.extend(events::tools());
    tools
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_patterns() {
        assert!(matches_event_pattern("track.mute", "*"));
        assert!(matches_event_pattern("track.mute", "track.mute"));
        assert!(matches_event_pattern("track.mute", "track.*"));
        assert!(!matches_event_pattern("transport.tempo", "track.*"));
        assert!(!matches_event_pattern("trackx.mute", "track.*"));
    }

    #[test]
    fn args_accessors_are_lenient() {
        let args = Args(to_map(json!({"i": 3.0, "s": "x", "b": true, "n": null})));
        assert_eq!(args.i64("i"), 3);
        assert_eq!(args.str("s"), "x");
        assert!(args.bool("b"));
        assert!(!args.has("n") && !args.has("missing"));
    }
}
