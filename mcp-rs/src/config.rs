//! Configuration from the environment (same variables as the TypeScript server). Never logs or returns the token.
use crate::logger::LogLevel;
use regex::Regex;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TransportMode {
    Http,
    Stdio,
}

#[derive(Clone)]
pub struct ServerConfig {
    pub transport: TransportMode,
    pub host: String,
    pub port: u16,
    pub log_level: LogLevel,
    pub bridge_host: String,
    pub bridge_port: u16,
    pub bridge_port_range: u16,
    pub timeout_ms: u64,
    pub readback_timeout_ms: u64,
    pub json_response: bool,
    pub write_project_pattern: Regex,
    pub auth_token: Option<String>,
}

impl std::fmt::Debug for ServerConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ServerConfig")
            .field("transport", &self.transport)
            .field("host", &self.host)
            .field("port", &self.port)
            .field(
                "bridge",
                &format!("{}:{}", self.bridge_host, self.bridge_port),
            )
            .field(
                "auth",
                &if self.auth_token.is_some() {
                    "bearer"
                } else {
                    "none"
                },
            )
            .finish()
    }
}

fn int_from(
    value: Option<String>,
    fallback: u64,
    min: u64,
    max: u64,
    name: &str,
) -> Result<u64, String> {
    match value.filter(|v| !v.is_empty()) {
        None => Ok(fallback),
        Some(raw) => match raw.trim().parse::<u64>() {
            Ok(parsed) if (min..=max).contains(&parsed) => Ok(parsed),
            _ => Err(format!("{name} must be an integer between {min} and {max}")),
        },
    }
}

impl ServerConfig {
    /// Reads the configuration through `get` (normally `std::env::var`). `stdio_flag` comes from the command line.
    pub fn load(
        get: impl Fn(&str) -> Option<String>,
        stdio_flag: bool,
    ) -> Result<ServerConfig, String> {
        let non_empty = |key: &str| get(key).filter(|v| !v.is_empty());
        let transport = if stdio_flag {
            TransportMode::Stdio
        } else {
            match non_empty("BITWIG_MCP_TRANSPORT").as_deref() {
                None | Some("http") => TransportMode::Http,
                Some("stdio") => TransportMode::Stdio,
                Some(_) => return Err("BITWIG_MCP_TRANSPORT must be http or stdio".into()),
            }
        };
        let pattern =
            non_empty("BITWIG_MCP_WRITE_PROJECT_PATTERN").unwrap_or_else(|| "^MCP TEST".into());
        let write_project_pattern = Regex::new(&pattern).map_err(|_| {
            "BITWIG_MCP_WRITE_PROJECT_PATTERN is not a valid regular expression".to_string()
        })?;
        Ok(ServerConfig {
            transport,
            host: non_empty("BITWIG_MCP_HOST").unwrap_or_else(|| "127.0.0.1".into()),
            port: int_from(get("BITWIG_MCP_PORT"), 61169, 1, 65535, "BITWIG_MCP_PORT")? as u16,
            log_level: LogLevel::parse(get("BITWIG_MCP_LOG_LEVEL").as_deref()),
            bridge_host: non_empty("BITWIG_BRIDGE_HOST").unwrap_or_else(|| "127.0.0.1".into()),
            bridge_port: int_from(
                get("BITWIG_BRIDGE_PORT"),
                41170,
                1,
                65535,
                "BITWIG_BRIDGE_PORT",
            )? as u16,
            bridge_port_range: int_from(
                get("BITWIG_BRIDGE_PORT_RANGE"),
                10,
                1,
                100,
                "BITWIG_BRIDGE_PORT_RANGE",
            )? as u16,
            timeout_ms: int_from(
                get("BITWIG_MCP_TIMEOUT_MS"),
                5000,
                100,
                120_000,
                "BITWIG_MCP_TIMEOUT_MS",
            )?,
            readback_timeout_ms: int_from(
                get("BITWIG_MCP_READBACK_TIMEOUT_MS"),
                2000,
                100,
                60_000,
                "BITWIG_MCP_READBACK_TIMEOUT_MS",
            )?,
            json_response: get("BITWIG_MCP_JSON_RESPONSE").as_deref() == Some("true"),
            write_project_pattern,
            auth_token: non_empty("BITWIG_MCP_AUTH_TOKEN"),
        })
    }

    pub fn from_env(stdio_flag: bool) -> Result<ServerConfig, String> {
        Self::load(|key| std::env::var(key).ok(), stdio_flag)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn load(pairs: &[(&str, &str)], stdio: bool) -> Result<ServerConfig, String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        ServerConfig::load(|key| map.get(key).cloned(), stdio)
    }

    #[test]
    fn defaults() {
        let config = load(&[], false).unwrap();
        assert_eq!(config.transport, TransportMode::Http);
        assert_eq!((config.host.as_str(), config.port), ("127.0.0.1", 61169));
        assert_eq!((config.bridge_port, config.bridge_port_range), (41170, 10));
        assert_eq!(
            (config.timeout_ms, config.readback_timeout_ms),
            (5000, 2000)
        );
        assert!(config.write_project_pattern.is_match("MCP TEST TS Live"));
        assert!(!config.write_project_pattern.is_match("Fallout Theme"));
        assert!(config.auth_token.is_none());
    }

    #[test]
    fn rejects_out_of_range_and_bad_transport() {
        assert!(load(&[("BITWIG_MCP_PORT", "0")], false).is_err());
        assert!(load(&[("BITWIG_MCP_TIMEOUT_MS", "abc")], false).is_err());
        assert!(load(&[("BITWIG_MCP_TRANSPORT", "ws")], false).is_err());
        assert!(load(&[("BITWIG_BRIDGE_PORT_RANGE", "0")], false).is_err());
    }

    #[test]
    fn stdio_and_token() {
        let config = load(&[("BITWIG_MCP_AUTH_TOKEN", "s3cret")], true).unwrap();
        assert_eq!(config.transport, TransportMode::Stdio);
        assert!(!format!("{config:?}").contains("s3cret"));
    }
}
