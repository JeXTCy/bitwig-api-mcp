# bitwig-mcp-rs – MCP server for Bitwig Studio in Rust (Streamable HTTP + stdio)

A Rust port of the TypeScript server in [`../mcp-ts`](../mcp-ts): the same tools, the same bridge protocol and the same
Bitwig controller extension (`BitwigMcpTs.bwextension`), built on the official Rust MCP SDK
[`rmcp`](https://crates.io/crates/rmcp) 3.16, `axum` 0.8 and `tokio`. Run either server, not both at once: they use the
same ports and the extension serves one client.

```
MCP client ──HTTP (Streamable HTTP, /mcp)──▶ bitwig-mcp-rs ──NDJSON over TCP 127.0.0.1:41170–41179──▶ Bitwig extension (Java, API 25)
           └─stdio (--stdio)────────────────▶  tool registry,                                    Bitwig controller thread
                                               readback, state machine
```

* **MCP layer** – `src/server`: `POST/GET/DELETE /mcp` through rmcp's `StreamableHttpService`, one session per
  `Mcp-Session-Id`, SSE responses. Local-only Host/Origin checks, optional bearer token. Diagnostics:
  `GET /health`, `GET /status`, `GET /capabilities` (separate from MCP). `--stdio` serves the same handler over stdin/stdout.
* **Resources** (read-only, `application/json`): `bitwig://status` (server, bridge and Bitwig state),
  `bitwig://capability-matrix` (runtime capability matrix), `bitwig://events/recent` (last 100 buffered events).
* **Bridge** – `src/bridge.rs`, `src/protocol.rs`: versioned newline-delimited JSON, identical to the TypeScript server.
  Connection state machine `DISCONNECTED → CONNECTING → CONNECTED → BITWIG_READY ⇄ DEGRADED`, `STOPPING` on shutdown.
  Bitwig counts as ready only after the extension's `bridge.hello` and a successful `host.ping` round trip.
* **Tools** – `src/tools`: a registry (no duplicates, name check), input schemas built once and used both for
  `tools/list` and for validating every call, capability metadata per tool. Results are `structuredContent`
  `{ ok, ... }`; failures are `{ ok: false, error: { code, message, details? } }` with `isError: true`.
* **Adapters** – `BitwigAdapter` (trait), `TcpBridge` (production, no fallback). The in-memory mock exists only in
  `tests/common/mock.rs`.

## Safety model for writes

* Every write first reads the project name and refuses with `BITWIG_PERMISSION_DENIED` unless it matches
  `BITWIG_MCP_WRITE_PROJECT_PATTERN` (default `^MCP TEST`). Your own songs are not written to by default.
* Project-changing and destructive tools require `confirm: true`; deletes also require an id or name from a prior read.
* After the mutation the server polls an **independent** read method until the requested state appears.
  Response: `{ ok, mutation, mutationResult, readback, readbackVerified: true, readbackAttempts }`. If the readback never
  matches, the call fails with `BITWIG_READBACK_FAILED` and reports the mutation and the last readback – never as success.
* Errors and logs never contain the bearer token or environment variables; log fields with sensitive names are redacted.

## Build and start

```powershell
cd mcp-rs
cargo build --release
.\target\release\bitwig-mcp-rs.exe              # Streamable HTTP on http://127.0.0.1:61169/mcp
.\target\release\bitwig-mcp-rs.exe --stdio      # MCP over stdio
.\target\release\bitwig-mcp-rs.exe --list-tools # tool table
```

Configuration (environment variables, same names as the TypeScript server):

| Variable | Default | Meaning |
|---|---|---|
| `BITWIG_MCP_TRANSPORT` | `http` | `http` or `stdio` (same as `--stdio`) |
| `BITWIG_MCP_HOST` | `127.0.0.1` | bind address (keep local) |
| `BITWIG_MCP_PORT` | `61169` | HTTP port (set another one if Windows reserves 61169, see Known limitations) |
| `BITWIG_MCP_LOG_LEVEL` | `info` | `error`/`warn`/`info`/`debug`, JSON lines on stderr (stdout stays free for stdio) |
| `BITWIG_BRIDGE_HOST` / `BITWIG_BRIDGE_PORT` | `127.0.0.1` / `41170` | extension bridge: first port; must match the extension's *Bridge base port* preference |
| `BITWIG_BRIDGE_PORT_RANGE` | `10` | the client tries `BITWIG_BRIDGE_PORT` … `+range-1` until an extension says `bridge.hello` (a silent peer is dropped after 3 s) |
| `BITWIG_MCP_TIMEOUT_MS` | `5000` | per bridge call |
| `BITWIG_MCP_READBACK_TIMEOUT_MS` | `2000` | readback polling window |
| `BITWIG_MCP_JSON_RESPONSE` | `false` | `true` = answer POST /mcp with `application/json`. rmcp does this only without sessions, so this mode is **stateless**: `bitwig_event_subscribe` is unavailable (use `bitwig_events_poll`). |
| `BITWIG_MCP_WRITE_PROJECT_PATTERN` | `^MCP TEST` | regex for projects that may be written |
| `BITWIG_MCP_AUTH_TOKEN` | unset | enables `Authorization: Bearer …`; set it in your environment, never in a file in git |

## MCP client configuration

Streamable HTTP:

```json
{ "mcpServers": { "bitwig": { "type": "http", "url": "http://127.0.0.1:61169/mcp" } } }
```

stdio:

```json
{ "mcpServers": { "bitwig": { "command": "C:\\path\\to\\bitwig-mcp-rs.exe", "args": ["--stdio"] } } }
```

With a token, add `"headers": { "Authorization": "Bearer <your token>" }` in the client's own secret configuration.

## Bitwig extension

The Rust server uses the extension from `mcp-ts/bitwig-extension` unchanged; build and install it as described in
[`../mcp-ts/README.md`](../mcp-ts/README.md#bitwig-extension) (vendor **JeXTCy**, model **MCP Bridge TS**).
Its controller preference **Bridge base port** (default 41170) and `BITWIG_BRIDGE_PORT` must name the same 10-port range.

## Tests

```powershell
cd mcp-rs
cargo test --no-fail-fast          # unit, bridge (fake extension), HTTP with the real rmcp client, stdio with the real binary
cargo clippy --all-targets
```

Mock-based tests prove the server logic, not a live Bitwig connection.

<!-- tools:start -->
## Tools (94)

| Tool | Area | Kind | Readback |
|---|---|---|---|
| `bitwig_status` | host | meta | – |
| `bitwig_capabilities` | host | meta | – |
| `bitwig_capability_matrix` | host | meta | – |
| `bitwig_extension_status` | host | read | – |
| `bitwig_project_get` | project | read | – |
| `bitwig_readback_verify` | readback | read | – |
| `bitwig_transport_get` | transport | read | – |
| `bitwig_tempo_get` | transport | read | – |
| `bitwig_tempo_set` | transport | write | yes |
| `bitwig_transport_position_get` | transport | read | – |
| `bitwig_transport_position_set` | transport | write | yes |
| `bitwig_transport_play` | transport | write | yes |
| `bitwig_transport_stop` | transport | write | yes |
| `bitwig_transport_record` | transport | write, destructive | yes |
| `bitwig_transport_control` | transport | write | yes |
| `bitwig_transport_loop_get` | transport | read | – |
| `bitwig_transport_loop_set` | transport | write | yes |
| `bitwig_metronome_get` | transport | read | – |
| `bitwig_metronome_set` | transport | write | yes |
| `bitwig_track_list` | tracks | read | – |
| `bitwig_track_get` | tracks | read | – |
| `bitwig_track_mute` | tracks | write | yes |
| `bitwig_track_solo` | tracks | write | yes |
| `bitwig_track_arm` | tracks | write | yes |
| `bitwig_track_volume_get` | tracks | read | – |
| `bitwig_track_volume_set` | tracks | write | yes |
| `bitwig_track_pan_get` | tracks | read | – |
| `bitwig_track_pan_set` | tracks | write | yes |
| `bitwig_track_color_get` | tracks | read | – |
| `bitwig_track_color_set` | tracks | write | yes |
| `bitwig_track_name_set` | tracks | write | yes |
| `bitwig_track_update` | tracks | write | yes |
| `bitwig_track_create` | tracks | write | yes |
| `bitwig_track_delete` | tracks | write, destructive | yes |
| `bitwig_scene_list` | scenes | read | – |
| `bitwig_scene_create` | scenes | write | yes |
| `bitwig_scene_launch` | scenes | write | yes |
| `bitwig_scene_duplicate` | scenes | write | yes |
| `bitwig_scene_delete` | scenes | write, destructive | yes |
| `bitwig_track_clip_slots_list` | clip-launcher | read | – |
| `bitwig_clip_create` | clip-launcher | write | yes |
| `bitwig_clip_delete` | clip-launcher | write, destructive | yes |
| `bitwig_clip_launch` | clip-launcher | write | yes |
| `bitwig_clip_stop` | clip-launcher | write | yes |
| `bitwig_send_list` | mixer | read | – |
| `bitwig_send_get` | mixer | read | – |
| `bitwig_send_set` | mixer | write | yes |
| `bitwig_return_track_list` | mixer | read | – |
| `bitwig_return_track_get` | mixer | read | – |
| `bitwig_master_get` | mixer | read | – |
| `bitwig_master_set` | mixer | write | yes |
| `bitwig_crossfade_get` | mixer | read | – |
| `bitwig_crossfade_set` | mixer | write | yes |
| `bitwig_mixer_get` | mixer | read | – |
| `bitwig_arrangement_marker_list` | markers | read | – |
| `bitwig_arrangement_marker_create` | markers | write | yes |
| `bitwig_arrangement_marker_update` | markers | write | yes |
| `bitwig_arrangement_marker_delete` | markers | write, destructive | yes |
| `bitwig_device_list` | devices | read | – |
| `bitwig_track_devices_list` | devices | read | – |
| `bitwig_device_get` | devices | read | – |
| `bitwig_device_enable` | devices | write | yes |
| `bitwig_device_insert_preset` | devices | write | yes |
| `bitwig_device_delete` | devices | write, destructive | yes |
| `bitwig_cursor_track_get` | selection | read | – |
| `bitwig_cursor_track_select` | selection | write | yes |
| `bitwig_cursor_device_get` | selection | read | – |
| `bitwig_cursor_device_select` | selection | write | yes |
| `bitwig_selection_get` | selection | read | – |
| `bitwig_device_parameter_list` | devices | read | – |
| `bitwig_device_parameter_get` | devices | read | – |
| `bitwig_device_parameter_set` | devices | write | yes |
| `bitwig_device_parameter_reset` | devices | write | yes |
| `bitwig_clip_select` | notes | write | yes |
| `bitwig_clip_get` | notes | read | – |
| `bitwig_clip_notes_list` | notes | read | – |
| `bitwig_clip_note_set` | notes | write | yes |
| `bitwig_clip_note_update` | notes | write | yes |
| `bitwig_clip_note_delete` | notes | write, destructive | yes |
| `bitwig_clip_notes_clear` | notes | write, destructive | yes |
| `bitwig_clip_loop_set` | notes | write | yes |
| `bitwig_clip_step_size_set` | notes | meta | – |
| `bitwig_arranger_clip_get` | notes | read | – |
| `bitwig_arranger_clip_notes_list` | notes | read | – |
| `bitwig_arranger_clip_note_set` | notes | write | yes |
| `bitwig_arranger_clip_note_update` | notes | write | yes |
| `bitwig_arranger_clip_note_delete` | notes | write, destructive | yes |
| `bitwig_arranger_clip_notes_clear` | notes | write, destructive | yes |
| `bitwig_arranger_clip_loop_set` | notes | write | yes |
| `bitwig_events_poll` | events | read | – |
| `bitwig_event_subscribe` | events | meta | – |
| `bitwig_event_unsubscribe` | events | meta | – |
| `bitwig_track_monitor_get` | tracks | read | – |
| `bitwig_track_monitor_set` | tracks | write | yes |
<!-- tools:end -->

## Not implemented

Same catalog entries and reasons as the TypeScript server; `bitwig_capability_matrix` and `bitwig://capability-matrix`
return them with reasons.

## Known limitations

The Bitwig-side limitations are those of the extension and are listed in [`../mcp-ts/README.md`](../mcp-ts/README.md#known-limitations).
Rust-specific:

* `BITWIG_MCP_JSON_RESPONSE=true` is stateless (see above).
* Events reach a client as `notifications/message` (logger `bitwig.events`) only while its session is open; the MCP
  logging notification is deprecated by SEP-2577 but still the way rmcp delivers server-initiated messages.

## Live verification (2026-12-20, Bitwig Studio 6.1, API 25)

Run against the isolated project `MCP TEST TS Live 2026-12-19` with the installed `BitwigMcpTs.bwextension`, using the
client scripts in `../mcp-ts/scripts` (official TypeScript MCP SDK client, which also validates every `structuredContent`
against the advertised output schema):

* Bridge handshake: `BITWIG_READY` after `bridge.hello` + `host.ping` (API 25, host 6.1).
* `mcp-http-check.mjs --write`: 11/11 (health, SSE framing, initialize, tools/list = 94, status, capabilities, read,
  invalid arguments, invalid session → 404, metronome write with readback and restore).
* `live-write-check.mjs`: 29/29 calls OK, every write `readbackVerified: true` – tempo, loop, position, track
  create/name/mute/solo/arm/volume/pan/color/delete, scene create, clip create/launch/stop/delete, play/stop,
  `bitwig_readback_verify`.
* Reads: mixer, master, sends, arrangement markers, selection, devices, track monitor, launcher and arranger clip,
  events poll. `bitwig_scene_delete` with name guard. `bitwig_event_subscribe` (`track.*`): two `track.mute`
  notifications arrived at the client for mute on/off; `bitwig_event_unsubscribe` stopped them.
* The project was restored afterwards (test track and scene deleted, tempo, loop, position and mute as before).

Second live run (same day, 49/49 calls OK, every write `readbackVerified: true`): send set and back, master volume
and mute and back, crossfade and back, arrangement marker create/update (name + position)/delete, launcher clip
create/select, note set/update (velocity, muted)/delete, notes clear with expected count, clip loop, clip delete,
`.bwpreset` insert (user library), device bypass on/off, cursor device select, remote-control set and back, remote-control
reset, device delete, arm/disarm, arranger record on/off with no armed track, stop. Track names, arm state, selection
and position were restored.

Not live-checked with the Rust server: arranger clip note writes (`bitwig_arranger_clip_*` need an arranger clip the
user selected in Bitwig; the API cannot create or select one) and `bitwig_clip_step_size_set`.
