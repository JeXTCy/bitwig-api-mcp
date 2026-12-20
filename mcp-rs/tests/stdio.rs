//! The real binary over stdio: initialize, tools/list, a status call and a resource read, with Bitwig absent.
use serde_json::{Value, json};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::Command;

async fn send(stdin: &mut tokio::process::ChildStdin, message: Value) {
    stdin
        .write_all(format!("{message}\n").as_bytes())
        .await
        .unwrap();
    stdin.flush().await.unwrap();
}

async fn reply(
    lines: &mut tokio::io::Lines<BufReader<tokio::process::ChildStdout>>,
    id: i64,
) -> Value {
    loop {
        let line = tokio::time::timeout(Duration::from_secs(10), lines.next_line())
            .await
            .expect("answer in time")
            .unwrap()
            .expect("stdout open");
        let message: Value = serde_json::from_str(&line).expect("stdout carries only JSON-RPC");
        if message["id"] == id {
            return message;
        }
    }
}

#[tokio::test]
async fn stdio_transport_serves_tools_and_resources() {
    let closed = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = closed.local_addr().unwrap().port();
    drop(closed);
    let mut child = Command::new(env!("CARGO_BIN_EXE_bitwig-mcp-rs"))
        .arg("--stdio")
        .env("BITWIG_BRIDGE_PORT", port.to_string())
        .env("BITWIG_MCP_LOG_LEVEL", "error")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();

    send(&mut stdin, json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"stdio-test","version":"1"}}})).await;
    let init = reply(&mut lines, 1).await;
    assert_eq!(init["result"]["serverInfo"]["name"], "bitwig-mcp-rs");
    assert!(init["result"]["capabilities"]["resources"].is_object());
    send(
        &mut stdin,
        json!({"jsonrpc":"2.0","method":"notifications/initialized"}),
    )
    .await;

    send(
        &mut stdin,
        json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}),
    )
    .await;
    let tools = reply(&mut lines, 2).await;
    assert!(
        tools["result"]["tools"]
            .as_array()
            .unwrap()
            .iter()
            .any(|t| t["name"] == "bitwig_status")
    );

    send(&mut stdin, json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"bitwig_status","arguments":{}}})).await;
    let status = reply(&mut lines, 3).await;
    assert_eq!(status["result"]["structuredContent"]["ok"], true);
    assert_eq!(
        status["result"]["structuredContent"]["bitwig"]["connected"],
        false
    );

    send(&mut stdin, json!({"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"bitwig_transport_get","arguments":{}}})).await;
    let offline = reply(&mut lines, 4).await;
    assert_eq!(offline["result"]["isError"], true);
    assert_eq!(
        offline["result"]["structuredContent"]["error"]["code"],
        "BITWIG_NOT_CONNECTED"
    );

    send(&mut stdin, json!({"jsonrpc":"2.0","id":5,"method":"resources/read","params":{"uri":"bitwig://status"}})).await;
    let resource = reply(&mut lines, 5).await;
    let text = resource["result"]["contents"][0]["text"].as_str().unwrap();
    assert!(serde_json::from_str::<Value>(text).unwrap()["bridge"].is_object());

    drop(stdin);
    let _ = tokio::time::timeout(Duration::from_secs(5), child.wait()).await;
}
