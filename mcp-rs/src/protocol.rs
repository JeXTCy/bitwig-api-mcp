//! Internal server <-> Bitwig extension protocol, version 1 (identical to the TypeScript server).
//! Transport: newline-delimited JSON (one UTF-8 JSON object per line) over a local TCP socket.
//! It is unrelated to MCP framing and never carries MCP messages.
use crate::errors::ErrorCode;
use crate::util::JsonMap;
use serde_json::{Value, json};

pub const PROTOCOL_VERSION: i64 = 1;
/// Hard cap for one line; protects both sides from runaway buffers.
pub const MAX_LINE_BYTES: usize = 1024 * 1024;

#[derive(Debug, Clone, PartialEq)]
pub struct BridgeEvent {
    pub event: String,
    pub event_id: String,
    pub timestamp: i64,
    pub data: JsonMap,
}

#[derive(Debug, Clone, PartialEq)]
pub enum ResponseBody {
    Result(JsonMap),
    Error { code: ErrorCode, message: String },
}

#[derive(Debug, Clone, PartialEq)]
pub struct BridgeResponse {
    pub request_id: String,
    pub timestamp: Option<i64>,
    pub body: ResponseBody,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Inbound {
    Response(BridgeResponse),
    Event(BridgeEvent),
}

/// One request line including the trailing newline.
pub fn encode_request(
    request_id: &str,
    method: &str,
    params: &JsonMap,
    timestamp: i64,
    deadline: i64,
) -> String {
    let mut line = json!({
        "protocolVersion": PROTOCOL_VERSION,
        "requestId": request_id,
        "method": method,
        "params": params,
        "timestamp": timestamp,
        "deadline": deadline,
    })
    .to_string();
    line.push('\n');
    line
}

/// Parses one received line. Fails on anything that is not a valid protocol-1 message.
pub fn decode_line(line: &str) -> Result<Inbound, String> {
    let parsed: Value = serde_json::from_str(line).map_err(|e| e.to_string())?;
    let Value::Object(obj) = parsed else {
        return Err("bridge message is not an object".into());
    };
    if obj.get("protocolVersion").and_then(Value::as_f64) != Some(PROTOCOL_VERSION as f64) {
        let shown = obj
            .get("protocolVersion")
            .map(Value::to_string)
            .unwrap_or_else(|| "undefined".into());
        return Err(format!("unsupported protocolVersion {shown}"));
    }
    if let Some(event) = obj.get("event").and_then(Value::as_str) {
        let event_id = obj.get("eventId").and_then(Value::as_str);
        let timestamp = obj.get("timestamp").and_then(Value::as_f64);
        let (Some(event_id), Some(timestamp)) = (event_id, timestamp) else {
            return Err("event lacks eventId or timestamp".into());
        };
        let data = match obj.get("data") {
            Some(Value::Object(map)) => map.clone(),
            _ => JsonMap::new(),
        };
        return Ok(Inbound::Event(BridgeEvent {
            event: event.into(),
            event_id: event_id.into(),
            timestamp: timestamp as i64,
            data,
        }));
    }
    let Some(request_id) = obj.get("requestId").and_then(Value::as_str) else {
        return Err("response lacks requestId".into());
    };
    let timestamp = obj
        .get("timestamp")
        .and_then(Value::as_f64)
        .map(|t| t as i64);
    let body = if let Some(error) = obj.get("error") {
        let Value::Object(error) = error else {
            return Err("error is not an object".into());
        };
        let code = error
            .get("code")
            .and_then(Value::as_str)
            .and_then(ErrorCode::parse)
            .unwrap_or(ErrorCode::BitwigBridgeError);
        let message = error
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("bridge error")
            .to_string();
        ResponseBody::Error { code, message }
    } else if let Some(Value::Object(result)) = obj.get("result") {
        ResponseBody::Result(result.clone())
    } else {
        return Err("response has neither result nor error".into());
    };
    Ok(Inbound::Response(BridgeResponse {
        request_id: request_id.into(),
        timestamp,
        body,
    }))
}

/// Splits a TCP byte stream into complete, trimmed, non-empty lines.
#[derive(Default)]
pub struct LineSplitter {
    buffer: Vec<u8>,
}

impl LineSplitter {
    pub fn push(&mut self, chunk: &[u8]) -> Result<Vec<String>, String> {
        self.buffer.extend_from_slice(chunk);
        let mut lines = Vec::new();
        while let Some(pos) = self.buffer.iter().position(|b| *b == b'\n') {
            let raw: Vec<u8> = self.buffer.drain(..=pos).collect();
            let text = String::from_utf8_lossy(&raw[..raw.len() - 1]);
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                lines.push(trimmed.to_string());
            }
        }
        if self.buffer.len() > MAX_LINE_BYTES {
            self.buffer.clear();
            return Err("bridge line exceeds maximum size".into());
        }
        Ok(lines)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_one_line() {
        let line = encode_request("r1", "host.ping", &JsonMap::new(), 1, 2);
        assert!(line.ends_with('\n') && !line[..line.len() - 1].contains('\n'));
        let v: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(v["protocolVersion"], 1);
        assert_eq!(v["method"], "host.ping");
        assert_eq!(v["deadline"], 2);
    }

    #[test]
    fn decodes_response_event_and_error() {
        let ok =
            decode_line(r#"{"protocolVersion":1,"requestId":"a","result":{"ok":true}}"#).unwrap();
        assert!(matches!(
            ok,
            Inbound::Response(BridgeResponse {
                body: ResponseBody::Result(_),
                ..
            })
        ));
        let err = decode_line(
            r#"{"protocolVersion":1,"requestId":"a","error":{"code":"WHAT","message":"m"}}"#,
        )
        .unwrap();
        assert!(matches!(
            err,
            Inbound::Response(BridgeResponse {
                body: ResponseBody::Error {
                    code: ErrorCode::BitwigBridgeError,
                    ..
                },
                ..
            })
        ));
        let ev = decode_line(r#"{"protocolVersion":1,"event":"x","eventId":"e1","timestamp":5}"#)
            .unwrap();
        assert!(matches!(ev, Inbound::Event(BridgeEvent { ref event, .. }) if event == "x"));
    }

    #[test]
    fn rejects_bad_messages() {
        assert!(decode_line("[]").is_err());
        assert!(decode_line(r#"{"protocolVersion":2,"requestId":"a","result":{}}"#).is_err());
        assert!(decode_line(r#"{"protocolVersion":1,"requestId":"a"}"#).is_err());
        assert!(decode_line(r#"{"protocolVersion":1,"event":"x"}"#).is_err());
    }

    #[test]
    fn splits_lines_across_chunks() {
        let mut splitter = LineSplitter::default();
        assert!(splitter.push(b"{\"a\":").unwrap().is_empty());
        assert_eq!(
            splitter.push(b"1}\n\n{\"b\":2}\n{").unwrap(),
            vec!["{\"a\":1}", "{\"b\":2}"]
        );
        assert!(splitter.push(&vec![b'x'; MAX_LINE_BYTES + 1]).is_err());
    }
}
