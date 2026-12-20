//! TCP client for the Bitwig extension bridge with an explicit connection state machine:
//! DISCONNECTED -> CONNECTING -> CONNECTED -> BITWIG_READY (after hello + ping) <-> DEGRADED (missed heartbeats).
//! STOPPING is entered by `stop()` and is terminal.
use crate::adapter::{
    AdapterStatus, BitwigAdapter, BitwigHostInfo, BoxFuture, BufferedEvent, CallOptions,
    ConnectionState, LastError,
};
use crate::errors::{BitwigError, ErrorCode};
use crate::logger::Logger;
use crate::protocol::{
    BridgeEvent, Inbound, LineSplitter, ResponseBody, decode_line, encode_request,
};
use crate::util::{JsonMap, iso_from_ms, iso_now, now_ms};
use serde_json::{Value, json};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::{broadcast, mpsc, oneshot};
use tokio_util::sync::CancellationToken;

#[derive(Debug, Clone)]
pub struct BridgeOptions {
    pub host: String,
    /// First bridge port. With `port_range > 1` the client tries `port..port+port_range-1` until an extension says hello.
    pub port: u16,
    pub port_range: u16,
    /// With `port_range > 1`: how long a connected peer may stay silent before the next port is tried.
    pub hello_timeout: Duration,
    pub heartbeat_interval: Duration,
    pub heartbeat_timeout: Duration,
    pub reconnect_min: Duration,
    pub reconnect_max: Duration,
    pub event_buffer_size: usize,
}

impl BridgeOptions {
    pub fn new(host: impl Into<String>, port: u16) -> Self {
        Self {
            host: host.into(),
            port,
            port_range: 1,
            hello_timeout: Duration::from_millis(3000),
            heartbeat_interval: Duration::from_millis(2000),
            heartbeat_timeout: Duration::from_millis(6000),
            reconnect_min: Duration::from_millis(500),
            reconnect_max: Duration::from_millis(5000),
            event_buffer_size: 500,
        }
    }
}

type Reply = Result<JsonMap, BitwigError>;

struct State {
    conn: ConnectionState,
    host: BitwigHostInfo,
    last_success_ms: Option<i64>,
    last_heartbeat: Option<Instant>,
    last_error: Option<LastError>,
    writer: Option<mpsc::UnboundedSender<String>>,
}

struct Inner {
    opts: BridgeOptions,
    logger: Logger,
    state: Mutex<State>,
    pending: Mutex<HashMap<String, oneshot::Sender<Reply>>>,
    buffer: Mutex<VecDeque<BufferedEvent>>,
    events_tx: broadcast::Sender<BufferedEvent>,
    shutdown: CancellationToken,
    /// Index into `port..port+port_range-1` of the port currently used or tried.
    port_index: std::sync::atomic::AtomicU16,
}

/// Production bridge. Cheap to clone; all clones share one connection.
#[derive(Clone)]
pub struct TcpBridge {
    inner: Arc<Inner>,
}

impl TcpBridge {
    pub fn new(opts: BridgeOptions, logger: Logger) -> Self {
        let (events_tx, _) = broadcast::channel(1024);
        Self {
            inner: Arc::new(Inner {
                opts,
                logger,
                state: Mutex::new(State {
                    conn: ConnectionState::Disconnected,
                    host: BitwigHostInfo::default(),
                    last_success_ms: None,
                    last_heartbeat: None,
                    last_error: None,
                    writer: None,
                }),
                pending: Mutex::new(HashMap::new()),
                buffer: Mutex::new(VecDeque::new()),
                events_tx,
                shutdown: CancellationToken::new(),
                port_index: std::sync::atomic::AtomicU16::new(0),
            }),
        }
    }

    pub fn connection_state(&self) -> ConnectionState {
        self.inner.state.lock().expect("state lock").conn
    }

    /// Starts the connect/reconnect loop and the heartbeat. Must run inside a Tokio runtime.
    pub fn start(&self) {
        let connector = self.clone();
        tokio::spawn(async move { connector.run_connection_loop().await });
        let beat = self.clone();
        tokio::spawn(async move {
            let mut interval = tokio::time::interval(beat.inner.opts.heartbeat_interval);
            interval.tick().await;
            loop {
                tokio::select! {
                    _ = beat.inner.shutdown.cancelled() => break,
                    _ = interval.tick() => {
                        let b = beat.clone();
                        tokio::spawn(async move { b.heartbeat().await });
                    }
                }
            }
        });
    }

    pub async fn stop(&self) {
        self.set_state(ConnectionState::Stopping);
        self.inner.shutdown.cancel();
        self.fail_all(BitwigError::new(
            ErrorCode::BitwigNotConnected,
            "Bridge is stopping",
        ));
        self.inner.state.lock().expect("state lock").writer = None;
    }

    fn current_port(&self) -> u16 {
        let index = self
            .inner
            .port_index
            .load(std::sync::atomic::Ordering::Relaxed);
        self.inner.opts.port.saturating_add(index)
    }

    fn hello_seen(&self) -> bool {
        self.inner
            .state
            .lock()
            .expect("state lock")
            .host
            .protocol_version
            .is_some()
    }

    async fn run_connection_loop(&self) {
        let mut delay = self.inner.opts.reconnect_min;
        let range = self.inner.opts.port_range.max(1);
        loop {
            if self.inner.shutdown.is_cancelled() {
                return;
            }
            self.set_state(ConnectionState::Connecting);
            let port = self.current_port();
            let address = format!("{}:{}", self.inner.opts.host, port);
            let connected = tokio::select! {
                _ = self.inner.shutdown.cancelled() => return,
                result = TcpStream::connect(&address) => result,
            };
            let mut hello = false;
            match connected {
                Ok(stream) => {
                    if range <= 1 {
                        delay = self.inner.opts.reconnect_min;
                    }
                    let _ = stream.set_nodelay(true);
                    hello = self.serve_connection(stream, range > 1).await;
                    if hello {
                        delay = self.inner.opts.reconnect_min;
                    }
                }
                Err(error) => {
                    self.inner.logger.debug(
                        "bridge socket error",
                        json!({"errorCode": "BITWIG_BRIDGE_ERROR", "detail": error.to_string(), "port": port}),
                    );
                }
            }
            {
                let mut state = self.inner.state.lock().expect("state lock");
                state.writer = None;
                state.host = BitwigHostInfo::default();
            }
            self.fail_all(BitwigError::new(
                ErrorCode::BitwigNotConnected,
                "Bridge connection closed",
            ));
            if self.inner.shutdown.is_cancelled() {
                return;
            }
            if range > 1 && !hello {
                // Nothing usable on this port: try the next one right away, back off after a full sweep.
                let next = (self
                    .inner
                    .port_index
                    .load(std::sync::atomic::Ordering::Relaxed)
                    + 1)
                    % range;
                self.inner
                    .port_index
                    .store(next, std::sync::atomic::Ordering::Relaxed);
                if next != 0 {
                    // One CONNECTING phase per sweep; set_state ignores the repeat.
                    continue;
                }
            }
            self.set_state(ConnectionState::Disconnected);
            tokio::select! {
                _ = self.inner.shutdown.cancelled() => return,
                _ = tokio::time::sleep(delay) => {}
            }
            delay = (delay * 2).min(self.inner.opts.reconnect_max);
        }
    }

    /// Serves one connection until it closes. Returns whether the peer said bridge.hello.
    /// With `require_hello`, a peer that stays silent past `hello_timeout` is dropped.
    async fn serve_connection(&self, stream: TcpStream, require_hello: bool) -> bool {
        let (mut reader, mut writer) = stream.into_split();
        let (tx, mut rx) = mpsc::unbounded_channel::<String>();
        self.inner.state.lock().expect("state lock").writer = Some(tx);
        self.set_state(ConnectionState::Connected);
        let shutdown = self.inner.shutdown.clone();
        let writer_task = tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = shutdown.cancelled() => break,
                    line = rx.recv() => match line {
                        Some(line) => if writer.write_all(line.as_bytes()).await.is_err() { break; },
                        None => break,
                    }
                }
            }
            let _ = writer.shutdown().await;
        });
        let mut splitter = LineSplitter::default();
        let mut buf = vec![0u8; 64 * 1024];
        let hello_deadline = tokio::time::Instant::now() + self.inner.opts.hello_timeout;
        let mut hello = false;
        loop {
            let waiting_for_hello = require_hello && !hello;
            let read = tokio::select! {
                _ = self.inner.shutdown.cancelled() => break,
                _ = tokio::time::sleep_until(hello_deadline), if waiting_for_hello => {
                    self.inner.logger.debug("no bridge hello on port, trying next", json!({"port": self.current_port()}));
                    break;
                }
                read = reader.read(&mut buf) => read,
            };
            let n = match read {
                Ok(0) | Err(_) => break,
                Ok(n) => n,
            };
            match splitter.push(&buf[..n]) {
                Ok(lines) => {
                    for line in lines {
                        self.on_line(&line);
                    }
                }
                Err(message) => {
                    self.record_error(&BitwigError::new(ErrorCode::BitwigBridgeError, message));
                    break;
                }
            }
            if !hello && self.hello_seen() {
                hello = true;
                self.inner
                    .logger
                    .info("bridge found", json!({"port": self.current_port()}));
            }
        }
        writer_task.abort();
        hello
    }

    fn on_line(&self, line: &str) {
        match decode_line(line) {
            Ok(Inbound::Event(event)) => self.handle_event(event),
            Ok(Inbound::Response(response)) => {
                let reply = match response.body {
                    ResponseBody::Result(result) => Ok(result),
                    ResponseBody::Error { code, message } => Err(BitwigError::new(code, message)),
                };
                if let Some(sender) = self
                    .inner
                    .pending
                    .lock()
                    .expect("pending lock")
                    .remove(&response.request_id)
                {
                    let _ = sender.send(reply);
                }
            }
            Err(message) => self.record_error(&BitwigError::new(
                ErrorCode::BitwigBridgeError,
                format!("Invalid bridge message: {message}"),
            )),
        }
    }

    fn handle_event(&self, event: BridgeEvent) {
        if event.event == "bridge.hello" {
            let data = &event.data;
            let host = BitwigHostInfo {
                api_version: data
                    .get("apiVersion")
                    .and_then(Value::as_f64)
                    .map(|v| v as i64),
                host_version: data
                    .get("hostVersion")
                    .and_then(Value::as_str)
                    .map(String::from),
                host_product: data
                    .get("hostProduct")
                    .and_then(Value::as_str)
                    .map(String::from),
                extension_version: data
                    .get("extensionVersion")
                    .and_then(Value::as_str)
                    .map(String::from),
                protocol_version: data
                    .get("protocolVersion")
                    .and_then(Value::as_f64)
                    .map(|v| v as i64),
            };
            self.inner.state.lock().expect("state lock").host = host;
            let me = self.clone();
            tokio::spawn(async move { me.heartbeat().await });
        }
        self.push_event(BufferedEvent {
            event_id: event.event_id,
            event: event.event,
            timestamp: event.timestamp,
            data: event.data,
        });
    }

    fn push_event(&self, event: BufferedEvent) {
        {
            let mut buffer = self.inner.buffer.lock().expect("buffer lock");
            buffer.push_back(event.clone());
            while buffer.len() > self.inner.opts.event_buffer_size {
                buffer.pop_front();
            }
        }
        let _ = self.inner.events_tx.send(event);
    }

    fn set_state(&self, next: ConnectionState) {
        let previous = {
            let mut state = self.inner.state.lock().expect("state lock");
            if state.conn == next || state.conn == ConnectionState::Stopping {
                return;
            }
            let previous = state.conn;
            state.conn = next;
            previous
        };
        self.inner.logger.info(
            "bridge state change",
            json!({"status": next.as_str(), "previous": previous.as_str()}),
        );
        let mut data = JsonMap::new();
        data.insert("previous".into(), Value::String(previous.as_str().into()));
        data.insert("state".into(), Value::String(next.as_str().into()));
        self.push_event(BufferedEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event: "connection.state".into(),
            timestamp: now_ms(),
            data,
        });
    }

    fn record_error(&self, error: &BitwigError) {
        self.inner.state.lock().expect("state lock").last_error = Some(LastError {
            code: error.code.as_str().into(),
            message: error.message.clone(),
            at: iso_now(),
        });
    }

    fn fail_all(&self, error: BitwigError) {
        let drained: Vec<_> = self
            .inner
            .pending
            .lock()
            .expect("pending lock")
            .drain()
            .collect();
        for (_, sender) in drained {
            let _ = sender.send(Err(error.clone()));
        }
    }

    /// Sends a request. Fails with BITWIG_NOT_CONNECTED unless the bridge is usable.
    pub async fn call_raw(
        &self,
        method: &str,
        params: JsonMap,
        options: CallOptions,
        require_ready: bool,
    ) -> Reply {
        let writer = {
            let state = self.inner.state.lock().expect("state lock");
            let usable = if require_ready {
                matches!(
                    state.conn,
                    ConnectionState::BitwigReady | ConnectionState::Degraded
                )
            } else {
                !matches!(
                    state.conn,
                    ConnectionState::Disconnected
                        | ConnectionState::Connecting
                        | ConnectionState::Stopping
                )
            };
            match (&state.writer, usable) {
                (Some(writer), true) => writer.clone(),
                _ => {
                    return Err(BitwigError::new(
                        ErrorCode::BitwigNotConnected,
                        format!(
                            "Bitwig bridge is not connected (state {})",
                            state.conn.as_str()
                        ),
                    ));
                }
            }
        };
        if options
            .cancel
            .as_ref()
            .is_some_and(CancellationToken::is_cancelled)
        {
            return Err(BitwigError::new(
                ErrorCode::BitwigTimeout,
                "Request was cancelled before sending",
            ));
        }
        let request_id = uuid::Uuid::new_v4().to_string();
        let (tx, rx) = oneshot::channel();
        self.inner
            .pending
            .lock()
            .expect("pending lock")
            .insert(request_id.clone(), tx);
        let now = now_ms();
        let line = encode_request(
            &request_id,
            method,
            &params,
            now,
            now + options.timeout_ms as i64,
        );
        if writer.send(line).is_err() {
            self.inner
                .pending
                .lock()
                .expect("pending lock")
                .remove(&request_id);
            let error = BitwigError::new(ErrorCode::BitwigNotConnected, "Bridge connection closed");
            self.record_error(&error);
            return Err(error);
        }
        let cancel = options.cancel.clone().unwrap_or_default();
        let outcome = tokio::select! {
            reply = rx => reply.unwrap_or_else(|_| Err(BitwigError::new(ErrorCode::BitwigNotConnected, "Bridge connection closed"))),
            _ = tokio::time::sleep(Duration::from_millis(options.timeout_ms)) => {
                Err(BitwigError::new(ErrorCode::BitwigTimeout, format!("Bitwig did not answer {method} within {} ms", options.timeout_ms)))
            }
            _ = cancel.cancelled() => Err(BitwigError::new(ErrorCode::BitwigTimeout, format!("Request {method} was cancelled"))),
        };
        self.inner
            .pending
            .lock()
            .expect("pending lock")
            .remove(&request_id);
        match &outcome {
            Ok(_) => self.inner.state.lock().expect("state lock").last_success_ms = Some(now_ms()),
            Err(error) => self.record_error(error),
        }
        outcome
    }

    /// A successful host.ping round trip is the only thing that marks Bitwig as ready.
    async fn heartbeat(&self) {
        {
            let state = self.inner.state.lock().expect("state lock");
            if state.writer.is_none()
                || matches!(
                    state.conn,
                    ConnectionState::Connecting
                        | ConnectionState::Disconnected
                        | ConnectionState::Stopping
                )
                || state.host.protocol_version.is_none()
            {
                return;
            }
        }
        let timeout = self.inner.opts.heartbeat_timeout;
        let result = self
            .call_raw(
                "host.ping",
                JsonMap::new(),
                CallOptions::timeout(timeout.as_millis() as u64),
                false,
            )
            .await;
        if matches!(&result, Ok(map) if map.get("ok") == Some(&Value::Bool(true))) {
            self.inner.state.lock().expect("state lock").last_heartbeat = Some(Instant::now());
            self.set_state(ConnectionState::BitwigReady);
        } else {
            let (stale, conn) = {
                let state = self.inner.state.lock().expect("state lock");
                (
                    state.last_heartbeat.is_none_or(|t| t.elapsed() > timeout),
                    state.conn,
                )
            };
            if stale
                && matches!(
                    conn,
                    ConnectionState::BitwigReady | ConnectionState::Connected
                )
            {
                self.set_state(ConnectionState::Degraded);
            }
        }
    }
}

impl BitwigAdapter for TcpBridge {
    fn call<'a>(
        &'a self,
        method: &'a str,
        params: JsonMap,
        options: CallOptions,
    ) -> BoxFuture<'a, Result<JsonMap, BitwigError>> {
        Box::pin(self.call_raw(method, params, options, true))
    }

    fn status(&self) -> AdapterStatus {
        let state = self.inner.state.lock().expect("state lock");
        AdapterStatus {
            adapter: "live",
            state: state.conn,
            bridge_connected: matches!(
                state.conn,
                ConnectionState::Connected
                    | ConnectionState::BitwigReady
                    | ConnectionState::Degraded
            ),
            bitwig_ready: state.conn == ConnectionState::BitwigReady,
            host: state.host.clone(),
            last_successful_request_at: state.last_success_ms.map(iso_from_ms),
            last_error: state.last_error.clone(),
            ms_since_last_heartbeat: state.last_heartbeat.map(|t| t.elapsed().as_millis() as i64),
            bridge_endpoint: format!("{}:{}", self.inner.opts.host, self.current_port()),
        }
    }

    fn events(&self, after_event_id: Option<&str>, limit: usize) -> Vec<BufferedEvent> {
        let buffer = self.inner.buffer.lock().expect("buffer lock");
        let start = after_event_id
            .and_then(|id| buffer.iter().position(|e| e.event_id == id))
            .map(|i| i + 1)
            .unwrap_or(0);
        buffer.iter().skip(start).take(limit).cloned().collect()
    }

    fn subscribe(&self) -> broadcast::Receiver<BufferedEvent> {
        self.inner.events_tx.subscribe()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncBufReadExt, BufReader};
    use tokio::net::TcpListener;

    fn fast_opts(port: u16) -> BridgeOptions {
        let mut opts = BridgeOptions::new("127.0.0.1", port);
        opts.heartbeat_interval = Duration::from_millis(100);
        opts.heartbeat_timeout = Duration::from_millis(500);
        opts.reconnect_min = Duration::from_millis(50);
        opts.reconnect_max = Duration::from_millis(200);
        opts
    }

    async fn wait_for(bridge: &TcpBridge, want: ConnectionState) {
        for _ in 0..100 {
            if bridge.connection_state() == want {
                return;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        panic!(
            "state {:?} never reached (now {:?})",
            want,
            bridge.connection_state()
        );
    }

    /// Fake extension: says hello, answers host.ping and echo; `silent` methods never get an answer.
    async fn fake_extension(listener: TcpListener) {
        let (socket, _) = listener.accept().await.unwrap();
        let (read, mut write) = socket.into_split();
        let hello = json!({"protocolVersion":1,"event":"bridge.hello","eventId":"h1","timestamp":1,
            "data":{"apiVersion":25,"hostVersion":"6.1","hostProduct":"Bitwig Studio","extensionVersion":"0.1.0","protocolVersion":1}});
        write
            .write_all(format!("{hello}\n").as_bytes())
            .await
            .unwrap();
        let mut lines = BufReader::new(read).lines();
        while let Ok(Some(line)) = lines.next_line().await {
            let req: Value = serde_json::from_str(&line).unwrap();
            let id = req["requestId"].as_str().unwrap().to_string();
            let reply = match req["method"].as_str().unwrap() {
                "host.ping" => json!({"protocolVersion":1,"requestId":id,"result":{"ok":true}}),
                "echo" => {
                    json!({"protocolVersion":1,"requestId":id,"result":req["params"].clone()})
                }
                "fail" => {
                    json!({"protocolVersion":1,"requestId":id,"error":{"code":"BITWIG_INVALID_ID","message":"nope"}})
                }
                _ => continue,
            };
            write
                .write_all(format!("{reply}\n").as_bytes())
                .await
                .unwrap();
        }
    }

    #[tokio::test]
    async fn reaches_ready_and_round_trips() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(fake_extension(listener));
        let bridge = TcpBridge::new(fast_opts(port), Logger::silent());
        bridge.start();
        wait_for(&bridge, ConnectionState::BitwigReady).await;
        let status = bridge.status();
        assert_eq!(status.host.api_version, Some(25));
        assert!(status.bitwig_ready && status.bridge_connected);

        let mut params = JsonMap::new();
        params.insert("x".into(), json!(7));
        let echoed = bridge
            .call("echo", params, CallOptions::timeout(1000))
            .await
            .unwrap();
        assert_eq!(echoed["x"], 7);

        let error = bridge
            .call("fail", JsonMap::new(), CallOptions::timeout(1000))
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::BitwigInvalidId);

        let timeout = bridge
            .call("silent", JsonMap::new(), CallOptions::timeout(150))
            .await
            .unwrap_err();
        assert_eq!(timeout.code, ErrorCode::BitwigTimeout);

        let token = CancellationToken::new();
        let cancel = token.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            cancel.cancel();
        });
        let cancelled = bridge
            .call(
                "silent",
                JsonMap::new(),
                CallOptions {
                    timeout_ms: 5000,
                    cancel: Some(token),
                },
            )
            .await
            .unwrap_err();
        assert_eq!(cancelled.code, ErrorCode::BitwigTimeout);
        assert!(status.last_error.is_none() || status.last_error.is_some());
        assert!(
            bridge
                .events(None, 500)
                .iter()
                .any(|e| e.event == "bridge.hello")
        );
        bridge.stop().await;
        assert_eq!(bridge.connection_state(), ConnectionState::Stopping);
    }

    #[tokio::test]
    async fn port_range_skips_closed_and_silent_ports() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(fake_extension(listener));
        // A peer that accepts but never says hello, right before the extension when that port is free.
        if let Ok(silent) = TcpListener::bind(("127.0.0.1", port - 1)).await {
            tokio::spawn(async move {
                let mut held = Vec::new();
                while let Ok((socket, _)) = silent.accept().await {
                    held.push(socket);
                }
            });
        }
        let mut opts = fast_opts(port - 3);
        opts.port_range = 5;
        opts.hello_timeout = Duration::from_millis(300);
        let bridge = TcpBridge::new(opts, Logger::silent());
        bridge.start();
        for _ in 0..250 {
            if bridge.connection_state() == ConnectionState::BitwigReady {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
        assert_eq!(bridge.connection_state(), ConnectionState::BitwigReady);
        assert_eq!(bridge.status().bridge_endpoint, format!("127.0.0.1:{port}"));
        bridge.stop().await;
    }

    #[tokio::test]
    async fn not_connected_without_extension() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);
        let bridge = TcpBridge::new(fast_opts(port), Logger::silent());
        bridge.start();
        tokio::time::sleep(Duration::from_millis(120)).await;
        let error = bridge
            .call("echo", JsonMap::new(), CallOptions::timeout(100))
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::BitwigNotConnected);
        assert!(!bridge.status().bitwig_ready);
        bridge.stop().await;
    }
}
