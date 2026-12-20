//! A small JSON-Schema builder for tool inputs and a validator for the same subset.
//! One source of truth: the schema advertised in tools/list is the schema arguments are checked against.
use regex::Regex;
use serde_json::{Map, Value, json};

/// One property schema plus whether it is required in its parent object.
#[derive(Debug, Clone)]
pub struct Prop {
    pub schema: Map<String, Value>,
    pub required: bool,
}

impl Prop {
    fn of(value: Value) -> Prop {
        match value {
            Value::Object(schema) => Prop {
                schema,
                required: true,
            },
            _ => Prop {
                schema: Map::new(),
                required: true,
            },
        }
    }
    pub fn desc(mut self, description: impl Into<String>) -> Prop {
        self.schema
            .insert("description".into(), Value::String(description.into()));
        self
    }
    /// Makes the property optional.
    pub fn opt(mut self) -> Prop {
        self.required = false;
        self
    }
    pub fn into_value(self) -> Value {
        Value::Object(self.schema)
    }
}

pub fn int(min: i64, max: i64) -> Prop {
    Prop::of(json!({ "type": "integer", "minimum": min, "maximum": max }))
}

pub fn num(min: f64, max: f64) -> Prop {
    Prop::of(json!({ "type": "number", "minimum": min, "maximum": max }))
}

/// Number strictly greater than `gt` and at most `max`.
pub fn num_gt(gt: f64, max: f64) -> Prop {
    Prop::of(json!({ "type": "number", "exclusiveMinimum": gt, "maximum": max }))
}

pub fn number() -> Prop {
    Prop::of(json!({ "type": "number" }))
}

pub fn boolean() -> Prop {
    Prop::of(json!({ "type": "boolean" }))
}

pub fn string() -> Prop {
    Prop::of(json!({ "type": "string" }))
}

pub fn string_len(min: usize, max: Option<usize>) -> Prop {
    let mut p = Prop::of(json!({ "type": "string", "minLength": min }));
    if let Some(max) = max {
        p.schema.insert("maxLength".into(), json!(max));
    }
    p
}

pub fn pattern(regex: &str) -> Prop {
    Prop::of(json!({ "type": "string", "pattern": regex }))
}

pub fn one_of(values: &[&str]) -> Prop {
    Prop::of(json!({ "type": "string", "enum": values }))
}

pub fn literal_true() -> Prop {
    Prop::of(json!({ "type": "boolean", "const": true }))
}

pub fn array(item: Prop, min: Option<usize>, max: Option<usize>) -> Prop {
    let mut p = Prop::of(json!({ "type": "array", "items": item.into_value() }));
    if let Some(min) = min {
        p.schema.insert("minItems".into(), json!(min));
    }
    if let Some(max) = max {
        p.schema.insert("maxItems".into(), json!(max));
    }
    p
}

/// Nested object with named properties.
pub fn object(props: Vec<(&str, Prop)>) -> Prop {
    Prop::of(fields(props))
}

/// Object with arbitrary keys whose values follow `value`.
pub fn record(value: Prop) -> Prop {
    Prop::of(json!({ "type": "object", "additionalProperties": value.into_value() }))
}

pub fn any_of(variants: Vec<Prop>) -> Prop {
    Prop::of(json!({ "anyOf": variants.into_iter().map(Prop::into_value).collect::<Vec<_>>() }))
}

/// Root object schema for a tool input.
pub fn fields(props: Vec<(&str, Prop)>) -> Value {
    let mut properties = Map::new();
    let mut required = Vec::new();
    for (name, prop) in props {
        if prop.required {
            required.push(Value::String(name.into()));
        }
        properties.insert(name.into(), Value::Object(prop.schema));
    }
    let mut out = Map::new();
    out.insert("type".into(), Value::String("object".into()));
    out.insert("properties".into(), Value::Object(properties));
    if !required.is_empty() {
        out.insert("required".into(), Value::Array(required));
    }
    Value::Object(out)
}

fn type_name(value: &Value) -> &'static str {
    match value {
        Value::Null => "null",
        Value::Bool(_) => "boolean",
        Value::Number(_) => "number",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
    }
}

fn is_integer(value: &Value) -> bool {
    value.as_i64().is_some()
        || value.as_u64().is_some()
        || value
            .as_f64()
            .is_some_and(|f| f.is_finite() && f.fract() == 0.0)
}

fn at(path: &str) -> String {
    if path.is_empty() {
        "arguments".into()
    } else {
        path.into()
    }
}

/// Validates `value` against the schema subset this module produces. Returns the first problem found.
pub fn validate(schema: &Value, value: &Value, path: &str) -> Result<(), String> {
    let Value::Object(s) = schema else {
        return Ok(());
    };
    if let Some(Value::Array(variants)) = s.get("anyOf") {
        if variants.iter().any(|v| validate(v, value, path).is_ok()) {
            return Ok(());
        }
        return Err(format!("{}: does not match any allowed form", at(path)));
    }
    if let Some(expected) = s.get("const")
        && value != expected
    {
        return Err(format!("{}: must be {}", at(path), expected));
    }
    if let Some(Value::Array(options)) = s.get("enum")
        && !options.contains(value)
    {
        let list: Vec<String> = options.iter().map(Value::to_string).collect();
        return Err(format!("{}: must be one of {}", at(path), list.join(", ")));
    }
    match s.get("type").and_then(Value::as_str) {
        Some("integer") => {
            if !is_integer(value) {
                return Err(format!(
                    "{}: expected integer, got {}",
                    at(path),
                    type_name(value)
                ));
            }
            check_range(s, value.as_f64().unwrap_or_default(), path)?;
        }
        Some("number") => {
            let Some(n) = value.as_f64() else {
                return Err(format!(
                    "{}: expected number, got {}",
                    at(path),
                    type_name(value)
                ));
            };
            check_range(s, n, path)?;
        }
        Some("boolean") if !value.is_boolean() => {
            return Err(format!(
                "{}: expected boolean, got {}",
                at(path),
                type_name(value)
            ));
        }
        Some("string") => {
            let Some(text) = value.as_str() else {
                return Err(format!(
                    "{}: expected string, got {}",
                    at(path),
                    type_name(value)
                ));
            };
            let len = text.chars().count();
            if let Some(min) = s.get("minLength").and_then(Value::as_u64)
                && (len as u64) < min
            {
                return Err(format!("{}: must have at least {min} characters", at(path)));
            }
            if let Some(max) = s.get("maxLength").and_then(Value::as_u64)
                && (len as u64) > max
            {
                return Err(format!("{}: must have at most {max} characters", at(path)));
            }
            if let Some(pattern) = s.get("pattern").and_then(Value::as_str) {
                let re = Regex::new(pattern)
                    .map_err(|_| format!("{}: invalid schema pattern", at(path)))?;
                if !re.is_match(text) {
                    return Err(format!("{}: does not match {pattern}", at(path)));
                }
            }
        }
        Some("array") => {
            let Some(items) = value.as_array() else {
                return Err(format!(
                    "{}: expected array, got {}",
                    at(path),
                    type_name(value)
                ));
            };
            if let Some(min) = s.get("minItems").and_then(Value::as_u64)
                && (items.len() as u64) < min
            {
                return Err(format!("{}: needs at least {min} items", at(path)));
            }
            if let Some(max) = s.get("maxItems").and_then(Value::as_u64)
                && (items.len() as u64) > max
            {
                return Err(format!("{}: allows at most {max} items", at(path)));
            }
            if let Some(item_schema) = s.get("items") {
                for (i, item) in items.iter().enumerate() {
                    validate(item_schema, item, &format!("{}[{i}]", at(path)))?;
                }
            }
        }
        Some("object") => {
            let Some(obj) = value.as_object() else {
                return Err(format!(
                    "{}: expected object, got {}",
                    at(path),
                    type_name(value)
                ));
            };
            if let Some(Value::Array(required)) = s.get("required") {
                for key in required.iter().filter_map(Value::as_str) {
                    if obj.get(key).is_none_or(Value::is_null) {
                        return Err(format!("{}: missing required property {key}", at(path)));
                    }
                }
            }
            let props = s.get("properties").and_then(Value::as_object);
            for (key, item) in obj {
                let child = if path.is_empty() {
                    key.clone()
                } else {
                    format!("{path}.{key}")
                };
                if let Some(prop) = props.and_then(|p| p.get(key)) {
                    // Optional properties may be sent as null (treated as absent).
                    if !item.is_null() {
                        validate(prop, item, &child)?;
                    }
                } else if let Some(extra @ Value::Object(_)) = s.get("additionalProperties") {
                    validate(extra, item, &child)?;
                }
            }
        }
        _ => {}
    }
    Ok(())
}

fn check_range(s: &Map<String, Value>, n: f64, path: &str) -> Result<(), String> {
    if let Some(min) = s.get("minimum").and_then(Value::as_f64)
        && n < min
    {
        return Err(format!("{}: must be >= {min}", at(path)));
    }
    if let Some(max) = s.get("maximum").and_then(Value::as_f64)
        && n > max
    {
        return Err(format!("{}: must be <= {max}", at(path)));
    }
    if let Some(gt) = s.get("exclusiveMinimum").and_then(Value::as_f64)
        && n <= gt
    {
        return Err(format!("{}: must be > {gt}", at(path)));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Value {
        fields(vec![
            ("trackIndex", int(0, 63)),
            ("bpm", num(20.0, 666.0).opt()),
            ("len", num_gt(0.0, 10.0).opt()),
            ("name", string_len(1, Some(3)).opt()),
            ("mode", one_of(&["OFF", "ON"]).opt()),
            ("confirm", literal_true().opt()),
            ("list", array(pattern("^[a-z]+$"), Some(1), Some(2)).opt()),
            ("color", object(vec![("red", num(0.0, 1.0))]).opt()),
            (
                "expected",
                record(any_of(vec![number(), boolean(), string()])).opt(),
            ),
        ])
    }

    #[test]
    fn accepts_valid_input() {
        let input = json!({"trackIndex": 3, "bpm": 120.5, "len": 0.5, "name": "abc", "mode": "ON", "confirm": true,
            "list": ["ab"], "color": {"red": 0.2}, "expected": {"a": 1, "b": true, "c": "x"}, "unknown": 1, "opt": null});
        validate(&sample(), &input, "").unwrap();
        validate(&sample(), &json!({"trackIndex": 2.0}), "").unwrap();
    }

    #[test]
    fn rejects_invalid_input() {
        let s = sample();
        for bad in [
            json!({}),
            json!({"trackIndex": 64}),
            json!({"trackIndex": 1.5}),
            json!({"trackIndex": "1"}),
            json!({"trackIndex": 0, "bpm": 1000}),
            json!({"trackIndex": 0, "len": 0}),
            json!({"trackIndex": 0, "name": ""}),
            json!({"trackIndex": 0, "name": "abcd"}),
            json!({"trackIndex": 0, "mode": "AUTO"}),
            json!({"trackIndex": 0, "confirm": false}),
            json!({"trackIndex": 0, "list": []}),
            json!({"trackIndex": 0, "list": ["A"]}),
            json!({"trackIndex": 0, "color": {"red": 2}}),
            json!({"trackIndex": 0, "color": {}}),
            json!({"trackIndex": 0, "expected": {"a": []}}),
            json!([]),
        ] {
            assert!(validate(&s, &bad, "").is_err(), "accepted {bad}");
        }
    }
}
