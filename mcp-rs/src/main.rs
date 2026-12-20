//! Entry point: `bitwig-mcp-rs` serves Streamable HTTP on 127.0.0.1:61169 (default) or MCP over stdio (`--stdio`).
use bitwig_mcp_rs::SERVER_VERSION;
use bitwig_mcp_rs::bridge::{BridgeOptions, TcpBridge};
use bitwig_mcp_rs::config::{ServerConfig, TransportMode};
use bitwig_mcp_rs::logger::Logger;
use bitwig_mcp_rs::server::http::{HttpConfig, serve_http};
use bitwig_mcp_rs::server::mcp::{BitwigServer, Shared};
use bitwig_mcp_rs::tools::Registry;
use rmcp::ServiceExt;
use serde_json::json;
use std::sync::Arc;
use tokio_util::sync::CancellationToken;

fn usage() -> &'static str {
    "bitwig-mcp-rs [--stdio] [--list-tools] [--help]\n\
     Without flags: MCP Streamable HTTP on BITWIG_MCP_HOST:BITWIG_MCP_PORT (default 127.0.0.1:61169), endpoint /mcp,\n\
     diagnostics on /health, /status, /capabilities. --stdio (or BITWIG_MCP_TRANSPORT=stdio): MCP over stdin/stdout.\n\
     --list-tools prints the tool table (Markdown) and exits.\n\
     Other variables: BITWIG_BRIDGE_HOST/PORT, BITWIG_MCP_TIMEOUT_MS, BITWIG_MCP_READBACK_TIMEOUT_MS, BITWIG_MCP_LOG_LEVEL,\n\
     BITWIG_MCP_JSON_RESPONSE, BITWIG_MCP_WRITE_PROJECT_PATTERN, BITWIG_MCP_AUTH_TOKEN."
}

/// Markdown table of every registered tool (used for the README).
fn tool_table() -> String {
    let registry = Registry::with_all_tools();
    let mut out = format!(
        "## Tools ({})\n\n| Tool | Area | Kind | Readback |\n|---|---|---|---|\n",
        registry.count()
    );
    for tool in registry.tools() {
        let kind = if tool.destructive {
            format!("{}, destructive", tool.kind.as_str())
        } else {
            tool.kind.as_str().to_string()
        };
        let readback = if tool.capability.readback {
            "yes"
        } else {
            "–"
        };
        out.push_str(&format!(
            "| `{}` | {} | {} | {} |\n",
            tool.name, tool.capability.area, kind, readback
        ));
    }
    out
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--help" || a == "-h") {
        println!("{}", usage());
        return;
    }
    if args.iter().any(|a| a == "--list-tools") {
        print!("{}", tool_table());
        return;
    }
    if let Some(unknown) = args.iter().find(|a| *a != "--stdio") {
        eprintln!("unknown argument {unknown}\n{}", usage());
        std::process::exit(2);
    }
    let config = match ServerConfig::from_env(args.iter().any(|a| a == "--stdio")) {
        Ok(config) => config,
        Err(message) => {
            eprintln!(
                "{}",
                json!({ "level": "error", "message": "startup failed", "detail": message })
            );
            std::process::exit(1);
        }
    };
    if let Err(message) = run(config).await {
        eprintln!(
            "{}",
            json!({ "level": "error", "message": "server failed", "detail": message })
        );
        std::process::exit(1);
    }
}

async fn run(config: ServerConfig) -> Result<(), String> {
    let logger = Logger::new(config.log_level);
    let registry = Arc::new(Registry::with_all_tools());
    // Production always uses the live bridge. There is no mock fallback.
    let mut bridge_options = BridgeOptions::new(config.bridge_host.clone(), config.bridge_port);
    bridge_options.port_range = config.bridge_port_range;
    let bridge = TcpBridge::new(bridge_options, logger.clone());
    bridge.start();
    let shared = Shared::new(
        Arc::new(bridge.clone()),
        registry.clone(),
        logger.clone(),
        config.timeout_ms,
        config.readback_timeout_ms,
        config.write_project_pattern.clone(),
        SERVER_VERSION,
    );
    let bridge_endpoint = format!(
        "{}:{}-{}",
        config.bridge_host,
        config.bridge_port,
        u32::from(config.bridge_port) + u32::from(config.bridge_port_range) - 1
    );
    match config.transport {
        TransportMode::Stdio => {
            logger.info(
                "bitwig-mcp-rs on stdio",
                json!({ "bridge": bridge_endpoint, "toolCount": registry.count() }),
            );
            let service = BitwigServer::new(shared)
                .serve(rmcp::transport::stdio())
                .await
                .map_err(|e| e.to_string())?;
            let _ = service.waiting().await;
        }
        TransportMode::Http => {
            let cancel = CancellationToken::new();
            let http = HttpConfig {
                host: config.host.clone(),
                port: config.port,
                auth_token: config.auth_token.clone(),
                json_response: config.json_response,
            };
            let running = serve_http(http, shared, cancel.clone())
                .await
                .map_err(|e| format!("cannot listen on {}:{}: {e}", config.host, config.port))?;
            logger.info(
                "bitwig-mcp-rs listening",
                json!({
                    "endpoint": format!("http://{}/mcp", running.addr),
                    "bridge": bridge_endpoint,
                    "toolCount": registry.count(),
                    "auth": if config.auth_token.is_some() { "bearer" } else { "none" },
                }),
            );
            let _ = tokio::signal::ctrl_c().await;
            logger.info("shutting down", json!({ "signal": "ctrl_c" }));
            running.shutdown().await;
        }
    }
    bridge.stop().await;
    Ok(())
}
