//! Tool registry and the runtime capability matrix.
use super::{CapStatus, ToolDef};
use regex::Regex;
use serde_json::{Value, json};
use std::collections::HashMap;

/// Catalog entry evaluated against the local API (bitwig.jar / Javadoc, API 25) and deliberately not exposed as a tool.
pub struct NotImplemented {
    pub name: &'static str,
    pub area: &'static str,
    pub status: CapStatus,
    pub reason: &'static str,
    pub bitwig_methods: &'static [&'static str],
}

pub const NOT_IMPLEMENTED: &[NotImplemented] = &[
    NotImplemented {
        name: "bitwig_project_save",
        area: "project",
        status: CapStatus::Unsupported,
        reason: "The control-surface API has no documented save method. Application.getAction(String) exists, but no action id for saving is documented, so it would be a guess.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_device_macro_list / get / set",
        area: "devices",
        status: CapStatus::Unsupported,
        reason: "Device.getMacro(int) is deprecated in API 25; device macros are reached through remote controls (bitwig_device_parameter_*).",
        bitwig_methods: &["Device.getMacro(int)"],
    },
    NotImplemented {
        name: "bitwig_selection_set",
        area: "selection",
        status: CapStatus::Unsupported,
        reason: "Not a separate tool: selection changes go through bitwig_cursor_track_select and bitwig_cursor_device_select, each with readback.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_arranger_clip_select / create",
        area: "notes",
        status: CapStatus::Unsupported,
        reason: "The API has no call to select or create an arranger clip; the arranger note tools work on the clip the user selected in Bitwig.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_mixer_set",
        area: "mixer",
        status: CapStatus::Unsupported,
        reason: "Not a separate tool: every mixer value has a dedicated write tool with its own readback (track volume/pan/mute/solo/arm, send, master, crossfade), so a combined setter would only duplicate them.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "routing (track input/output)",
        area: "mixer",
        status: CapStatus::Unknown,
        reason: "Track.sourceSelector() and related routing APIs were not verified for safe readback; not implemented.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_arrangement_get / write",
        area: "arranger",
        status: CapStatus::Unsupported,
        reason: "The API exposes no arranger clip list or arranger clip creation/move; only cursor-clip editing of an existing arranger clip. Not implementable as specified.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_browser_*",
        area: "browser",
        status: CapStatus::Partial,
        reason: "PopupBrowser exists; loading results needs careful verification. Planned for a later stage.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_midi_input_list / output_list / send",
        area: "midi",
        status: CapStatus::Unsupported,
        reason: "A controller extension only sees the MIDI ports it declares (this extension declares none); the API does not enumerate system MIDI ports.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_osc_status",
        area: "osc",
        status: CapStatus::Unknown,
        reason: "Host.getOscModule() exists, but OSC is outside this server's scope; not implemented.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_clip_notes_read / write / delete, bitwig_note_create / update / delete / query",
        area: "notes",
        status: CapStatus::Partial,
        reason: "Not registered under these names. Notes are edited through the step grid of a cursor clip: bitwig_clip_notes_list, bitwig_clip_note_set / update / delete and bitwig_clip_notes_clear (launcher), bitwig_arranger_clip_* (arranger). No batch write; notes outside the 64-step x 128-key grid from the clip start are not reachable.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_clip_update",
        area: "clips",
        status: CapStatus::Partial,
        reason: "Not a separate tool: the clip loop is set with bitwig_clip_loop_set / bitwig_arranger_clip_loop_set. Clip name and color setters were not verified with readback and are not implemented.",
        bitwig_methods: &[],
    },
    NotImplemented {
        name: "bitwig_track_monitor",
        area: "tracks",
        status: CapStatus::Partial,
        reason: "Registered as bitwig_track_monitor_get and bitwig_track_monitor_set (mode ids read from Bitwig at runtime).",
        bitwig_methods: &[],
    },
];

pub struct Registry {
    tools: Vec<ToolDef>,
    index: HashMap<String, usize>,
}

impl Registry {
    /// Builds a registry; fails on duplicate or malformed tool names.
    pub fn new(tools: Vec<ToolDef>) -> Result<Registry, String> {
        let name_re = Regex::new("^bitwig_[a-z0-9_]+$").expect("valid regex");
        let mut index = HashMap::new();
        for (i, tool) in tools.iter().enumerate() {
            if !name_re.is_match(&tool.name) {
                return Err(format!("Invalid tool name {}", tool.name));
            }
            if index.insert(tool.name.clone(), i).is_some() {
                return Err(format!("Duplicate tool name {}", tool.name));
            }
        }
        Ok(Registry { tools, index })
    }

    /// The registry with every tool of this server.
    pub fn with_all_tools() -> Registry {
        Registry::new(super::all_tools()).expect("built-in tool names are valid and unique")
    }

    pub fn tools(&self) -> &[ToolDef] {
        &self.tools
    }

    pub fn get(&self, name: &str) -> Option<&ToolDef> {
        self.index.get(name).map(|i| &self.tools[*i])
    }

    pub fn count(&self) -> usize {
        self.tools.len()
    }

    pub fn names(&self) -> Vec<String> {
        self.tools.iter().map(|t| t.name.clone()).collect()
    }

    /// One row per tool plus one per not-implemented catalog entry.
    pub fn capability_matrix(&self) -> Vec<Value> {
        let mut rows: Vec<Value> = self
            .tools
            .iter()
            .map(|tool| {
                let c = &tool.capability;
                json!({
                    "name": tool.name,
                    "kind": "tool",
                    "status": c.status,
                    "area": c.area,
                    "bitwigTypes": c.bitwig_types,
                    "bitwigMethods": c.bitwig_methods,
                    "apiVersion": c.api_version,
                    "read": c.read,
                    "write": c.write,
                    "events": c.events,
                    "readback": c.readback,
                    "limitations": c.limitations,
                    "reason": null,
                })
            })
            .collect();
        for entry in NOT_IMPLEMENTED {
            rows.push(json!({
                "name": entry.name,
                "kind": "not_implemented",
                "status": entry.status,
                "area": entry.area,
                "bitwigTypes": [],
                "bitwigMethods": entry.bitwig_methods,
                "apiVersion": null,
                "read": false,
                "write": false,
                "events": false,
                "readback": false,
                "limitations": [],
                "reason": entry.reason,
            }));
        }
        rows
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tools::{ToolKind, schema::validate};

    #[test]
    fn rejects_duplicates_and_bad_names() {
        let a = ToolDef::new("bitwig_a", "A", ToolKind::Read);
        assert!(Registry::new(vec![a.clone(), a.clone()]).is_err());
        assert!(Registry::new(vec![ToolDef::new("Bitwig-A", "A", ToolKind::Read)]).is_err());
    }

    #[test]
    fn every_tool_is_well_formed() {
        let registry = Registry::with_all_tools();
        for tool in registry.tools() {
            assert!(
                !tool.description.is_empty(),
                "{} has no description",
                tool.name
            );
            assert_eq!(tool.input["type"], "object", "{}", tool.name);
            if tool.kind == ToolKind::Write {
                assert!(
                    tool.capability.write && tool.capability.readback,
                    "{} must declare write + readback",
                    tool.name
                );
            }
            // The empty object passes when nothing is required.
            let required = tool
                .input
                .get("required")
                .and_then(Value::as_array)
                .map_or(0, Vec::len);
            assert_eq!(
                validate(&tool.input, &json!({}), "").is_ok(),
                required == 0,
                "{}",
                tool.name
            );
        }
        let matrix = registry.capability_matrix();
        assert_eq!(matrix.len(), registry.count() + NOT_IMPLEMENTED.len());
    }
}
