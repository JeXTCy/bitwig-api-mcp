//! Structured error codes shared by the MCP layer and the bridge protocol.
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    BitwigNotConnected,
    BitwigNotReady,
    BitwigUnsupported,
    BitwigInvalidArgument,
    BitwigInvalidId,
    BitwigTimeout,
    BitwigThreadError,
    BitwigBridgeError,
    BitwigReadbackFailed,
    BitwigMutationRejected,
    BitwigPermissionDenied,
    BitwigInternalError,
    McpInvalidRequest,
    McpSessionError,
}

impl ErrorCode {
    pub const ALL: [ErrorCode; 14] = [
        ErrorCode::BitwigNotConnected,
        ErrorCode::BitwigNotReady,
        ErrorCode::BitwigUnsupported,
        ErrorCode::BitwigInvalidArgument,
        ErrorCode::BitwigInvalidId,
        ErrorCode::BitwigTimeout,
        ErrorCode::BitwigThreadError,
        ErrorCode::BitwigBridgeError,
        ErrorCode::BitwigReadbackFailed,
        ErrorCode::BitwigMutationRejected,
        ErrorCode::BitwigPermissionDenied,
        ErrorCode::BitwigInternalError,
        ErrorCode::McpInvalidRequest,
        ErrorCode::McpSessionError,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            ErrorCode::BitwigNotConnected => "BITWIG_NOT_CONNECTED",
            ErrorCode::BitwigNotReady => "BITWIG_NOT_READY",
            ErrorCode::BitwigUnsupported => "BITWIG_UNSUPPORTED",
            ErrorCode::BitwigInvalidArgument => "BITWIG_INVALID_ARGUMENT",
            ErrorCode::BitwigInvalidId => "BITWIG_INVALID_ID",
            ErrorCode::BitwigTimeout => "BITWIG_TIMEOUT",
            ErrorCode::BitwigThreadError => "BITWIG_THREAD_ERROR",
            ErrorCode::BitwigBridgeError => "BITWIG_BRIDGE_ERROR",
            ErrorCode::BitwigReadbackFailed => "BITWIG_READBACK_FAILED",
            ErrorCode::BitwigMutationRejected => "BITWIG_MUTATION_REJECTED",
            ErrorCode::BitwigPermissionDenied => "BITWIG_PERMISSION_DENIED",
            ErrorCode::BitwigInternalError => "BITWIG_INTERNAL_ERROR",
            ErrorCode::McpInvalidRequest => "MCP_INVALID_REQUEST",
            ErrorCode::McpSessionError => "MCP_SESSION_ERROR",
        }
    }

    pub fn parse(value: &str) -> Option<ErrorCode> {
        ErrorCode::ALL
            .into_iter()
            .find(|code| code.as_str() == value)
    }
}

impl fmt::Display for ErrorCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Error type of every tool and bridge call. Messages never carry stack traces or environment data.
#[derive(Debug, Clone, PartialEq)]
pub struct BitwigError {
    pub code: ErrorCode,
    pub message: String,
    pub details: Option<Map<String, Value>>,
}

impl BitwigError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details: None,
        }
    }

    /// Attaches details; a non-object value is stored under `value`.
    pub fn with_details(mut self, details: Value) -> Self {
        self.details = Some(match details {
            Value::Object(map) => map,
            other => {
                let mut map = Map::new();
                map.insert("value".into(), other);
                map
            }
        });
        self
    }

    pub fn invalid_argument(message: impl Into<String>) -> Self {
        Self::new(ErrorCode::BitwigInvalidArgument, message)
    }

    pub fn invalid_id(message: impl Into<String>) -> Self {
        Self::new(ErrorCode::BitwigInvalidId, message)
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(ErrorCode::BitwigInternalError, message)
    }

    /// `{code, message, details?}` as sent to clients.
    pub fn to_json(&self) -> Value {
        let mut body = json!({ "code": self.code.as_str(), "message": self.message });
        if let (Some(details), Value::Object(map)) = (&self.details, &mut body) {
            map.insert("details".into(), Value::Object(details.clone()));
        }
        body
    }
}

impl fmt::Display for BitwigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for BitwigError {}

pub type BitwigResult<T> = Result<T, BitwigError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_round_trip() {
        for code in ErrorCode::ALL {
            assert_eq!(ErrorCode::parse(code.as_str()), Some(code));
            assert_eq!(
                serde_json::to_value(code).unwrap(),
                Value::String(code.as_str().into())
            );
        }
        assert_eq!(ErrorCode::parse("NOPE"), None);
    }

    #[test]
    fn json_body_has_details_only_when_set() {
        let plain = BitwigError::invalid_id("x").to_json();
        assert!(plain.get("details").is_none());
        let detailed = BitwigError::invalid_id("x")
            .with_details(json!({"a": 1}))
            .to_json();
        assert_eq!(detailed["details"]["a"], 1);
    }
}
