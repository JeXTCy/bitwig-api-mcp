//! HTTP front end. Endpoints:
//!   POST/GET/DELETE /mcp  – MCP Streamable HTTP (rmcp transport, session per Mcp-Session-Id)
//!   GET /health, /status, /capabilities – local diagnostics, separate from MCP
//! The internal Bitwig bridge (NDJSON over TCP) is never exposed here.
use super::mcp::{BitwigServer, Shared};
use axum::Router;
use axum::body::to_bytes;
use axum::extract::{Request, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use rmcp::transport::streamable_http_server::session::local::LocalSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};
use serde_json::{Value, json};
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;

pub const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;
const LOCAL_HOSTS: [&str; 3] = ["127.0.0.1", "localhost", "[::1]"];

#[derive(Clone)]
pub struct HttpConfig {
    pub host: String,
    pub port: u16,
    pub auth_token: Option<String>,
    pub json_response: bool,
}

#[derive(Clone)]
struct AppState {
    shared: Arc<Shared>,
    names: Arc<Vec<String>>,
    port: u16,
    token: Option<Arc<String>>,
    json_response: bool,
}

pub struct RunningHttp {
    pub addr: SocketAddr,
    pub cancel: CancellationToken,
    pub handle: JoinHandle<()>,
}

impl RunningHttp {
    pub async fn shutdown(self) {
        self.cancel.cancel();
        let _ = self.handle.await;
    }
}

fn json_response(status: StatusCode, body: Value) -> Response {
    let mut response = (status, axum::Json(body)).into_response();
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

fn json_rpc_error(status: StatusCode, code: i64, mcp_code: &str, message: &str) -> Response {
    json_response(
        status,
        json!({ "jsonrpc": "2.0", "error": { "code": code, "message": message, "data": { "code": mcp_code } }, "id": null }),
    )
}

/// Constant-time comparison of the bearer token.
fn token_matches(expected: &str, header: Option<&HeaderValue>) -> bool {
    let Some(given) = header
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
    else {
        return false;
    };
    let (a, b) = (given.as_bytes(), expected.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn host_allowed(state: &AppState, request: &Request) -> bool {
    let Some(host) = request
        .headers()
        .get(header::HOST)
        .and_then(|h| h.to_str().ok())
    else {
        return false;
    };
    let host = host.to_ascii_lowercase();
    let with_port = |name: &String| format!("{name}:{}", state.port);
    state
        .names
        .iter()
        .any(|name| host == *name || host == with_port(name))
}

/// Browsers send Origin; only local origins may talk to the server (DNS-rebinding / CORS protection).
fn origin_allowed(request: &Request) -> bool {
    let Some(origin) = request.headers().get(header::ORIGIN) else {
        return true;
    };
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    let rest = origin.split_once("://").map(|(_, r)| r).unwrap_or("");
    let authority = rest.split('/').next().unwrap_or("");
    let hostname = if authority.starts_with('[') {
        authority
            .split(']')
            .next()
            .map(|h| format!("{h}]"))
            .unwrap_or_default()
    } else {
        authority.split(':').next().unwrap_or("").to_string()
    };
    LOCAL_HOSTS.contains(&hostname.to_ascii_lowercase().as_str())
}

async fn guard(State(state): State<AppState>, request: Request, next: Next) -> Response {
    if !host_allowed(&state, &request) || !origin_allowed(&request) {
        return json_rpc_error(
            StatusCode::FORBIDDEN,
            -32000,
            "MCP_INVALID_REQUEST",
            "Host or Origin not allowed (server is local-only)",
        );
    }
    if let Some(token) = &state.token
        && !token_matches(token, request.headers().get(header::AUTHORIZATION))
    {
        let mut response = json_response(
            StatusCode::UNAUTHORIZED,
            json!({ "error": { "code": "BITWIG_PERMISSION_DENIED", "message": "Missing or invalid bearer token" } }),
        );
        response
            .headers_mut()
            .insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
        return response;
    }
    let is_mcp = request.uri().path() == "/mcp";
    let response = next.run(request).await;
    if is_mcp {
        normalize_mcp_error(response).await
    } else {
        response
    }
}

/// rmcp answers transport errors (unknown session, bad JSON, ...) with plain text; turn them into JSON-RPC errors with an MCP code.
async fn normalize_mcp_error(response: Response) -> Response {
    let status = response.status();
    if !(status.is_client_error() || status.is_server_error()) {
        return response;
    }
    let content_type = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_string();
    if content_type.starts_with("application/json") || content_type.starts_with("text/event-stream")
    {
        return response;
    }
    let (parts, body) = response.into_parts();
    let text = to_bytes(body, 64 * 1024)
        .await
        .map(|b| String::from_utf8_lossy(&b).trim().to_string())
        .unwrap_or_default();
    let message = if text.is_empty() {
        status.canonical_reason().unwrap_or("error").to_string()
    } else {
        text.chars().take(300).collect()
    };
    let (code, mcp_code) = match status {
        StatusCode::NOT_FOUND => (-32001, "MCP_SESSION_ERROR"),
        StatusCode::BAD_REQUEST if message.to_ascii_lowercase().contains("session") => {
            (-32000, "MCP_SESSION_ERROR")
        }
        StatusCode::BAD_REQUEST
        | StatusCode::PAYLOAD_TOO_LARGE
        | StatusCode::UNSUPPORTED_MEDIA_TYPE
        | StatusCode::NOT_ACCEPTABLE => (-32700, "MCP_INVALID_REQUEST"),
        _ => (-32603, "BITWIG_INTERNAL_ERROR"),
    };
    let mut normalized = json_rpc_error(status, code, mcp_code, &message);
    for (name, value) in parts.headers.iter() {
        if name == header::ALLOW || name.as_str().eq_ignore_ascii_case("mcp-session-id") {
            normalized.headers_mut().insert(name.clone(), value.clone());
        }
    }
    normalized
}

fn status_body(state: &AppState) -> Value {
    let shared = &state.shared;
    let status = shared.adapter.status();
    let events = shared.adapter.events(None, 500);
    let recent: Vec<_> = events
        .iter()
        .skip(events.len().saturating_sub(20))
        .collect();
    let mut server = shared.server.json();
    if let Value::Object(map) = &mut server {
        map.insert("sessions".into(), json!(shared.session_count()));
        map.insert(
            "auth".into(),
            json!(if state.token.is_some() {
                "bearer"
            } else {
                "none"
            }),
        );
        map.insert("jsonResponse".into(), json!(state.json_response));
        map.insert("transport".into(), json!("http"));
    }
    let mut bitwig = serde_json::to_value(&status.host).unwrap_or_else(|_| json!({}));
    if let Value::Object(map) = &mut bitwig {
        map.shift_insert(0, "connected".into(), json!(status.bitwig_ready));
    }
    json!({
        "server": server,
        "bridge": { "state": status.state, "connected": status.bridge_connected, "endpoint": status.bridge_endpoint, "adapter": status.adapter },
        "bitwig": bitwig,
        "toolCount": shared.registry.count(),
        "lastSuccessfulRequestAt": status.last_successful_request_at,
        "lastError": status.last_error,
        "msSinceLastHeartbeat": status.ms_since_last_heartbeat,
        "recentEvents": recent,
    })
}

async fn health(State(state): State<AppState>) -> Response {
    let status = state.shared.adapter.status();
    json_response(
        StatusCode::OK,
        json!({ "ok": true, "server": "running", "bridge": status.state, "bitwigConnected": status.bitwig_ready, "toolCount": state.shared.registry.count() }),
    )
}

async fn status(State(state): State<AppState>) -> Response {
    json_response(StatusCode::OK, status_body(&state))
}

async fn capabilities(State(state): State<AppState>) -> Response {
    json_response(StatusCode::OK, state.shared.capabilities_json())
}

async fn not_found() -> Response {
    json_response(
        StatusCode::NOT_FOUND,
        json!({ "error": { "code": "MCP_INVALID_REQUEST", "message": "Not found. MCP endpoint is /mcp" } }),
    )
}

/// Binds the listener (port 0 picks a free port) and serves until `cancel` fires.
pub async fn serve_http(
    config: HttpConfig,
    shared: Arc<Shared>,
    cancel: CancellationToken,
) -> std::io::Result<RunningHttp> {
    let listener = TcpListener::bind((config.host.as_str(), config.port)).await?;
    let addr = listener.local_addr()?;
    let mut names: Vec<String> = LOCAL_HOSTS.iter().map(|s| s.to_string()).collect();
    let configured = config.host.to_ascii_lowercase();
    if !names.contains(&configured) {
        names.push(configured);
    }

    let mut mcp_config = StreamableHttpServerConfig::default();
    // rmcp answers with application/json only without sessions; JSON mode is therefore stateless (no event notifications).
    mcp_config.json_response = config.json_response;
    mcp_config.legacy_session_mode = !config.json_response;
    shared.set_stateless(config.json_response);
    mcp_config.max_request_body_bytes = MAX_BODY_BYTES;
    mcp_config.cancellation_token = cancel.child_token();
    let mut allowed: Vec<String> = vec!["localhost".into(), "127.0.0.1".into(), "::1".into()];
    if !allowed.contains(&config.host) {
        allowed.push(config.host.clone());
    }
    mcp_config.allowed_hosts = allowed;

    let factory_shared = shared.clone();
    let service = StreamableHttpService::new(
        move || Ok(BitwigServer::new(factory_shared.clone())),
        Arc::new(LocalSessionManager::default()),
        mcp_config,
    );

    let state = AppState {
        shared,
        names: Arc::new(names),
        port: addr.port(),
        token: config.auth_token.map(Arc::new),
        json_response: config.json_response,
    };
    let router = Router::new()
        .route("/health", get(health))
        .route("/status", get(status))
        .route("/capabilities", get(capabilities))
        .route_service("/mcp", service)
        .fallback(not_found)
        .layer(middleware::from_fn_with_state(state.clone(), guard))
        .with_state(state);

    let shutdown = cancel.clone();
    let handle = tokio::spawn(async move {
        let _ = axum::serve(listener, router.into_make_service())
            .with_graceful_shutdown(async move { shutdown.cancelled_owned().await })
            .await;
    });
    Ok(RunningHttp {
        addr,
        cancel,
        handle,
    })
}
