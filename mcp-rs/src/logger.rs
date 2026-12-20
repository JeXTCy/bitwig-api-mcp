//! Structured JSON logging to stderr (stdout stays free for the stdio transport). Sensitive keys are redacted.
use regex::Regex;
use serde_json::{Map, Value};
use std::io::Write;
use std::sync::{Arc, Mutex, OnceLock};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum LogLevel {
    Error = 0,
    Warn = 1,
    Info = 2,
    Debug = 3,
}

impl LogLevel {
    pub fn parse(value: Option<&str>) -> LogLevel {
        match value {
            Some("error") => LogLevel::Error,
            Some("warn") => LogLevel::Warn,
            Some("debug") => LogLevel::Debug,
            _ => LogLevel::Info,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            LogLevel::Error => "error",
            LogLevel::Warn => "warn",
            LogLevel::Info => "info",
            LogLevel::Debug => "debug",
        }
    }
}

fn sensitive() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"(?i)token|secret|password|passwd|authorization|cookie|api[_-]?key")
            .expect("valid regex")
    })
}

/// Replaces values of sensitive keys with "[redacted]", recursively (depth-limited).
pub fn redact(value: &Value, depth: usize) -> Value {
    if depth > 4 {
        return Value::String("[depth]".into());
    }
    match value {
        Value::Array(items) => {
            Value::Array(items.iter().map(|item| redact(item, depth + 1)).collect())
        }
        Value::Object(map) => {
            let mut out = Map::new();
            for (key, item) in map {
                let redacted = if sensitive().is_match(key) {
                    Value::String("[redacted]".into())
                } else {
                    redact(item, depth + 1)
                };
                out.insert(key.clone(), redacted);
            }
            Value::Object(out)
        }
        other => other.clone(),
    }
}

type Sink = Arc<dyn Fn(&str) + Send + Sync>;

#[derive(Clone)]
pub struct Logger {
    level: LogLevel,
    sink: Sink,
}

impl Logger {
    pub fn new(level: LogLevel) -> Self {
        let lock = Arc::new(Mutex::new(()));
        Self {
            level,
            sink: Arc::new(move |line: &str| {
                let _guard = lock.lock();
                let mut stderr = std::io::stderr().lock();
                let _ = writeln!(stderr, "{line}");
            }),
        }
    }

    /// Logger that only collects lines (tests).
    pub fn with_sink(level: LogLevel, sink: impl Fn(&str) + Send + Sync + 'static) -> Self {
        Self {
            level,
            sink: Arc::new(sink),
        }
    }

    pub fn silent() -> Self {
        Self::with_sink(LogLevel::Error, |_| {})
    }

    pub fn log(&self, level: LogLevel, message: &str, fields: Value) {
        if level > self.level {
            return;
        }
        let mut entry = Map::new();
        entry.insert("timestamp".into(), Value::String(crate::util::iso_now()));
        entry.insert("level".into(), Value::String(level.as_str().into()));
        entry.insert("message".into(), Value::String(message.into()));
        if let Value::Object(map) = redact(&fields, 0) {
            for (key, value) in map {
                entry.insert(key, value);
            }
        }
        (self.sink)(&Value::Object(entry).to_string());
    }

    pub fn error(&self, message: &str, fields: Value) {
        self.log(LogLevel::Error, message, fields);
    }
    pub fn warn(&self, message: &str, fields: Value) {
        self.log(LogLevel::Warn, message, fields);
    }
    pub fn info(&self, message: &str, fields: Value) {
        self.log(LogLevel::Info, message, fields);
    }
    pub fn debug(&self, message: &str, fields: Value) {
        self.log(LogLevel::Debug, message, fields);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn redacts_sensitive_keys() {
        let lines = Arc::new(Mutex::new(Vec::<String>::new()));
        let sink = lines.clone();
        let logger = Logger::with_sink(LogLevel::Debug, move |line| {
            sink.lock().unwrap().push(line.to_string())
        });
        logger.info(
            "x",
            json!({"authToken": "abc", "nested": {"api_key": "k", "ok": 1}}),
        );
        let line = lines.lock().unwrap()[0].clone();
        assert!(!line.contains("abc") && !line.contains("\"k\""));
        assert!(line.contains("[redacted]") && line.contains("\"ok\":1"));
    }

    #[test]
    fn respects_level() {
        let lines = Arc::new(Mutex::new(0usize));
        let sink = lines.clone();
        let logger = Logger::with_sink(LogLevel::Warn, move |_| *sink.lock().unwrap() += 1);
        logger.info("skip", json!({}));
        logger.warn("keep", json!({}));
        assert_eq!(*lines.lock().unwrap(), 1);
    }
}
