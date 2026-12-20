//! The only interface the tool layer uses to reach Bitwig.
use crate::errors::BitwigError;
use crate::util::JsonMap;
use serde::Serialize;
use std::future::Future;
use std::pin::Pin;
use tokio::sync::broadcast;
use tokio_util::sync::CancellationToken;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ConnectionState {
    Disconnected,
    Connecting,
    Connected,
    BitwigReady,
    Degraded,
    Stopping,
}

impl ConnectionState {
    pub fn as_str(self) -> &'static str {
        match self {
            ConnectionState::Disconnected => "DISCONNECTED",
            ConnectionState::Connecting => "CONNECTING",
            ConnectionState::Connected => "CONNECTED",
            ConnectionState::BitwigReady => "BITWIG_READY",
            ConnectionState::Degraded => "DEGRADED",
            ConnectionState::Stopping => "STOPPING",
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BitwigHostInfo {
    pub api_version: Option<i64>,
    pub host_version: Option<String>,
    pub host_product: Option<String>,
    pub extension_version: Option<String>,
    pub protocol_version: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LastError {
    pub code: String,
    pub message: String,
    pub at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterStatus {
    /// "live" or "mock"
    pub adapter: &'static str,
    pub state: ConnectionState,
    pub bridge_connected: bool,
    pub bitwig_ready: bool,
    pub host: BitwigHostInfo,
    pub last_successful_request_at: Option<String>,
    pub last_error: Option<LastError>,
    pub ms_since_last_heartbeat: Option<i64>,
    pub bridge_endpoint: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BufferedEvent {
    pub event_id: String,
    pub event: String,
    pub timestamp: i64,
    pub data: JsonMap,
}

#[derive(Debug, Clone)]
pub struct CallOptions {
    pub timeout_ms: u64,
    /// Cancelling it aborts the call with BITWIG_TIMEOUT.
    pub cancel: Option<CancellationToken>,
}

impl CallOptions {
    pub fn timeout(timeout_ms: u64) -> Self {
        Self {
            timeout_ms,
            cancel: None,
        }
    }
}

pub trait BitwigAdapter: Send + Sync + 'static {
    /// Sends one bridge method and returns its result or a BitwigError.
    fn call<'a>(
        &'a self,
        method: &'a str,
        params: JsonMap,
        options: CallOptions,
    ) -> BoxFuture<'a, Result<JsonMap, BitwigError>>;
    fn status(&self) -> AdapterStatus;
    /// Events received after `after_event_id` (exclusive), oldest first.
    fn events(&self, after_event_id: Option<&str>, limit: usize) -> Vec<BufferedEvent>;
    /// A receiver for every event from now on.
    fn subscribe(&self) -> broadcast::Receiver<BufferedEvent>;
}
