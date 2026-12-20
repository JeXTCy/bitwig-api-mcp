//! Small shared helpers (time, JSON maps).
use serde_json::{Map, Value};
use std::time::{SystemTime, UNIX_EPOCH};

pub type JsonMap = Map<String, Value>;

/// Milliseconds since the Unix epoch.
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// ISO-8601 UTC timestamp with milliseconds, like JavaScript's `toISOString()`.
pub fn iso_now() -> String {
    iso_from_ms(now_ms())
}

pub fn iso_from_ms(ms: i64) -> String {
    chrono::DateTime::from_timestamp_millis(ms)
        .map(|t| t.to_rfc3339_opts(chrono::SecondsFormat::Millis, true))
        .unwrap_or_default()
}

/// Turns a `json!({...})` object into a map; anything else becomes an empty map.
pub fn to_map(value: Value) -> JsonMap {
    match value {
        Value::Object(map) => map,
        _ => Map::new(),
    }
}

/// `{ ok: true, ...fields }` with `ok` first.
pub fn ok_with(fields: Value) -> JsonMap {
    let mut out = Map::new();
    out.insert("ok".into(), Value::Bool(true));
    for (key, value) in to_map(fields) {
        out.insert(key, value);
    }
    out
}

/// Copies the listed keys that exist (a missing key stays missing, like `undefined` in JSON).
pub fn pick(state: &JsonMap, keys: &[&str]) -> JsonMap {
    let mut out = Map::new();
    for key in keys {
        if let Some(value) = state.get(*key) {
            out.insert((*key).to_string(), value.clone());
        }
    }
    out
}

/// Merges `extra` into `base` (later keys win).
pub fn merge(mut base: JsonMap, extra: JsonMap) -> JsonMap {
    for (key, value) in extra {
        base.insert(key, value);
    }
    base
}

/// True when `value` is a number within `tolerance` of `expected`.
pub fn approx(value: Option<&Value>, expected: f64, tolerance: f64) -> bool {
    value
        .and_then(Value::as_f64)
        .is_some_and(|v| (v - expected).abs() <= tolerance)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn iso_format_matches_javascript() {
        assert_eq!(iso_from_ms(0), "1970-01-01T00:00:00.000Z");
    }

    #[test]
    fn ok_with_puts_ok_first() {
        let map = ok_with(json!({"a": 1}));
        assert_eq!(map.keys().next().map(String::as_str), Some("ok"));
    }

    #[test]
    fn pick_skips_missing() {
        let map = to_map(json!({"a": 1, "b": 2}));
        assert_eq!(Value::Object(pick(&map, &["a", "c"])), json!({"a": 1}));
    }

    #[test]
    fn approx_needs_a_number() {
        assert!(approx(Some(&json!(1.0005)), 1.0, 0.001));
        assert!(!approx(Some(&json!("1")), 1.0, 0.001));
        assert!(!approx(None, 1.0, 0.001));
    }
}
