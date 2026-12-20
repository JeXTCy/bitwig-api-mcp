//! MCP handler: tools from the registry, read-only resources, and per-session event notifications.
#![allow(deprecated)] // MCP logging notifications are deprecated by SEP-2577 but are how events reach clients today.

use crate::adapter::BitwigAdapter;
use crate::errors::{BitwigError, ErrorCode};
use crate::logger::Logger;
use crate::tools::schema::validate;
use crate::tools::status::status_json;
use crate::tools::{
    Args, Ctx, Registry, ServerInfo, SessionEvents, ToolKind, matches_event_pattern,
};
use crate::util::JsonMap;
use regex::Regex;
use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, Implementation, ListResourcesResult,
    ListToolsResult, LoggingLevel, LoggingMessageNotificationParam, PaginatedRequestParams,
    ReadResourceRequestParams, ReadResourceResponse, ReadResourceResult, Resource,
    ResourceContents, ServerCapabilities, ServerConfig, SetLevelRequestParams, Tool,
    ToolAnnotations,
};
use rmcp::service::RequestContext;
use rmcp::{ErrorData as McpError, Peer, RoleServer, ServerHandler};
use serde_json::{Value, json};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::sync::broadcast::error::RecvError;
use tokio::task::JoinHandle;

pub const RESOURCE_MATRIX: &str = "bitwig://capability-matrix";
pub const RESOURCE_STATUS: &str = "bitwig://status";
pub const RESOURCE_EVENTS: &str = "bitwig://events/recent";

/// State shared by every MCP session of one server process.
pub struct Shared {
    pub adapter: Arc<dyn BitwigAdapter>,
    pub registry: Arc<Registry>,
    pub logger: Logger,
    pub timeout_ms: u64,
    pub readback_timeout_ms: u64,
    pub write_pattern: Arc<Regex>,
    pub server: Arc<ServerInfo>,
    sessions: AtomicUsize,
    stateless: AtomicBool,
    tools: Vec<Tool>,
}

/// Shared output shape: every tool returns { ok, ... } on success and { ok:false, error } on failure.
fn output_schema() -> Arc<JsonMap> {
    let schema = json!({
        "type": "object",
        "properties": {
            "ok": { "type": "boolean", "description": "true when the call (and, for writes, the independent readback) succeeded" },
            "error": {
                "type": "object",
                "properties": { "code": { "type": "string" }, "message": { "type": "string" }, "details": { "type": "object" } },
                "required": ["code", "message"]
            }
        },
        "required": ["ok"],
        "additionalProperties": true
    });
    Arc::new(schema.as_object().cloned().unwrap_or_default())
}

impl Shared {
    pub fn new(
        adapter: Arc<dyn BitwigAdapter>,
        registry: Arc<Registry>,
        logger: Logger,
        timeout_ms: u64,
        readback_timeout_ms: u64,
        write_pattern: Regex,
        version: &str,
    ) -> Arc<Shared> {
        let output = output_schema();
        let tools = registry
            .tools()
            .iter()
            .map(|t| {
                let description = format!(
                    "{} [kind={}{}; timeout {} ms]",
                    t.description,
                    t.kind.as_str(),
                    if t.destructive { ", destructive" } else { "" },
                    timeout_ms
                );
                let input = Arc::new(t.input.as_object().cloned().unwrap_or_default());
                let write = t.kind == ToolKind::Write;
                Tool::new(t.name.clone(), description, input)
                    .with_title(t.title.clone())
                    .with_raw_output_schema(output.clone())
                    .with_annotations(ToolAnnotations::from_raw(
                        Some(t.title.clone()),
                        Some(!write),
                        Some(t.destructive),
                        Some(!write),
                        Some(false),
                    ))
            })
            .collect();
        Arc::new(Shared {
            adapter,
            registry,
            logger,
            timeout_ms,
            readback_timeout_ms,
            write_pattern: Arc::new(write_pattern),
            server: Arc::new(ServerInfo::new(version)),
            sessions: AtomicUsize::new(0),
            stateless: AtomicBool::new(false),
            tools,
        })
    }

    /// Stateless mode (JSON responses): no MCP sessions, so event subscriptions cannot deliver notifications.
    pub fn set_stateless(&self, stateless: bool) {
        self.stateless.store(stateless, Ordering::SeqCst);
    }

    pub fn is_stateless(&self) -> bool {
        self.stateless.load(Ordering::SeqCst)
    }

    pub fn session_count(&self) -> usize {
        self.sessions.load(Ordering::SeqCst)
    }

    /// A context for calls outside a tool request (resources, HTTP diagnostics).
    pub fn context(self: &Arc<Self>, session: Option<Arc<dyn SessionEvents>>) -> Ctx {
        Ctx {
            adapter: self.adapter.clone(),
            logger: self.logger.clone(),
            timeout_ms: self.timeout_ms,
            readback_timeout_ms: self.readback_timeout_ms,
            write_pattern: self.write_pattern.clone(),
            cancel: tokio_util::sync::CancellationToken::new(),
            request_id: uuid::Uuid::new_v4().to_string(),
            registry: self.registry.clone(),
            session,
            server: self.server.clone(),
        }
    }

    pub fn capabilities_json(&self) -> Value {
        json!({ "toolCount": self.registry.count(), "tools": self.registry.names(), "matrix": self.registry.capability_matrix() })
    }
}

/// Per-session event forwarding: adapter events matching the session's filter become MCP logging notifications.
struct SessionState {
    shared: Arc<Shared>,
    patterns: Arc<Mutex<Vec<String>>>,
    peer: Mutex<Option<Peer<RoleServer>>>,
    task: Mutex<Option<JoinHandle<()>>>,
}

impl SessionState {
    fn start_forwarding(&self) {
        let mut task = self.task.lock().expect("task lock");
        if task.as_ref().is_some_and(|t| !t.is_finished()) {
            return;
        }
        let Some(peer) = self.peer.lock().expect("peer lock").clone() else {
            return;
        };
        let mut rx = self.shared.adapter.subscribe();
        let patterns = self.patterns.clone();
        let logger = self.shared.logger.clone();
        *task = Some(tokio::spawn(async move {
            loop {
                match rx.recv().await {
                    Ok(event) => {
                        let wanted = patterns
                            .lock()
                            .expect("patterns lock")
                            .iter()
                            .any(|p| matches_event_pattern(&event.event, p));
                        if !wanted {
                            continue;
                        }
                        let data = serde_json::to_value(&event).unwrap_or(Value::Null);
                        let param = LoggingMessageNotificationParam::new(LoggingLevel::Info, data)
                            .with_logger("bitwig.events");
                        if let Err(error) = peer.notify_logging_message(param).await {
                            logger.debug(
                                "event notification not delivered",
                                json!({ "error": error.to_string() }),
                            );
                            if peer.is_transport_closed() {
                                break;
                            }
                        }
                    }
                    Err(RecvError::Lagged(_)) => continue,
                    Err(RecvError::Closed) => break,
                }
            }
        }));
    }

    fn stop(&self) {
        if let Some(task) = self.task.lock().expect("task lock").take() {
            task.abort();
        }
        self.patterns.lock().expect("patterns lock").clear();
    }
}

impl SessionEvents for SessionState {
    fn subscribe(&self, patterns: Vec<String>) -> Vec<String> {
        let mut unique: Vec<String> = Vec::new();
        for p in patterns {
            if !unique.contains(&p) {
                unique.push(p);
            }
        }
        *self.patterns.lock().expect("patterns lock") = unique.clone();
        self.start_forwarding();
        unique
    }

    fn unsubscribe(&self) {
        self.stop();
    }

    fn subscribed(&self) -> Vec<String> {
        self.patterns.lock().expect("patterns lock").clone()
    }
}

impl Drop for SessionState {
    fn drop(&mut self) {
        self.stop();
        self.shared.sessions.fetch_sub(1, Ordering::SeqCst);
    }
}

/// One instance per MCP session (Streamable HTTP) or for the stdio connection.
#[derive(Clone)]
pub struct BitwigServer {
    shared: Arc<Shared>,
    session: Arc<SessionState>,
}

impl BitwigServer {
    pub fn new(shared: Arc<Shared>) -> Self {
        shared.sessions.fetch_add(1, Ordering::SeqCst);
        let session = Arc::new(SessionState {
            shared: shared.clone(),
            patterns: Arc::new(Mutex::new(Vec::new())),
            peer: Mutex::new(None),
            task: Mutex::new(None),
        });
        Self { shared, session }
    }

    fn result(payload: JsonMap, is_error: bool) -> CallToolResult {
        if is_error {
            CallToolResult::structured_error(Value::Object(payload))
        } else {
            CallToolResult::structured(Value::Object(payload))
        }
    }

    fn error_payload(error: &BitwigError) -> JsonMap {
        let mut payload = JsonMap::new();
        payload.insert("ok".into(), Value::Bool(false));
        payload.insert("error".into(), error.to_json());
        payload
    }

    /// Runs one tool by name with validated arguments; used by `call_tool`.
    pub async fn run_tool(
        &self,
        name: &str,
        arguments: JsonMap,
        peer: Option<Peer<RoleServer>>,
        parent: Option<&tokio_util::sync::CancellationToken>,
    ) -> Option<CallToolResult> {
        let tool = self.shared.registry.get(name)?.clone();
        let started = Instant::now();
        let request_id = uuid::Uuid::new_v4().to_string();
        if let Err(problem) = validate(&tool.input, &Value::Object(arguments.clone()), "") {
            let error = BitwigError::invalid_argument(format!("Input validation error: {problem}"));
            self.shared.logger.warn("tool call rejected", json!({ "requestId": request_id, "tool": name, "status": "error", "errorCode": error.code.as_str() }));
            return Some(Self::result(Self::error_payload(&error), true));
        }
        if let Some(peer) = peer {
            *self.session.peer.lock().expect("peer lock") = Some(peer);
        }
        let session = if self.shared.is_stateless() {
            None
        } else {
            Some(self.session.clone() as Arc<dyn SessionEvents>)
        };
        let mut ctx = self.shared.context(session);
        if let Some(parent) = parent {
            ctx.cancel = parent.child_token();
        }
        ctx.request_id = request_id.clone();
        let cancel = ctx.cancel.clone();
        let budget_ms = if tool.kind == ToolKind::Write {
            self.shared.timeout_ms * 3 + self.shared.readback_timeout_ms
        } else {
            self.shared.timeout_ms * 2
        };
        let outcome = tokio::select! {
            result = (tool.handler)(Args(arguments), ctx) => result,
            _ = tokio::time::sleep(Duration::from_millis(budget_ms)) => {
                cancel.cancel();
                Err(BitwigError::new(ErrorCode::BitwigTimeout, format!("{name} did not finish within its time budget of {budget_ms} ms")))
            }
        };
        let duration = started.elapsed().as_millis() as u64;
        Some(match outcome {
            Ok(payload) => {
                self.shared.logger.info("tool call", json!({ "requestId": request_id, "tool": name, "durationMs": duration, "status": "ok" }));
                Self::result(payload, false)
            }
            Err(mut error) => {
                if cancel.is_cancelled() && error.code == ErrorCode::BitwigInternalError {
                    error.code = ErrorCode::BitwigTimeout;
                }
                self.shared.logger.warn(
                    "tool call failed",
                    json!({ "requestId": request_id, "tool": name, "durationMs": duration, "status": "error", "errorCode": error.code.as_str() }),
                );
                Self::result(Self::error_payload(&error), true)
            }
        })
    }

    fn read_resource_json(&self, uri: &str) -> Option<Value> {
        match uri {
            RESOURCE_MATRIX => {
                let rows = self.shared.registry.capability_matrix();
                Some(
                    json!({ "generatedFrom": "runtime tool registry", "toolCount": self.shared.registry.count(), "rowCount": rows.len(), "rows": rows }),
                )
            }
            RESOURCE_STATUS => {
                let ctx = self.shared.context(None);
                let mut status = status_json(&ctx);
                status.insert("sessions".into(), json!(self.shared.session_count()));
                Some(Value::Object(status))
            }
            RESOURCE_EVENTS => Some(
                json!({ "events": self.shared.adapter.events(None, 500).into_iter().rev().take(100).rev().collect::<Vec<_>>() }),
            ),
            _ => None,
        }
    }
}

impl ServerHandler for BitwigServer {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().enable_logging().enable_resources().build())
            .with_server_info(Implementation::new("bitwig-mcp-rs", self.shared.server.version.clone()))
            .with_instructions(
                "Controls Bitwig Studio through the bitwig-mcp-ts controller extension. Writes only act on projects whose name matches \
                 BITWIG_MCP_WRITE_PROJECT_PATTERN and are always confirmed by an independent readback. Start with bitwig_status. \
                 Resources: bitwig://status, bitwig://capability-matrix, bitwig://events/recent.",
            )
    }

    async fn list_tools(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListToolsResult, McpError> {
        Ok(ListToolsResult::with_all_items(self.shared.tools.clone()))
    }

    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, McpError> {
        let name = request.name.to_string();
        let arguments = request.arguments.unwrap_or_default();
        match self
            .run_tool(
                &name,
                arguments,
                Some(context.peer.clone()),
                Some(&context.ct),
            )
            .await
        {
            Some(result) => Ok(result.into()),
            None => Err(McpError::invalid_params(
                format!("Tool {name} not found"),
                None,
            )),
        }
    }

    async fn list_resources(
        &self,
        _request: Option<PaginatedRequestParams>,
        _context: RequestContext<RoleServer>,
    ) -> Result<ListResourcesResult, McpError> {
        let resources = vec![
            Resource::new(RESOURCE_STATUS, "status")
                .with_title("Server, bridge and Bitwig status")
                .with_description("Same body as bitwig_status: MCP server, TCP bridge and Bitwig readiness, last error, sessions.")
                .with_mime_type("application/json"),
            Resource::new(RESOURCE_MATRIX, "capability-matrix")
                .with_title("Capability matrix")
                .with_description("Runtime capability matrix of every tool plus the catalog entries that are not implemented and why.")
                .with_mime_type("application/json"),
            Resource::new(RESOURCE_EVENTS, "recent-events")
                .with_title("Recent Bitwig events")
                .with_description("The last 100 buffered events from the extension and the bridge, oldest first.")
                .with_mime_type("application/json"),
        ];
        Ok(ListResourcesResult::with_all_items(resources))
    }

    async fn read_resource(
        &self,
        request: ReadResourceRequestParams,
        _context: RequestContext<RoleServer>,
    ) -> Result<ReadResourceResponse, McpError> {
        match self.read_resource_json(&request.uri) {
            Some(body) => Ok(ReadResourceResult::new(vec![
                ResourceContents::text(body.to_string(), request.uri.clone())
                    .with_mime_type("application/json"),
            ])
            .into()),
            None => Err(McpError::resource_not_found(
                format!("Unknown resource {}", request.uri),
                None,
            )),
        }
    }

    async fn set_level(
        &self,
        _request: SetLevelRequestParams,
        _context: RequestContext<RoleServer>,
    ) -> Result<(), McpError> {
        Ok(())
    }
}
