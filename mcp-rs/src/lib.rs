//! Bitwig MCP server in Rust: the same tools, bridge protocol and safety rules as the TypeScript server in `mcp-ts/`.
//! It talks to Bitwig through the bitwig-mcp-ts controller extension (NDJSON over local TCP).
pub mod adapter;
pub mod bridge;
pub mod config;
pub mod errors;
pub mod logger;
pub mod protocol;
pub mod server;
pub mod tools;
pub mod util;

pub const SERVER_VERSION: &str = env!("CARGO_PKG_VERSION");
