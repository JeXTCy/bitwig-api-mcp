# bitwig-mcp-ts – MCP server for Bitwig Studio (Streamable HTTP)

A local MCP server (TypeScript, official MCP SDK 1.32.3) that controls and reads Bitwig Studio through a
Java control-surface extension. It lives next to the older JavaScript server in this repository and does not
share code or ports with it.

```
MCP client ──HTTP (Streamable HTTP, /mcp)──▶ Node server ──NDJSON over TCP 127.0.0.1:41170–41179──▶ Bitwig extension (Java, API 25)
                 127.0.0.1:61169                 tool registry, readback,                    Bitwig controller thread
                                                  state machine                               (pump via scheduleTask)
```

* **MCP layer** – `src/server`: `POST/GET/DELETE /mcp` via the SDK's `StreamableHTTPServerTransport`, one session per
  `Mcp-Session-Id`, SSE by default or plain JSON (`BITWIG_MCP_JSON_RESPONSE=true`). Local-only Host/Origin checks,
  optional bearer token. Diagnostics: `GET /health`, `GET /status`, `GET /capabilities` (separate from MCP).
* **Bridge** – `src/bridge`, `src/protocol`: versioned newline-delimited JSON (`protocolVersion`, `requestId`, `method`,
  `params`, `result`, `error`, `event`, `eventId`, `timestamp`, `deadline`). It never carries MCP or HTTP framing.
  Connection state machine `DISCONNECTED → CONNECTING → CONNECTED → BITWIG_READY ⇄ DEGRADED`, `STOPPING` on shutdown.
  Bitwig counts as ready only after the extension's `bridge.hello` and a successful `host.ping` round trip.
* **Tools** – `src/tools`: central `ToolRegistry` (no duplicates, zod input schemas exported as JSON Schema, capability
  metadata). The capability matrix (`bitwig_capability_matrix`, `GET /capabilities`) is generated from the registry at runtime.
* **Extension** – `bitwig-extension/`: `ControllerExtensionDefinition` + `ControllerExtension`, registered in
  `META-INF/services/com.bitwig.extension.ExtensionDefinition`, `getRequiredAPIVersion() = 25`. Socket I/O runs on its own
  threads; every Bitwig API call runs on the controller thread in a `ControllerHost.scheduleTask` pump.
* **Adapters** – `BitwigAdapter` (interface), `LiveBitwigAdapter` (production, no fallback). `MockBitwigAdapter` exists only
  in `tests/` and is never imported by `src/` (enforced by a test).

## Safety model for writes

* Every write first reads the project name and refuses with `BITWIG_PERMISSION_DENIED` unless it matches
  `BITWIG_MCP_WRITE_PROJECT_PATTERN` (default `^MCP TEST`). Your own songs are not written to by default.
* Project-changing and destructive tools require `confirm: true`; deletes also require the `channelId` from a prior read.
* After the mutation the server polls an **independent** read method until the requested state appears.
  Response: `{ ok, mutation, mutationResult, readback, readbackVerified: true }`. If the readback never matches, the call
  fails with `BITWIG_READBACK_FAILED` and reports the mutation and the last readback – never as success.

## Start

```powershell
cd mcp-ts
npm install
npm run build
npm start
```

Configuration (environment variables, see `.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `BITWIG_MCP_HOST` | `127.0.0.1` | bind address (keep local) |
| `BITWIG_MCP_PORT` | `61169` | HTTP port (set another one if Windows reserves 61169, see Known limitations) |
| `BITWIG_MCP_LOG_LEVEL` | `info` | `error`/`warn`/`info`/`debug`, JSON lines on stderr |
| `BITWIG_BRIDGE_HOST` / `BITWIG_BRIDGE_PORT` | `127.0.0.1` / `41170` | extension bridge: first port; must match the extension's *Bridge base port* preference |
| `BITWIG_BRIDGE_PORT_RANGE` | `10` | the client tries `BITWIG_BRIDGE_PORT` … `+range-1` until an extension says `bridge.hello` (a silent peer is dropped after 3 s) |
| `BITWIG_MCP_TIMEOUT_MS` | `5000` | per bridge call |
| `BITWIG_MCP_READBACK_TIMEOUT_MS` | `2000` | readback polling window |
| `BITWIG_MCP_JSON_RESPONSE` | `false` | `true` = answer POST /mcp with `application/json` instead of SSE |
| `BITWIG_MCP_WRITE_PROJECT_PATTERN` | `^MCP TEST` | regex for projects that may be written |
| `BITWIG_MCP_AUTH_TOKEN` | unset | enables `Authorization: Bearer …`; set it in your environment, never in a file in git |

## MCP client configuration (Streamable HTTP)

```json
{
  "mcpServers": {
    "bitwig": { "type": "http", "url": "http://127.0.0.1:61169/mcp" }
  }
}
```

With a token, add `"headers": { "Authorization": "Bearer <your token>" }` in the client's own secret configuration.

## Bitwig extension

```powershell
cd mcp-ts
npm run build:extension      # uses JAVA_HOME or ~/.jdks, and C:\Program Files\Bitwig Studio\bin\bitwig.jar (override: BITWIG_API_JAR)
```

Result: `build/BitwigMcpTs.bwextension` (service metadata and classes are checked by the script).

Install:
1. Copy `build/BitwigMcpTs.bwextension` to `%USERPROFILE%\Documents\Bitwig Studio\Extensions\`.
2. In Bitwig: *Settings → Controllers → Add controller*, vendor **JeXTCy**, model **MCP Bridge TS**.
3. The controller console should print `MCP TS bridge listening on 127.0.0.1:41170`. The first port is the
   controller preference **Bridge base port** (category *MCP Bridge*, default 41170); a change rebinds the bridge at once,
   and the server's `BITWIG_BRIDGE_PORT` has to point into the same 10-port range.
4. Open (or create) a project whose name starts with `MCP TEST` for write tests.
5. Check: `GET http://127.0.0.1:61169/status` → `bridge.state = BITWIG_READY`, `bitwig.apiVersion`, `bitwig.hostVersion`.

## Tests

```powershell
cd mcp-ts
npm test                                   # build + unit, bridge and HTTP integration tests (mock + offline live adapter)
npm run build:extension                    # compiles the extension against bitwig.jar
npm start                                  # in a second terminal:
node scripts/mcp-http-check.mjs            # checks the running server through its real /mcp endpoint
node scripts/mcp-http-check.mjs --write    # plus a reversible live write (metronome toggle + restore) when Bitwig is connected
```

The test suite covers HTTP reachability, initialize, notifications/initialized, tools/list, bitwig_status,
bitwig_capabilities, a read, a validated write with independent readback, failed readback, behaviour without Bitwig,
timeout, invalid arguments, invalid session, SSE responses, direct JSON responses, Host/Origin checks and bearer auth.
Mock-based tests prove the server logic, not a live Bitwig connection.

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

## Not implemented (from the target catalog)

These names are **not** registered. The same list, with reasons, is returned by `bitwig_capability_matrix`.

| Catalog entry | Status | Reason |
|---|---|---|
| `bitwig_project_save` | unsupported | The control-surface API has no documented save method. Application.getAction(String) exists, but no action id for saving is documented, so it would be a guess. |
| `bitwig_device_macro_list / get / set` | unsupported | Device.getMacro(int) is deprecated in API 25; device macros are reached through remote controls (bitwig_device_parameter_*). |
| `bitwig_selection_set` | unsupported | Not a separate tool: selection changes go through bitwig_cursor_track_select and bitwig_cursor_device_select, each with readback. |
| `bitwig_arranger_clip_select / create` | unsupported | The API has no call to select or create an arranger clip; the arranger note tools work on the clip the user selected in Bitwig. |
| `bitwig_mixer_set` | unsupported | Not a separate tool: every mixer value has a dedicated write tool with its own readback (track volume/pan/mute/solo/arm, send, master, crossfade), so a combined setter would only duplicate them. |
| `routing (track input/output)` | unknown | Track.sourceSelector() and related routing APIs were not verified for safe readback; not implemented. |
| `bitwig_arrangement_get / write` | unsupported | The API exposes no arranger clip list or arranger clip creation/move; only cursor-clip editing of an existing arranger clip. Not implementable as specified. |
| `bitwig_browser_*` | partial | PopupBrowser exists; loading results needs careful verification. Planned for a later stage. |
| `bitwig_midi_input_list / output_list / send` | unsupported | A controller extension only sees the MIDI ports it declares (this extension declares none); the API does not enumerate system MIDI ports. |
| `bitwig_osc_status` | unknown | Host.getOscModule() exists, but OSC is outside this server's scope; not implemented. |
| `bitwig_clip_notes_read / write / delete, bitwig_note_create / update / delete / query` | partial | Not registered under these names. Notes are edited through the step grid of a cursor clip: bitwig_clip_notes_list, bitwig_clip_note_set / update / delete and bitwig_clip_notes_clear (launcher), bitwig_arranger_clip_* (arranger). No batch write; notes outside the 64-step x 128-key grid from the clip start are not reachable. |
| `bitwig_clip_update` | partial | Not a separate tool: the clip loop is set with bitwig_clip_loop_set / bitwig_arranger_clip_loop_set. Clip name and color setters were not verified with readback and are not implemented. |
| `bitwig_track_monitor` | partial | Registered as bitwig_track_monitor_get and bitwig_track_monitor_set (mode ids read from Bitwig at runtime). |

## Known limitations

* Windows can reserve TCP port ranges (Hyper-V / WinNAT, see `netsh interface ipv4 show excludedportrange protocol=tcp`;
  on the development machine 60995–61594 were reserved in December 2026). A reserved server port fails with
  `listen EACCES`: choose another one with `BITWIG_MCP_PORT`. The bridge defaults to 41170–41179, outside the usual
  ranges; if that range is reserved too, set the extension preference *Bridge base port* and `BITWIG_BRIDGE_PORT` to the
  same free value. The server never changes system settings.
* Tracks: 64-track main bank window from the first track; scenes / clip slots: 32-scene window.
* Track creation and scene creation/duplication return no handle in the API; verification is a count increase.
* Scene launch with no clips on that row cannot be verified and is reported as `BITWIG_READBACK_FAILED`.
* Transport position readback is only accepted while stopped (the position moves during playback).
* Events: the extension emits connection, project name, transport play/tempo, track name/mute/solo/arm, device count
  and on/off, clip-slot content and playing state, and note changes in the launcher and arranger cursor clips
  (`clip.note`). Values Bitwig reports in the first 2 s after the extension starts are initial values and are not sent.
  `bitwig_events_poll` reads the server's buffer of the last 500 events; `bitwig_event_subscribe` forwards matching
  events of one MCP session as `notifications/message` (logger `bitwig.events`), which needs the client's GET
  notification stream.
* Arranger clip notes (`bitwig_arranger_clip_*`) work on the arranger clip the user selected in Bitwig: the API can
  neither select nor create arranger clips. Writes name the track that clip must be on and are refused otherwise.
  Changing the loop length also changes the clip's play stop (seen live).
* Track monitor mode ids are not documented; `bitwig_track_monitor_get` reads them from Bitwig (live: OFF, AUTO, ON).
* The extension reports the project of the Bitwig tab it is bound to. In the live test (Bitwig 6.1, two open tabs) it kept
  reporting the first project until the tabs changed; check `bitwig_project_get` before writing. Writes are refused
  unless that project name matches `BITWIG_MCP_WRITE_PROJECT_PATTERN`.
* The bridge binds the first free port of *Bridge base port* … +9 (default 41170–41179); `bitwig_extension_status` returns `bridgePort` and `projectName`.
* Devices: top-level device chain only, 8 devices per track; remote controls: 8 per page of the selected device.
  Moving the device cursor changes Bitwig's visible selection, so it counts as a write (allowlist applies). In the live
  test, selecting a track also armed it (Bitwig's "arm follows selection" behaviour), and inserting a preset into a
  track with a default name renamed the track after the preset; both were restored by hand afterwards.
* `bitwig_device_parameter_reset` cannot prove that the value is the default (the API exposes no default value).
* Device insertion takes `.bwpreset` files only; Bitwig device UUIDs for `insertBitwigDevice` are not documented.
* Notes: launcher clips only, through one cursor clip with a grid of 64 steps x 128 keys from the clip start (default
  step 1/16 note, `bitwig_clip_step_size_set` changes it). Notes starting outside that grid are not listed. Selecting a
  clip changes Bitwig's selection and counts as a write. The note observer reports asynchronously; after a selection or
  grid change the server re-reads until the list stops changing. The step size itself has no Bitwig getter.

## Live verification status (2026-12-19, Bitwig Studio 6.1, API 25)

Run against the isolated project `MCP TEST TS Live 2026-12-19` (`scripts/mcp-http-check.mjs --write` 11/11,
`scripts/live-write-check.mjs`). Every write listed as verified was confirmed by an independent readback from Bitwig.

* Verified live: bridge handshake and auto-reconnect after an extension reload, `bitwig_status`,
  `bitwig_extension_status`, `bitwig_project_get`, `bitwig_transport_get`, `bitwig_tempo_set` (123.5 and back),
  `bitwig_metronome_set` (on, then restored), `bitwig_transport_loop_set`, `bitwig_transport_position_set`,
  `bitwig_transport_stop`, `bitwig_track_list`, `bitwig_track_get`, `bitwig_track_create`, `bitwig_track_name_set`,
  `bitwig_track_mute`, `bitwig_track_solo`, `bitwig_track_arm`, `bitwig_track_volume_set`, `bitwig_track_color_set`,
  `bitwig_track_delete`, `bitwig_scene_list`, `bitwig_scene_create`, `bitwig_track_clip_slots_list`,
  `bitwig_clip_create`, `bitwig_clip_delete`, `bitwig_clip_stop` (nothing was playing, so only trivially), and the
  write guard (`BITWIG_PERMISSION_DENIED` on a non-test project).
* `bitwig_track_pan_set`: first failed live (pan stayed at center). Cause: `SettableRangedValue.set(double)` honours the
  controller take-over mode, which is "pick-up" in these Bitwig settings, so the value was never applied. Volume and pan
  now use `setImmediately(double)` (API 4); re-verified live: pan 0.25 → -50.0 %, 0.75 → 50.0 %, back to 0.5,
  volume 0.3 → -25.4 dB and back.
* First failed live with an inactive engine (reported as `BITWIG_READBACK_FAILED`, never as success):
  `bitwig_transport_play` and `bitwig_clip_launch`; both verified later with the engine on (see below).
* Not run live yet: `bitwig_track_volume_get`/`pan_get`/`color_get` (the record, transport-control, scene and
  track-update tools were verified later, see "With an active audio engine"),
  `bitwig_capability_matrix` (runs without Bitwig), `bitwig_readback_verify` (ran; reported the pan mismatch correctly).

### Stage 2a (mixer, cue markers) – live 2026-12-20

Verified live with readback in the same test project: `bitwig_send_list`, `bitwig_send_set` (0.3 → -31.4 dB and back; Bitwig also switched the send from disabled to enabled), `bitwig_return_track_list`, `bitwig_master_get`, `bitwig_master_set` (volume 0.6 → -7.3 dB and back), `bitwig_crossfade_get`, `bitwig_crossfade_set` (0.2 → -60.0 % and back), `bitwig_mixer_get`, `bitwig_arrangement_marker_list`, `bitwig_arrangement_marker_create` (at beat 12 with name), `bitwig_arrangement_marker_update` (rename + move to beat 20, verified separately), `bitwig_arrangement_marker_delete`. Not run live: `bitwig_send_get`, `bitwig_return_track_get` (both reuse the verified list reads).

### Stage 2b (devices, selection, remote controls) – live 2026-12-20

Verified live with readback in the same test project: `bitwig_device_list`, `bitwig_device_insert_preset`
(a `.bwpreset` from the user library, device count 0 → 1), `bitwig_device_enable` (bypass and back),
`bitwig_cursor_device_select`, `bitwig_device_parameter_list`, `bitwig_device_parameter_get`,
`bitwig_device_parameter_set` (Tone Hi 0 → 0.6 → 0), `bitwig_device_parameter_reset` (value unchanged, reported as
`changed: false`), `bitwig_device_delete` (count 1 → 0), `bitwig_cursor_track_select`, `bitwig_selection_get`.
Not run live: `bitwig_device_get`, `bitwig_track_devices_list` (both reuse the verified list read),
`bitwig_cursor_track_get`, `bitwig_cursor_device_get` (parts of the verified `cursor.get` read).

### Stage 2c (launcher clip notes) – live 2026-12-20

Verified live with readback in the same test project, in a clip created for the test and deleted afterwards:
`bitwig_clip_select`, `bitwig_clip_get`, `bitwig_clip_note_set` (C3 at step 0, 0.5 beats, velocity 100; E3 at step 4),
`bitwig_clip_notes_list`, `bitwig_clip_note_update` (velocity 0.4, 1 beat, muted), `bitwig_clip_loop_set` (length 2,
loop off, then back to 4 and on), `bitwig_clip_note_delete`, `bitwig_clip_notes_clear`, `bitwig_clip_step_size_set`
(0.5 and back; first run showed stale step numbers because the observer lags, fixed by re-reading until stable).

### Stage 2d (events, track monitor) – live 2026-12-20

Verified live in the same test project: `bitwig_event_subscribe` (`track.*`) then muting and unmuting track 0 delivered
both `track.mute` events to the MCP client as notifications; `bitwig_event_unsubscribe`; `bitwig_events_poll` returned
the same two events. `bitwig_track_monitor_get` (ids OFF, AUTO, ON), `bitwig_track_monitor_set` (AUTO → ON → AUTO, each
verified by readback; an unknown id is refused with `BITWIG_INVALID_ARGUMENT`).

### Stage 2e (arranger clip notes) – live 2026-12-20

An arranger clip was created and selected by hand in the test project (Bitwig has no API for that), then:
`bitwig_arranger_clip_get`, `bitwig_arranger_clip_note_set` (C3 and G3), refusal for a wrong track
(`BITWIG_INVALID_ID`), `bitwig_arranger_clip_note_update` (velocity 0.3, muted), `bitwig_arranger_clip_notes_list`,
`bitwig_arranger_clip_loop_set` (2 beats on, back to 4 beats off), `bitwig_arranger_clip_note_delete`,
`bitwig_arranger_clip_notes_clear`, each verified by readback; the launcher cursor clip stayed untouched. The test clip
was deleted by hand afterwards and the play position reset.

### More events – live 2026-12-20

With a subscription to `device.*`, `clipslot.*` and `clip.note`, these actions in the test project arrived at the MCP
client as notifications, in order: clip created (`clipslot.content` true), note written (`clip.note` present), preset
inserted (`device.count` 1), device bypassed (`device.enabled` false), device deleted (`device.count` 0), clip deleted
(`clipslot.content` false, then `clip.note` present false). The project was restored afterwards.

### With an active audio engine – live 2026-12-20

The engine of the test project was switched on (this stops the engine of the other open project). Verified with
readback: `bitwig_transport_play` and `bitwig_transport_stop`, `bitwig_transport_control` (play, stop; record without
confirm refused), `bitwig_transport_record` (on and off), `bitwig_clip_launch` (queued, then playing),
`bitwig_clip_stop` (stop queued), `bitwig_scene_launch`, `bitwig_scene_duplicate` (scene count +1),
`bitwig_scene_delete` (new; a wrong expectedName is refused), `bitwig_track_update` (mute, volume, pan and back).

Findings:
* `Transport.record()` switched on while stopped also starts playback and records on armed tracks: a short audio clip
  was recorded on the armed audio track and deleted by hand. Switching record off leaves playback running.
* After playback stops, Bitwig keeps reporting the stop position, but its start position is unchanged; setting that
  start position sends no update, so the first `bitwig_transport_position_set` to 0 failed its readback.
  The tool now moves via target+1 beat in that case and reports `viaNudge: true`.
* The duplicate of scene 0 is inserted at index 1; Bitwig renumbers default scene names by position.
