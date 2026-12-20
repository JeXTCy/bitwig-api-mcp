//! Integration tests against the real HTTP server and the real rmcp client (Streamable HTTP).
//! Bitwig is replaced by the mock adapter or by the live bridge pointed at a closed port.
#![allow(deprecated)]

mod common;

use bitwig_mcp_rs::adapter::BitwigAdapter;
use bitwig_mcp_rs::bridge::{BridgeOptions, TcpBridge};
use bitwig_mcp_rs::logger::Logger;
use bitwig_mcp_rs::tools::Registry;
use common::mock::{MockAdapter, MockOptions};
use common::{INIT, StartOpts, call, code, connect, connect_with, start};
use rmcp::model::ReadResourceRequestParams;
use serde_json::{Value, json};
use std::sync::Arc;
use std::time::Duration;

const ACCEPT: &str = "application/json, text/event-stream";

fn http() -> reqwest::Client {
    reqwest::Client::new()
}

#[tokio::test]
async fn diagnostics_endpoints() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let health: Value = http()
        .get(format!("{}/health", server.base))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(health["ok"], true);
    assert_eq!(health["toolCount"], Registry::with_all_tools().count());
    let status: Value = http()
        .get(format!("{}/status", server.base))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(
        status.get("bridge").is_some()
            && status.get("bitwig").is_some()
            && status.get("server").is_some()
    );
    assert_eq!(status["server"]["auth"], "none");
    let caps: Value = http()
        .get(format!("{}/capabilities", server.base))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(
        caps["matrix"].as_array().unwrap().len(),
        caps["toolCount"].as_u64().unwrap() as usize
            + bitwig_mcp_rs::tools::registry::NOT_IMPLEMENTED.len()
    );
    let missing = http()
        .get(format!("{}/nope", server.base))
        .send()
        .await
        .unwrap();
    assert_eq!(missing.status(), 404);
    server.stop().await;
}

#[tokio::test]
async fn lists_all_tools_with_schemas_and_annotations() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let tools = client.list_all_tools().await.unwrap();
    let registry = Registry::with_all_tools();
    assert_eq!(tools.len(), registry.count());
    let tempo = tools.iter().find(|t| t.name == "bitwig_tempo_set").unwrap();
    assert!(
        tempo
            .description
            .as_deref()
            .unwrap()
            .contains("[kind=write; timeout 1000 ms]")
    );
    assert_eq!(
        tempo.annotations.as_ref().unwrap().read_only_hint,
        Some(false)
    );
    assert!(tempo.output_schema.is_some());
    let info = client.peer_info().unwrap();
    assert_eq!(info.server_info.as_ref().unwrap().name, "bitwig-mcp-rs");
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn write_with_readback_succeeds_and_reports_attempts() {
    let mock = MockAdapter::default_arc();
    let server = start(mock.clone(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (is_error, body) = call(&client, "bitwig_tempo_set", json!({ "bpm": 128 })).await;
    assert!(!is_error, "{body}");
    assert_eq!(body["readbackVerified"], true);
    assert_eq!(body["readback"]["tempoBpm"], 128.0);
    assert!(body["readbackAttempts"].as_u64().unwrap() >= 1);
    let (_, get) = call(&client, "bitwig_tempo_get", json!({})).await;
    assert_eq!(get["tempoBpm"], 128.0);
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn readback_mismatch_is_never_success() {
    let mock = MockAdapter::new(MockOptions {
        ignore_writes: true,
        ..Default::default()
    });
    let server = start(mock, StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (is_error, body) = call(&client, "bitwig_metronome_set", json!({ "enabled": true })).await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_READBACK_FAILED");
    assert_eq!(body["error"]["details"]["readbackVerified"], false);
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn writes_are_refused_outside_test_projects() {
    let mock = MockAdapter::new(MockOptions {
        project_name: Some("Fallout Theme".into()),
        ..Default::default()
    });
    let server = start(mock.clone(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (is_error, body) = call(&client, "bitwig_tempo_set", json!({ "bpm": 100 })).await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_PERMISSION_DENIED");
    assert!(
        !mock
            .methods_called()
            .contains(&"transport.setTempo".to_string())
    );
    // Reads still work.
    let (read_error, _) = call(&client, "bitwig_transport_get", json!({})).await;
    assert!(!read_error);
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn bitwig_offline_is_reported_honestly() {
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    drop(listener);
    let bridge = TcpBridge::new(BridgeOptions::new("127.0.0.1", port), Logger::silent());
    bridge.start();
    let server = start(
        Arc::new(bridge.clone()) as Arc<dyn BitwigAdapter>,
        StartOpts::default(),
    )
    .await;
    let client = connect(&server.url).await;
    let (status_error, status) = call(&client, "bitwig_status", json!({})).await;
    assert!(!status_error);
    assert_eq!(status["bitwig"]["connected"], false);
    let (is_error, body) = call(&client, "bitwig_transport_get", json!({})).await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_NOT_CONNECTED");
    client.cancel().await.unwrap();
    server.stop().await;
    bridge.stop().await;
}

#[tokio::test]
async fn hanging_host_call_times_out() {
    let mock = MockAdapter::new(MockOptions {
        hang_methods: vec!["transport.get".into()],
        ..Default::default()
    });
    let server = start(
        mock,
        StartOpts {
            timeout_ms: Some(200),
            ..Default::default()
        },
    )
    .await;
    let client = connect(&server.url).await;
    let (is_error, body) = call(&client, "bitwig_transport_get", json!({})).await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_TIMEOUT");
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn invalid_arguments_are_rejected_before_any_bridge_call() {
    let mock = MockAdapter::default_arc();
    let server = start(mock.clone(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let before = mock.call_count();
    let (e1, b1) = call(&client, "bitwig_tempo_set", json!({ "bpm": 1000 })).await;
    let (e2, _) = call(&client, "bitwig_tempo_set", json!({ "bpm": "fast" })).await;
    let (e3, _) = call(&client, "bitwig_tempo_set", json!({})).await;
    assert!(e1 && e2 && e3);
    assert_eq!(code(&b1), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(mock.call_count(), before);
    let unknown = client
        .call_tool(rmcp::model::CallToolRequestParams::new("bitwig_nope"))
        .await;
    assert!(unknown.is_err());
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn session_errors_and_bad_json() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let list = r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#;
    let unknown = http()
        .post(&server.url)
        .header("content-type", "application/json")
        .header("accept", ACCEPT)
        .header("mcp-session-id", "does-not-exist")
        .body(list)
        .send()
        .await
        .unwrap();
    assert_eq!(unknown.status(), 404);
    let body: Value = unknown.json().await.unwrap();
    assert_eq!(body["error"]["data"]["code"], "MCP_SESSION_ERROR");
    let missing = http()
        .post(&server.url)
        .header("content-type", "application/json")
        .header("accept", ACCEPT)
        .body(list)
        .send()
        .await
        .unwrap();
    assert!(
        missing.status().is_client_error(),
        "status {}",
        missing.status()
    );
    let bad = http()
        .post(&server.url)
        .header("content-type", "application/json")
        .header("accept", ACCEPT)
        .body("{")
        .send()
        .await
        .unwrap();
    assert!(bad.status().is_client_error());
    server.stop().await;
}

#[tokio::test]
async fn sse_by_default_and_json_when_configured() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let res = http()
        .post(&server.url)
        .header("content-type", "application/json")
        .header("accept", ACCEPT)
        .body(INIT)
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
    assert!(
        res.headers()["content-type"]
            .to_str()
            .unwrap()
            .contains("text/event-stream")
    );
    assert!(res.headers().get("mcp-session-id").is_some());
    let text = res.text().await.unwrap();
    assert!(text.contains("serverInfo"));
    server.stop().await;

    let json_server = start(
        MockAdapter::default_arc(),
        StartOpts {
            json_response: true,
            ..Default::default()
        },
    )
    .await;
    let res = http()
        .post(&json_server.url)
        .header("content-type", "application/json")
        .header("accept", ACCEPT)
        .body(INIT)
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
    assert!(
        res.headers()["content-type"]
            .to_str()
            .unwrap()
            .contains("application/json")
    );
    let body: Value = res.json().await.unwrap();
    assert_eq!(body["result"]["serverInfo"]["name"], "bitwig-mcp-rs");
    json_server.stop().await;
}

#[tokio::test]
async fn bearer_token_host_and_origin_checks() {
    let server = start(
        MockAdapter::default_arc(),
        StartOpts {
            auth_token: Some("s3cret-token".into()),
            ..Default::default()
        },
    )
    .await;
    let no_token = http()
        .get(format!("{}/health", server.base))
        .send()
        .await
        .unwrap();
    assert_eq!(no_token.status(), 401);
    let body = no_token.text().await.unwrap();
    assert!(!body.contains("s3cret-token"));
    let wrong = http()
        .get(format!("{}/health", server.base))
        .bearer_auth("nope")
        .send()
        .await
        .unwrap();
    assert_eq!(wrong.status(), 401);
    let ok = http()
        .get(format!("{}/health", server.base))
        .bearer_auth("s3cret-token")
        .send()
        .await
        .unwrap();
    assert_eq!(ok.status(), 200);
    let status: Value = http()
        .get(format!("{}/status", server.base))
        .bearer_auth("s3cret-token")
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(!status.to_string().contains("s3cret-token"));
    assert_eq!(status["server"]["auth"], "bearer");
    let (client, _) = connect_with(&server.url, Some("s3cret-token")).await;
    assert!(!client.list_all_tools().await.unwrap().is_empty());
    client.cancel().await.unwrap();

    let evil_host = http()
        .get(format!("{}/health", server.base))
        .bearer_auth("s3cret-token")
        .header("host", "evil.example")
        .send()
        .await
        .unwrap();
    assert_eq!(evil_host.status(), 403);
    let evil_origin = http()
        .get(format!("{}/health", server.base))
        .bearer_auth("s3cret-token")
        .header("origin", "https://evil.example")
        .send()
        .await
        .unwrap();
    assert_eq!(evil_origin.status(), 403);
    let local_origin = http()
        .get(format!("{}/health", server.base))
        .bearer_auth("s3cret-token")
        .header("origin", "http://localhost:3000")
        .send()
        .await
        .unwrap();
    assert_eq!(local_origin.status(), 200);
    server.stop().await;
}

#[tokio::test]
async fn resources_status_matrix_and_events() {
    let mock = MockAdapter::default_arc();
    let server = start(mock.clone(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let list = client.list_resources(None).await.unwrap();
    let uris: Vec<&str> = list.resources.iter().map(|r| r.uri.as_str()).collect();
    assert_eq!(
        uris,
        vec![
            "bitwig://status",
            "bitwig://capability-matrix",
            "bitwig://events/recent"
        ]
    );
    let read = |uri: &'static str| {
        let client = &client;
        async move {
            let result = client
                .read_resource(ReadResourceRequestParams::new(uri))
                .await
                .unwrap();
            let text = match &result.contents[0] {
                rmcp::model::ResourceContents::TextResourceContents { text, .. } => text.clone(),
                _ => panic!("expected text"),
            };
            serde_json::from_str::<Value>(&text).unwrap()
        }
    };
    let status = read("bitwig://status").await;
    assert_eq!(status["bitwig"]["connected"], true);
    let matrix = read("bitwig://capability-matrix").await;
    assert_eq!(matrix["toolCount"], Registry::with_all_tools().count());
    mock.emit("track.mute", json!({ "trackIndex": 0, "value": true }));
    let events = read("bitwig://events/recent").await;
    assert_eq!(events["events"][0]["event"], "track.mute");
    assert!(
        client
            .read_resource(ReadResourceRequestParams::new("bitwig://nope"))
            .await
            .is_err()
    );
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn sessions_are_counted() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let a = connect(&server.url).await;
    let b = connect(&server.url).await;
    assert!(server.shared.session_count() >= 2);
    a.cancel().await.unwrap();
    b.cancel().await.unwrap();
    tokio::time::sleep(Duration::from_millis(100)).await;
    server.stop().await;
}
