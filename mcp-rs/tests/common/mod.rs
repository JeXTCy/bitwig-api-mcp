//! Shared test harness: start the real HTTP server on a free port, connect the real rmcp client,
//! or call tools directly through the MCP handler (no HTTP).
#![allow(dead_code)]
#![allow(deprecated)]

pub mod mock;

use bitwig_mcp_rs::adapter::BitwigAdapter;
use bitwig_mcp_rs::logger::Logger;
use bitwig_mcp_rs::server::http::{HttpConfig, RunningHttp, serve_http};
use bitwig_mcp_rs::server::mcp::{BitwigServer, Shared};
use bitwig_mcp_rs::tools::Registry;
use bitwig_mcp_rs::util::to_map;
use regex::Regex;
use rmcp::model::{CallToolRequestParams, LoggingMessageNotificationParam};
use rmcp::service::{NotificationContext, RunningService};
use rmcp::transport::StreamableHttpClientTransport;
use rmcp::transport::streamable_http_client::StreamableHttpClientTransportConfig;
use rmcp::{ClientHandler, RoleClient, ServiceExt};
use serde_json::Value;
use std::sync::Arc;
use tokio::sync::mpsc;
use tokio_util::sync::CancellationToken;

pub const INIT: &str = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"raw","version":"1"}}}"#;

#[derive(Clone, Default)]
pub struct StartOpts {
    pub json_response: bool,
    pub auth_token: Option<String>,
    pub timeout_ms: Option<u64>,
}

pub struct TestServer {
    pub base: String,
    pub url: String,
    pub shared: Arc<Shared>,
    running: Option<RunningHttp>,
}

impl TestServer {
    pub async fn stop(mut self) {
        if let Some(running) = self.running.take() {
            running.shutdown().await;
        }
    }
}

pub fn shared(adapter: Arc<dyn BitwigAdapter>, timeout_ms: u64) -> Arc<Shared> {
    Shared::new(
        adapter,
        Arc::new(Registry::with_all_tools()),
        Logger::silent(),
        timeout_ms,
        400,
        Regex::new("^MCP TEST").unwrap(),
        "test",
    )
}

pub async fn start(adapter: Arc<dyn BitwigAdapter>, opts: StartOpts) -> TestServer {
    let shared = shared(adapter, opts.timeout_ms.unwrap_or(1000));
    let config = HttpConfig {
        host: "127.0.0.1".into(),
        port: 0,
        auth_token: opts.auth_token,
        json_response: opts.json_response,
    };
    let running = serve_http(config, shared.clone(), CancellationToken::new())
        .await
        .expect("listen");
    let base = format!("http://127.0.0.1:{}", running.addr.port());
    TestServer {
        url: format!("{base}/mcp"),
        base,
        shared,
        running: Some(running),
    }
}

/// Client handler that forwards every notifications/message payload to a channel.
#[derive(Clone)]
pub struct TestClient {
    pub tx: mpsc::UnboundedSender<LoggingMessageNotificationParam>,
}

impl ClientHandler for TestClient {
    async fn on_logging_message(
        &self,
        params: LoggingMessageNotificationParam,
        _context: NotificationContext<RoleClient>,
    ) {
        let _ = self.tx.send(params);
    }
}

pub type Client = RunningService<RoleClient, TestClient>;

pub async fn connect_with(
    url: &str,
    token: Option<&str>,
) -> (
    Client,
    mpsc::UnboundedReceiver<LoggingMessageNotificationParam>,
) {
    let mut config = StreamableHttpClientTransportConfig::with_uri(url.to_string());
    if let Some(token) = token {
        config = config.auth_header(token.to_string());
    }
    let transport = StreamableHttpClientTransport::from_config(config);
    let (tx, rx) = mpsc::unbounded_channel();
    let client = TestClient { tx }
        .serve(transport)
        .await
        .expect("client connects");
    (client, rx)
}

pub async fn connect(url: &str) -> Client {
    connect_with(url, None).await.0
}

/// Calls a tool over MCP; returns (isError, structuredContent).
pub async fn call(client: &Client, name: &str, args: Value) -> (bool, Value) {
    let result = client
        .call_tool(CallToolRequestParams::new(name.to_string()).with_arguments(to_map(args)))
        .await
        .expect("tools/call");
    (
        result.is_error == Some(true),
        result.structured_content.unwrap_or(Value::Null),
    )
}

/// Calls a tool through the MCP handler without HTTP (fast path for tool-group tests).
pub async fn run(adapter: Arc<dyn BitwigAdapter>, name: &str, args: Value) -> (bool, Value) {
    let server = BitwigServer::new(shared(adapter, 1000));
    let result = server
        .run_tool(name, to_map(args), None, None)
        .await
        .unwrap_or_else(|| panic!("unknown tool {name}"));
    (
        result.is_error == Some(true),
        result.structured_content.unwrap_or(Value::Null),
    )
}

/// Error code of a failed call body.
pub fn code(body: &Value) -> &str {
    body["error"]["code"].as_str().unwrap_or("")
}
