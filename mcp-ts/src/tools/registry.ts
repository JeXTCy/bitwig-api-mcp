import { z } from "zod";
import { clipTools } from "./clips.js";
import { deviceTools } from "./devices.js";
import { markerTools } from "./markers.js";
import { mixerTools } from "./mixer.js";
import { sceneTools } from "./scenes.js";
import { statusTools } from "./status.js";
import { trackTools } from "./tracks.js";
import { transportTools } from "./transport.js";
import type { CapabilityRow, NotImplementedEntry, RegistrySummary, ToolDefinition } from "./types.js";

/**
 * Catalog entries evaluated against the local API (bitwig.jar / Javadoc, API 25) and deliberately not exposed.
 * Each has a concrete reason; none of them appears in tools/list.
 */
export const NOT_IMPLEMENTED: NotImplementedEntry[] = [
  { name: "bitwig_project_save", area: "project", status: "unsupported", reason: "The control-surface API has no documented save method. Application.getAction(String) exists, but no action id for saving is documented, so it would be a guess." },
  { name: "bitwig_track_monitor", area: "tracks", status: "unknown", reason: "Track.monitorMode() is a SettableEnumValue whose valid value strings are not documented locally; not implemented until they are read from EnumDefinition at runtime.", bitwigMethods: ["Track.monitorMode()"] },
  { name: "bitwig_clip_get / bitwig_clip_update", area: "clip-launcher", status: "partial", reason: "Needs a cursor clip (Track.createLauncherCursorClip) bound per slot. Planned for stage 2." },
  { name: "bitwig_clip_notes_read / write / delete, bitwig_note_*", area: "notes", status: "partial", reason: "Clip.setStep/clearStep/addNoteStepObserver work on a step grid of a cursor clip; implemented in stage 2 with per-region readback." },
  { name: "bitwig_device_macro_list / get / set", area: "devices", status: "unsupported", reason: "Device.getMacro(int) is deprecated in API 25; device macros are reached through remote controls (bitwig_device_parameter_*).", bitwigMethods: ["Device.getMacro(int)"] },
  { name: "bitwig_selection_set", area: "selection", status: "unsupported", reason: "Not a separate tool: selection changes go through bitwig_cursor_track_select and bitwig_cursor_device_select, each with readback." },
  { name: "bitwig_mixer_set", area: "mixer", status: "unsupported", reason: "Not a separate tool: every mixer value has a dedicated write tool with its own readback (track volume/pan/mute/solo/arm, send, master, crossfade), so a combined setter would only duplicate them." },
  { name: "routing (track input/output)", area: "mixer", status: "unknown", reason: "Track.sourceSelector() and related routing APIs were not verified for safe readback; not implemented." },
  { name: "bitwig_arrangement_get / write", area: "arranger", status: "unsupported", reason: "The API exposes no arranger clip list or arranger clip creation/move; only cursor-clip editing of an existing arranger clip. Not implementable as specified." },
  { name: "bitwig_browser_*", area: "browser", status: "partial", reason: "PopupBrowser exists; loading results needs careful verification. Planned for a later stage." },
  { name: "bitwig_midi_input_list / output_list / send", area: "midi", status: "unsupported", reason: "A controller extension only sees the MIDI ports it declares (this extension declares none); the API does not enumerate system MIDI ports." },
  { name: "bitwig_osc_status", area: "osc", status: "unknown", reason: "Host.getOscModule() exists, but OSC is outside this server's scope; not implemented." },
  { name: "bitwig_event_subscribe / unsubscribe", area: "events", status: "partial", reason: "The bridge buffers extension events (transport, tracks, connection); exposing them as MCP notifications is planned for stage 2. Current events are visible in GET /status." },
];

export class ToolRegistry {
  readonly tools: ReadonlyArray<ToolDefinition>;

  constructor(tools: ToolDefinition[] = [...statusTools, ...transportTools, ...trackTools, ...sceneTools, ...clipTools, ...mixerTools, ...markerTools, ...deviceTools]) {
    const seen = new Set<string>();
    for (const tool of tools) {
      if (seen.has(tool.name)) throw new Error(`Duplicate tool name ${tool.name}`);
      if (!/^bitwig_[a-z0-9_]+$/.test(tool.name)) throw new Error(`Invalid tool name ${tool.name}`);
      seen.add(tool.name);
    }
    this.tools = tools;
  }

  get count(): number {
    return this.tools.length;
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.find((tool) => tool.name === name);
  }

  /** JSON Schema of every tool input, generated from the same zod shapes the server validates with. */
  jsonSchemas(): Record<string, unknown> {
    return Object.fromEntries(this.tools.map((tool) => [tool.name, z.toJSONSchema(z.object(tool.inputSchema))]));
  }

  capabilityMatrix(): CapabilityRow[] {
    const rows: CapabilityRow[] = this.tools.map((tool) => ({
      name: tool.name,
      kind: "tool",
      status: tool.capability.status,
      area: tool.capability.area,
      bitwigTypes: tool.capability.bitwigTypes,
      bitwigMethods: tool.capability.bitwigMethods,
      apiVersion: tool.capability.apiVersion,
      read: tool.capability.read,
      write: tool.capability.write,
      events: tool.capability.events,
      readback: tool.capability.readback,
      limitations: tool.capability.limitations,
      reason: null,
    }));
    for (const entry of NOT_IMPLEMENTED) {
      rows.push({
        name: entry.name,
        kind: "not_implemented",
        status: entry.status,
        area: entry.area,
        bitwigTypes: entry.bitwigTypes ?? [],
        bitwigMethods: entry.bitwigMethods ?? [],
        apiVersion: null,
        read: false,
        write: false,
        events: false,
        readback: false,
        limitations: [],
        reason: entry.reason,
      });
    }
    return rows;
  }

  summary(): RegistrySummary {
    return { toolCount: this.count, toolNames: this.tools.map((tool) => tool.name), capabilityMatrix: () => this.capabilityMatrix() };
  }
}
