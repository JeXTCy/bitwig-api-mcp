# MCP-Tools

62 registrierte Tools. Streamable HTTP (stateless, JSON response mode); offizielle SDK-Initialisierung benutzen. Ressourcen bitwig://status und bitwig://capabilities. Offline-Inventur ist verfügbar; schreibende Tools ohne Extension liefern EXTENSION_NOT_CONNECTED.

## bitwig_get_capabilities

API-Inventur und tatsächliche Runtime-Anbindung. API-Verfügbarkeit ist kein Live-Test. Offline liefert die Inventur keine Verbindungsevidenz.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "area": {
      "type": "string"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 100,
      "type": "integer",
      "minimum": 1,
      "maximum": 200
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## bitwig_get_session_snapshot

Beobachteten Projektzustand lesen. Enthält angelegte API-Objektfenster, nicht die gesamte serialisierte bwproject-Datei. prefix begrenzt Umfang.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "prefix": {
      "default": "",
      "type": "string"
    }
  },
  "required": [
    "prefix"
  ],
  "additionalProperties": false
}
```

## bitwig_move_device

Ein konkretes Gerät innerhalb einer Chain oder zwischen Tracks/Layern/Pads/FX-Slots verschieben. Quelle und Ziel besitzen getrennte gepinnte Bindungen. Einfügeindex gilt vor Move (0..Zielanzahl). Prüft Quell-/Zielinventur und Controller-Vorbedingungen; Erfolg erst nach exakten unabhängigen Chain-Differenzen und beobachteter Objektgleichheit des verschobenen Geräts am Ziel. Eigenen Nachfahren als Ziel ablehnen. confirm=true, dryRun verändert keine Inhalte; unbekannte Ausführung nicht wiederholen. Routen danach frisch lesen; kein globales Undo.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "route": {
      "minItems": 1,
      "maxItems": 33,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "container": {
            "oneOf": [
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "const": "slot"
                  },
                  "name": {
                    "type": "string"
                  }
                },
                "required": [
                  "kind",
                  "name"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "layer",
                      "pad"
                    ]
                  },
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 9007199254740991
                  },
                  "name": {
                    "type": "string"
                  },
                  "channelId": {
                    "type": "string",
                    "minLength": 1
                  }
                },
                "required": [
                  "kind",
                  "index",
                  "name",
                  "channelId"
                ],
                "additionalProperties": false
              }
            ]
          }
        },
        "required": [
          "index",
          "name",
          "type"
        ],
        "additionalProperties": false
      }
    },
    "destination": {
      "type": "object",
      "properties": {
        "track": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "index": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            },
            "name": {
              "type": "string"
            },
            "nameMatch": {
              "default": "exact",
              "type": "string",
              "enum": [
                "exact",
                "normalized"
              ]
            }
          },
          "required": [
            "nameMatch"
          ],
          "additionalProperties": false
        },
        "parentRoute": {
          "default": [],
          "anyOf": [
            {
              "minItems": 1,
              "maxItems": 33,
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 9007199254740991
                  },
                  "name": {
                    "type": "string"
                  },
                  "type": {
                    "type": "string"
                  },
                  "container": {
                    "oneOf": [
                      {
                        "type": "object",
                        "properties": {
                          "kind": {
                            "type": "string",
                            "const": "slot"
                          },
                          "name": {
                            "type": "string"
                          }
                        },
                        "required": [
                          "kind",
                          "name"
                        ],
                        "additionalProperties": false
                      },
                      {
                        "type": "object",
                        "properties": {
                          "kind": {
                            "type": "string",
                            "enum": [
                              "layer",
                              "pad"
                            ]
                          },
                          "index": {
                            "type": "integer",
                            "minimum": 0,
                            "maximum": 9007199254740991
                          },
                          "name": {
                            "type": "string"
                          },
                          "channelId": {
                            "type": "string",
                            "minLength": 1
                          }
                        },
                        "required": [
                          "kind",
                          "index",
                          "name",
                          "channelId"
                        ],
                        "additionalProperties": false
                      }
                    ]
                  }
                },
                "required": [
                  "index",
                  "name",
                  "type"
                ],
                "additionalProperties": false
              }
            },
            {
              "minItems": 0,
              "maxItems": 0,
              "type": "array",
              "items": {
                "not": {}
              }
            }
          ]
        },
        "container": {
          "oneOf": [
            {
              "type": "object",
              "properties": {
                "kind": {
                  "type": "string",
                  "const": "slot"
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "kind",
                "name"
              ],
              "additionalProperties": false
            },
            {
              "type": "object",
              "properties": {
                "kind": {
                  "type": "string",
                  "enum": [
                    "layer",
                    "pad"
                  ]
                },
                "index": {
                  "type": "integer",
                  "minimum": 0,
                  "maximum": 9007199254740991
                },
                "name": {
                  "type": "string"
                },
                "channelId": {
                  "type": "string",
                  "minLength": 1
                }
              },
              "required": [
                "kind",
                "index",
                "name",
                "channelId"
              ],
              "additionalProperties": false
            }
          ]
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "track",
        "parentRoute",
        "index"
      ],
      "additionalProperties": false
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "route",
    "destination",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_select_device_route

Gerät über eine frisch gelesene route aus bitwig_list_device_tree eindeutig intern auswählen. Jede Ebene prüft Index, Name/Typ und Layer-/Pad-Channel-ID bzw. Slotnamen, dann unabhängige Objektgleichheit über einen zweiten gepinnten Cursor. Der primäre Cursor bleibt gepinnt; kein Projektinhalt wird geändert. Gibt cursorDevice und frischen Kontext zurück; danach generische API-Reads/Writes mit Kontext und Vorwertschutz verwenden.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "route": {
      "minItems": 1,
      "maxItems": 33,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "container": {
            "oneOf": [
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "const": "slot"
                  },
                  "name": {
                    "type": "string"
                  }
                },
                "required": [
                  "kind",
                  "name"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "layer",
                      "pad"
                    ]
                  },
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 9007199254740991
                  },
                  "name": {
                    "type": "string"
                  },
                  "channelId": {
                    "type": "string",
                    "minLength": 1
                  }
                },
                "required": [
                  "kind",
                  "index",
                  "name",
                  "channelId"
                ],
                "additionalProperties": false
              }
            ]
          }
        },
        "required": [
          "index",
          "name",
          "type"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "track",
    "route"
  ],
  "additionalProperties": false
}
```

## bitwig_list_tracks

Alle echten Tracks mit Channel-ID, globalem Index und Namen über Bank-Paging lesen. Namensduplikate werden nicht zusammengefasst.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_get_track_selection

Tatsächliche Editor-/Mixer-Track-Auswahl und primären Track unabhängig vom internen Ziel-Cursor lesen. Öffentliche Selection-Callbacks, separater followSelection-Cursor und vollständige Track-ID-Inventur inklusive Master über Paging. Mehrfachauswahl als konkrete IDs; unbekannte Beobachtungen sind Fehler, keine erfundenen false-Werte. Kein atomarer UI-Snapshot.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_select_track

Eindeutigen Track einschließlich Master im Editor oder Mixer auswählen. expectedName und confirm=true erforderlich; Controller-Vorbedingungen prüfen Projekt/Anzahl/Channel-ID/Name/Existenz vor Dispatch. Erfolg erst bei tatsächlichem Selection-Callback mit neuer Revision, für Editor zusätzlich unabhängigem primärem Track, danach separater vollständiger Auswahl-Inventur. Mehrfachauswahl zurückgeben, keine exklusive Auswahl behaupten. dryRun wählt nichts aus; unbekannte Ausführung nicht wiederholen.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "expectedName": {
      "type": "string"
    },
    "mode": {
      "default": "editor",
      "type": "string",
      "enum": [
        "editor",
        "mixer"
      ]
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "expectedName",
    "mode",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_list_track_tree

Root-/Group-/FX-Track-Hierarchie über native init-Banks und Paging lesen. Jede Track-ID mit unmittelbarem Parent, lokaler Position und ID-Route; Groups auch geschlossen traversieren. Vollständige ID-/Name-/Typ-/Mixer-Abdeckung gegen getrennte flache Inventur prüfen. maxDepth/maxNodes begrenzen Arbeit; complete=false und verified=false bei Limit. Master separat. Interne Cursor-/Banknavigation, keine Inhaltsänderung; keine atomare Gesamtprojektaufnahme.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "maxDepth": {
      "default": 32,
      "type": "integer",
      "minimum": 0,
      "maximum": 64
    },
    "maxNodes": {
      "default": 10000,
      "type": "integer",
      "minimum": 1,
      "maximum": 100000
    }
  },
  "required": [
    "maxDepth",
    "maxNodes"
  ],
  "additionalProperties": false
}
```

## bitwig_duplicate_track

Eindeutigen Nicht-Master-Track samt Inhalt nativ direkt nach Quelle kopieren. expectedName/confirm erforderlich; neue Channel-ID und exakte Reihenfolge, Erhalt bestehender Tracks, unveränderter Quellinhalt und beobachtete Mixer-/Track-Werte, rekursive Geräte/Parameter sowie Launcher-Slots separat vergleichen. Arm-Umschaltung melden. Group-Child-Inventur noch unvollständig: vor Mutation ablehnen. Kein vollständiger Plugin-/Arranger-/Noten-/Automation-/Routing-State- oder Undo-Nachweis. Bei unbekannter Ausführung nicht wiederholen.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "expectedName": {
      "type": "string"
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 256
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "expectedName",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_duplicate_device

Gerät über frisch gelesene route duplizieren, auch in Layern/Pads/FX-Slots. Native afterDeviceInsertionPoint.copyDevices fügt genau nach dem gepinnten Quellgerät ein. Track-/Projekt-/Name-/Typ-/Position-/Equals-/Count-Vorbedingungen im Controller-Thread; Erfolg erst bei unabhängiger Chain-Inventur mit Anzahl +1 und exakter Reihenfolge/Name/Typ/Enabled/Plugin-Merkmalen. confirm=true; dryRun kopiert nichts. Ergebnisroute nach Änderungen neu inventarisieren; kein vollständiger Plugin-State-Vergleich.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "route": {
      "minItems": 1,
      "maxItems": 33,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "container": {
            "oneOf": [
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "const": "slot"
                  },
                  "name": {
                    "type": "string"
                  }
                },
                "required": [
                  "kind",
                  "name"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "layer",
                      "pad"
                    ]
                  },
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 9007199254740991
                  },
                  "name": {
                    "type": "string"
                  },
                  "channelId": {
                    "type": "string",
                    "minLength": 1
                  }
                },
                "required": [
                  "kind",
                  "index",
                  "name",
                  "channelId"
                ],
                "additionalProperties": false
              }
            ]
          }
        },
        "required": [
          "index",
          "name",
          "type"
        ],
        "additionalProperties": false
      }
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "route",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_delete_device

Explizites Gerät über frisch gelesene route samt Inhalt löschen, auch verschachtelt. Destruktiv, confirm=true. Gepinnter Prüf-Cursor, Controller-Vorbedingungen und späterer Chain-Read müssen Anzahl -1 sowie exakten Erhalt der übrigen Gerätefolge/Name/Typ/Enabled/Plugin-Eigenschaften bestätigen. dryRun löscht nichts. Kein automatisches Undo; fehlgeschlagenen Readback nicht durch erneute Löschung behandeln.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "route": {
      "minItems": 1,
      "maxItems": 33,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 9007199254740991
          },
          "name": {
            "type": "string"
          },
          "type": {
            "type": "string"
          },
          "container": {
            "oneOf": [
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "const": "slot"
                  },
                  "name": {
                    "type": "string"
                  }
                },
                "required": [
                  "kind",
                  "name"
                ],
                "additionalProperties": false
              },
              {
                "type": "object",
                "properties": {
                  "kind": {
                    "type": "string",
                    "enum": [
                      "layer",
                      "pad"
                    ]
                  },
                  "index": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 9007199254740991
                  },
                  "name": {
                    "type": "string"
                  },
                  "channelId": {
                    "type": "string",
                    "minLength": 1
                  }
                },
                "required": [
                  "kind",
                  "index",
                  "name",
                  "channelId"
                ],
                "additionalProperties": false
              }
            ]
          }
        },
        "required": [
          "index",
          "name",
          "type"
        ],
        "additionalProperties": false
      }
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "route",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_get_track

Track eindeutig über Channel-ID, Index oder exakten Namen auflösen und Mixer-/Clip-Fenster lesen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track"
  ],
  "additionalProperties": false
}
```

## bitwig_create_track

Audio-, Instrument- oder Effect-Track über öffentliche Application-API anlegen. position=-1 hängt an; Effect-Position bezieht sich auf die FX-Liste. Neue Channel-ID, Typ, Anzahl und Erhalt aller vorherigen IDs prüfen, danach optional benennen. Bitwig kann vorhandene Arm-Zustände umschalten; existingArmChanges meldet beobachtete Änderungen. confirm=true; dryRun erzeugt keinen Track. Kein automatisches Undo.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "type": {
      "type": "string",
      "enum": [
        "audio",
        "instrument",
        "effect"
      ]
    },
    "position": {
      "default": -1,
      "type": "integer",
      "minimum": -1,
      "maximum": 9007199254740991
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 256
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "type",
    "position",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_delete_track

Explizite Channel-ID mit erwartetem Namen löschen, Master gesperrt. Destruktiv: Track samt Inhalt wird entfernt. confirm=true. Controller-Vorbedingungen prüfen ID/Name/Existenz/Projekt/Bank-Anzahl; späterer Inventur-Read muss Ziel-ID-Abwesenheit, Anzahl -1 und Erhalt aller anderen IDs bestätigen. dryRun löscht nichts. Kein automatisches Undo.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "trackId": {
      "type": "string",
      "minLength": 1
    },
    "expectedName": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "trackId",
    "expectedName",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_set_track_property

Track-Eigenschaft mit Observer-Readback setzen. Volume/Pan: normalized 0..1; raw-Bereich undefiniert. Natürliche Werte brauchen belegte mapping oder resolveNatural=true plus confirm=true: begrenzte Display-Suche bei stummem Zieltrack und ausgeschalteter Automation. Zwischenwerte werden gesetzt; Rücksetzen bei Fehler wird geprüft. relative=true erlaubt Delta, z.B. -1 dB. dryRun schreibt nicht.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "property": {
      "type": "string",
      "enum": [
        "volume",
        "pan",
        "mute",
        "solo",
        "arm",
        "monitor",
        "autoMonitor",
        "isActivated",
        "name",
        "monitorMode",
        "isGroupExpanded",
        "color"
      ]
    },
    "value": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "type": "string"
        },
        {
          "type": "boolean"
        },
        {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      ]
    },
    "mode": {
      "default": "normalized",
      "type": "string",
      "enum": [
        "normalized",
        "raw"
      ]
    },
    "mapping": {
      "type": "object",
      "properties": {
        "unit": {
          "type": "string",
          "enum": [
            "hz",
            "db",
            "ms",
            ":1",
            "bpm"
          ]
        },
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        },
        "scale": {
          "type": "string",
          "enum": [
            "linear",
            "log"
          ]
        }
      },
      "required": [
        "unit",
        "min",
        "max",
        "scale"
      ],
      "additionalProperties": false
    },
    "relative": {
      "default": false,
      "type": "boolean"
    },
    "resolveNatural": {
      "default": false,
      "type": "boolean"
    },
    "confirm": {
      "default": false,
      "type": "boolean"
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "transactionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "track",
    "property",
    "value",
    "mode",
    "relative",
    "resolveNatural",
    "confirm",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_get_mixer_state

Alle Track-Mixerwerte über Paging, aktuelles Detailfenster und Master lesen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_list_devices

Alle Top-Level-Devices eines eindeutig aufgelösten Tracks über Paging lesen. Device-ID ist kontextgebunden. Verschachtelte Chains über API-Handles erkunden.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track"
  ],
  "additionalProperties": false
}
```

## bitwig_list_device_tree

Geräte-Kette eines expliziten Tracks rekursiv lesen: Layers, Drum-Pads und benannte FX-/Device-Slots, mit Bank-Paging. Gepinnter Prüf-Cursor bestätigt echte Objektgleichheit vor Bindungswechseln. Optional alle direkten Parameter. maxDepth/maxNodes begrenzen Arbeit; complete=false und limits kennzeichnen abgeschnittene Inventur. Routes sind Kontextadressen, keine dauerhaften Bitwig-UUIDs. Cursor-/Banknavigation ohne Projektinhalte zu verändern; kein atomarer Snapshot.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "maxDepth": {
      "default": 16,
      "type": "integer",
      "minimum": 0,
      "maximum": 32
    },
    "maxNodes": {
      "default": 256,
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "includeParameters": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "maxDepth",
    "maxNodes",
    "includeParameters"
  ],
  "additionalProperties": false
}
```

## bitwig_get_device

Ein Device eindeutig auflösen und seinen echten Zustand lesen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "device": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track",
    "device"
  ],
  "additionalProperties": false
}
```

## bitwig_list_device_parameters

Alle vom Device gemeldeten direkten Parameter-IDs und beobachteten Namen/Werte lesen. Keine Remote-Control-8er-Begrenzung. Unbekannte Skalen bleiben unbekannt.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "device": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track",
    "device"
  ],
  "additionalProperties": false
}
```

## bitwig_get_parameter

Parameter über direkte ID, Listenindex oder exakten Namen auflösen; bei Mehrdeutigkeit Fehler.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "device": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "parameter": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track",
    "device",
    "parameter"
  ],
  "additionalProperties": false
}
```

## bitwig_set_parameter

Direkten Device-Parameter setzen und Observer prüfen. normalized 0..1 oder Einheit mit belegter mapping. Alternativ resolveNatural=true/confirm=true: begrenzte Suche aus echten Displays, nur bei stummem Track und ausgeschalteter Automation; keine erfundene Kurve. Mehrere Zwischenwerte, strikter Endvergleich, geprüfte Wiederherstellung bei Fehler. Für dokumentierte Ausgabe:Eingabe-Ratio wie Compressor+ explizit ratioDisplayConvention=output:input wählen; native Displays werden erhalten. dryRun schreibt nicht; transactionId unterstützt Commit/Readback/Rollback.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "device": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "parameter": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "value": {
      "anyOf": [
        {
          "type": "number",
          "minimum": 0,
          "maximum": 1
        },
        {
          "type": "string"
        }
      ]
    },
    "ratioDisplayConvention": {
      "default": "input:output",
      "type": "string",
      "enum": [
        "input:output",
        "output:input"
      ]
    },
    "mapping": {
      "type": "object",
      "properties": {
        "unit": {
          "type": "string",
          "enum": [
            "hz",
            "db",
            "ms",
            ":1",
            "bpm"
          ]
        },
        "min": {
          "type": "number"
        },
        "max": {
          "type": "number"
        },
        "scale": {
          "type": "string",
          "enum": [
            "linear",
            "log"
          ]
        }
      },
      "required": [
        "unit",
        "min",
        "max",
        "scale"
      ],
      "additionalProperties": false
    },
    "resolveNatural": {
      "default": false,
      "type": "boolean"
    },
    "confirm": {
      "default": false,
      "type": "boolean"
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "transactionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "track",
    "device",
    "parameter",
    "value",
    "ratioDisplayConvention",
    "resolveNatural",
    "confirm",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_bind_device

Device am expliziten Track an den internen Cursor binden. Die Bitwig ObjectProxy-Equals-Beobachtung bestätigt die tatsächliche Geräteidentität; kein selected-device-Raten.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "device": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track",
    "device"
  ],
  "additionalProperties": false
}
```

## bitwig_list_bound_parameters

Direkte Parameter eines tatsächlich gebundenen Device-Handles lesen, einschließlich CursorDevice und verschachtelter Device-Banks. Vorher API-Handles/Chain-Kontext auflösen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    }
  },
  "required": [
    "path"
  ],
  "additionalProperties": false
}
```

## bitwig_set_bound_parameter

Direkten Parameter eines gebundenen Devices anhand seiner ID und des frisch gelesenen Kontextes setzen. Erfasst auch verschachtelte Devices. normalized 0..1; Observer-Revision und Kontext prüfen.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    },
    "parameterId": {
      "type": "string"
    },
    "context": {
      "type": "string"
    },
    "value": {
      "type": "number",
      "minimum": 0,
      "maximum": 1
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "path",
    "parameterId",
    "context",
    "value",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_transport

Transportzustand lesen oder mit Readback ändern. position/loopStart/loopLength in Beats. Tempo als normalized 0..1 oder String mit BPM; BPM nutzt die offizielle Raw-Tempo-Referenz und muss an Bitwigs Display bestätigt werden.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "get",
        "play",
        "stop",
        "tempo",
        "position",
        "loop",
        "loopStart",
        "loopLength",
        "metronome",
        "record",
        "overdub",
        "launcherOverdub",
        "punchIn",
        "punchOut",
        "automationMode",
        "preRoll",
        "timeSignature"
      ]
    },
    "value": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "type": "string"
        },
        {
          "type": "boolean"
        },
        {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      ]
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "transactionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "action",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_get_arranger_state

Arranger, Transport und aktuell gebundener Arranger-Clip; keine vollständige Arranger-Clip-Liste erfinden.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_list_clips

Launcher-Slots eines eindeutig aufgelösten Tracks über Bank-Paging lesen: globale Szene, Name, Farbe, Inhalt, Wiedergabe-, Aufnahme- und Queue-Zustände. offset/limit erlauben weitere Seiten; complete kennzeichnet vollständige Inventur. Alle Werte müssen beobachtet sein; keine feste 8x8-Grenze.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 128,
      "type": "integer",
      "minimum": 1,
      "maximum": 1024
    }
  },
  "required": [
    "track",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## bitwig_list_scenes

Scenes über Bank-Paging mit globalem Index, Namen, Farbe und Clip-Anzahl lesen. offset/limit und complete zeigen den abgefragten Umfang; keine feste 8x8-Grenze. Globale Indizes und Bank-Anzahl werden erneut geprüft.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 128,
      "type": "integer",
      "minimum": 1,
      "maximum": 1024
    }
  },
  "required": [
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## bitwig_get_scene_playback

Vollständige globale Scene-/Track-/Slot-Matrix mit tatsächlichen isPlaying/isPlaybackQueued/isRecording/isRecordingQueued/isStopQueued-Values lesen. Flache Bank enthält verschachtelte Tracks; Master separat. Projektwurzel/Anzahl/Metadaten prüfen; zeitlich beobachtet, kein atomarer Snapshot.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_launch_scene

Explizite globale Scene einmal starten. expectedName/expectedCount und confirm=true erforderlich. options verwendet exakt dokumentierte quantization/launchMode-Werte, sonst Scene.launch. Native Root-/Scene-/Track-Count-/Record-Guards, danach vollständige unabhängige Slot-Matrix. Nur wirklich spielende befüllte Zielslots mit mindestens einem neuen Start bestätigen Erfolg; queued reicht nicht. Bereits laufende Clips beweisen keinen Neustart. Leere Slots können andere Clips beeinflussen; tatsächliche Änderungen werden gemeldet. waitMs 100..120000; Timeout nicht erneut ausführen. Aufnahme/Automation aktiv gesperrt.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "options": {
      "type": "object",
      "properties": {
        "quantization": {
          "type": "string",
          "enum": [
            "1",
            "2",
            "4",
            "8",
            "default",
            "none",
            "1/2",
            "1/4",
            "1/8",
            "1/16"
          ]
        },
        "launchMode": {
          "type": "string",
          "enum": [
            "default",
            "from_start",
            "continue_or_from_start",
            "continue_or_synced",
            "synced"
          ]
        }
      },
      "required": [
        "quantization",
        "launchMode"
      ],
      "additionalProperties": false
    },
    "waitMs": {
      "default": 8000,
      "type": "integer",
      "minimum": 100,
      "maximum": 120000
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedName",
    "expectedCount",
    "waitMs",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_stop_launcher

Gesamten Launcher über öffentlichen SceneBank.stop einmal stoppen. Betrifft alle regulären Tracks; expectedTrackIds muss die vollständige frisch gelesene Channel-ID-Liste sein, expectedCount die Scene-Anzahl. confirm=true. Kein einzelnes Scene.stop und kein Transport.stop. Aufnahme/Automation gesperrt. Vollständige separate Slot-Matrix muss playing/queued/recording/stopQueued=false und unveränderte Metadaten bestätigen. Bereits inaktiv ohne Setter; Dry Run unverändert; Timeout/Unknown nicht wiederholen.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "expectedTrackIds": {
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2147483647
    },
    "waitMs": {
      "default": 8000,
      "type": "integer",
      "minimum": 100,
      "maximum": 120000
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "expectedTrackIds",
    "expectedCount",
    "waitMs",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_stop_scene

Aktive/vorgemerkte Clips einer eindeutig gewählten Scene durch koordinierte ganze Track-Launcher-Stopps beenden. Kein öffentlicher Scene.stop: pro betroffener Channel-ID ein Track.stop. expectedTrackIds muss exakt die vollständige Liste der aktiven Zielscene-Tracks sein; andere aktive/vorgemerkte Slots auf diesen Tracks werden abgewiesen. Andere Tracks dürfen weiterlaufen und werden getrennt unverändert zurückgelesen. expectedName/expectedCount aus frischer vollständiger Matrix, confirm=true. Native Root-/Scene-/Track- und Zielbankfenster-Vorwerte; globale Matrix zeitlich gelesen, kein atomarer Ausschluss gleichzeitiger Änderungen außerhalb des Fensters. Recording/Automation gesperrt. Dry Run ohne Stopp; Teilwirkung/Unknown bewahren, niemals automatisch wiederholen. waitMs gilt pro Track.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "expectedTrackIds": {
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "waitMs": {
      "default": 8000,
      "type": "integer",
      "minimum": 100,
      "maximum": 120000
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedName",
    "expectedCount",
    "expectedTrackIds",
    "waitMs",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_get_scene_selection

Vollständige tatsächliche Scene-Auswahl über öffentliche Editor-Callbacks und dynamisches Paging lesen. Liefert globale Indizes, Metadaten, selected und Auswahlrevision; Projektname/Root-Channel-ID, Anzahl und Index prüfen. Kein atomarer UI-Snapshot und keine ausschließliche Einzelauswahl behauptet.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_select_scene

Explizite globale Scene im Editor auswählen. expectedName/expectedCount aus frischer Inventur sowie confirm=true erforderlich. Separate native Scene-Bank und vollständiger Projekt-/Root-/Metadatenvergleich vor genau einem selectInEditor-Aufruf. Neue Auswahlrevision (oder bereits ausgewählter Vorzustand) und unabhängige vollständige Auswahl-Inventur müssen das Ziel bestätigen. dryRun ohne Auswahl; Unknown/Timeout nicht wiederholen; weitere ausgewählte Scenes ausdrücklich melden.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedName",
    "expectedCount",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_create_scene

Eine leere Scene über Project.createScene am Projektende anlegen. expectedCount aus frischer vollständiger Scene-Inventur und confirm=true erforderlich. Controller prüft Projekt/Anzahl direkt vor dem einmaligen Aufruf; getrennte vollständige Inventur muss genau eine neue leere Scene und unveränderte vorherige Metadaten zeigen. Kein pauschaler Inhalt-/Undo-Nachweis. dryRun erzeugt nichts; bei unbekannter Ausführung oder Timeout nicht wiederholen.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "expectedCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 2147483646
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "expectedCount",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_control_scene

Explizite globale Scene umbenennen, färben oder löschen. expectedCount/expectedName aus frischer Inventur und confirm=true erforderlich. Vollständige Metadaten sowie exakte Szene unmittelbar vor Dispatch im Controller prüfen; spätere komplette Inventur muss Änderung und Erhalt anderer Scenes bestätigen. Delete verlangt gestoppten Transport und löscht Clips auf allen Tracks: standardmäßig nur clipCount=0, sonst allowContentDeletion=true nötig. Scene-Indizes nach Strukturänderungen erneut auflösen. Farbe wird strikt verglichen; Fristablauf/Unknown nicht durch Wiederholung behandeln.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "expectedName": {
      "type": "string"
    },
    "action": {
      "type": "string",
      "enum": [
        "rename",
        "color",
        "delete"
      ]
    },
    "newName": {
      "type": "string",
      "minLength": 1,
      "maxLength": 256
    },
    "color": {
      "minItems": 4,
      "maxItems": 4,
      "type": "array",
      "items": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      }
    },
    "allowContentDeletion": {
      "default": false,
      "type": "boolean"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedCount",
    "expectedName",
    "action",
    "allowContentDeletion",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_get_notes

Noten und Note Expressions im gewählten cursor=track/selection lesen. Track-Modus verlangt gültige gepinnte Bindung; selection nutzt den ungepinnten öffentlichen Auswahlcursor. Nach Move Track-Modus neu binden; bei veraltetem Szenenindex selection explizit wählen. Fenster: 128 Schritte à 1/16, channel 0..15 einzeln. gain ist setter-kompatibel normalisiert 0..1 (0.5 = 0 dB); gainNative erhält den tatsächlichen NoteStep.gain()-Read, gain=gainNative/2. Vorwerte für expectedCurrent immer aus frischem Read. Koordinaten im aktuellen Cursor-Raster; kein vollständiger beliebig langer Clip-Export.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "cursor": {
      "default": "track",
      "type": "string",
      "enum": [
        "track",
        "selection"
      ]
    },
    "channel": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 15
    }
  },
  "required": [
    "cursor",
    "channel"
  ],
  "additionalProperties": false
}
```

## bitwig_set_notes

Neue Noten im gewählten cursor=track/selection-Fenster schreiben; selection ist ungepinnt und verlangt den exakten zuvor gebundenen Kontext; vorhandene oder doppelte Koordinaten werden abgelehnt. confirm=true und aktueller clip-Kontext. channel 0..15; Schritt 0..127, Velocity 1..127, Duration in Beats. Observer und NoteStep prüfen.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "cursor": {
      "default": "track",
      "type": "string",
      "enum": [
        "track",
        "selection"
      ]
    },
    "context": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "notes": {
      "minItems": 1,
      "maxItems": 1024,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "channel": {
            "default": 0,
            "type": "integer",
            "minimum": 0,
            "maximum": 15
          },
          "step": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "pitch": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "velocity": {
            "type": "integer",
            "minimum": 1,
            "maximum": 127
          },
          "duration": {
            "type": "number",
            "exclusiveMinimum": 0
          }
        },
        "required": [
          "channel",
          "step",
          "pitch",
          "velocity",
          "duration"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "cursor",
    "context",
    "confirm",
    "dryRun",
    "notes"
  ],
  "additionalProperties": false
}
```

## bitwig_edit_notes

Vorhandene Noten über Kanal/Schritt/Pitch bearbeiten. expectedCurrent muss gelesene Vorwerte enthalten. Velocity/Release/Spread/Pressure/Gain/Chance 0..1, Pan/Timbre -1..1, Transpose -96..96 Halbtöne, Duration Beats; Gain 0.5 entspricht 0 dB; Read liefert gain normalisiert und gainNative unverändert. Expressions werden Property für Property mit jeweils frischem NoteStep gesetzt und über spätere öffentliche Getter geprüft. Fehler enthält requested/actual/previous und genaue Feldabweichungen. Fehlgeschlagene Batch-Verifikation kann bereits übernommene Felder enthalten; aktuelle Vorwerte neu lesen, nicht blind wiederholen. Muting, Repeat und Recurrence zugänglich. Track-Modus: gepinnter Clip; selection-Modus: ungepinnter öffentlicher Auswahlcursor mit zwingendem Kontext. Kontext, Batch-Validierung und einzelne Istwerte in zwei späteren Controller-Zyklen werden geprüft; keine automatische Undo-Zusage.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "cursor": {
      "default": "track",
      "type": "string",
      "enum": [
        "track",
        "selection"
      ]
    },
    "context": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "notes": {
      "minItems": 1,
      "maxItems": 256,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "channel": {
            "default": 0,
            "type": "integer",
            "minimum": 0,
            "maximum": 15
          },
          "step": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "pitch": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "expectedCurrent": {
            "type": "object",
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "type": "string"
                },
                {
                  "type": "boolean"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "number"
                  }
                }
              ]
            }
          },
          "changes": {
            "type": "object",
            "properties": {
              "velocity": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "releaseVelocity": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "velocitySpread": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "duration": {
                "type": "number",
                "exclusiveMinimum": 0
              },
              "pan": {
                "type": "number",
                "minimum": -1,
                "maximum": 1
              },
              "timbre": {
                "type": "number",
                "minimum": -1,
                "maximum": 1
              },
              "pressure": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "gain": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "transpose": {
                "type": "number",
                "minimum": -96,
                "maximum": 96
              },
              "muted": {
                "type": "boolean"
              },
              "chance": {
                "type": "number",
                "minimum": 0,
                "maximum": 1
              },
              "chanceEnabled": {
                "type": "boolean"
              },
              "occurrence": {
                "type": "string",
                "enum": [
                  "ALWAYS",
                  "FIRST",
                  "NOT_FIRST",
                  "PREV",
                  "NOT_PREV",
                  "PREV_CHANNEL",
                  "NOT_PREV_CHANNEL",
                  "PREV_KEY",
                  "NOT_PREV_KEY",
                  "FILL",
                  "NOT_FILL"
                ]
              },
              "occurrenceEnabled": {
                "type": "boolean"
              },
              "recurrence": {
                "type": "array",
                "prefixItems": [
                  {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 8
                  },
                  {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 255
                  }
                ],
                "items": false,
                "minItems": 2,
                "maxItems": 2
              },
              "recurrenceEnabled": {
                "type": "boolean"
              },
              "repeatCount": {
                "type": "integer",
                "minimum": -127,
                "maximum": 127
              },
              "repeatCurve": {
                "type": "number",
                "minimum": -1,
                "maximum": 1
              },
              "repeatVelocityEnd": {
                "type": "number",
                "minimum": -1,
                "maximum": 1
              },
              "repeatVelocityCurve": {
                "type": "number",
                "minimum": -1,
                "maximum": 1
              },
              "repeatEnabled": {
                "type": "boolean"
              }
            },
            "additionalProperties": false
          }
        },
        "required": [
          "channel",
          "step",
          "pitch",
          "expectedCurrent",
          "changes"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "cursor",
    "context",
    "confirm",
    "dryRun",
    "notes"
  ],
  "additionalProperties": false
}
```

## bitwig_delete_notes

Einzelne vorhandene Noten gezielt löschen; confirm=true, frischer clip-Kontext und expectedCurrent aus get_notes. Batch prüft alle Ziele vor der ersten Löschung. Leere NoteSteps in zwei späteren Controller-Zyklen müssen die Löschung bestätigen.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "cursor": {
      "default": "track",
      "type": "string",
      "enum": [
        "track",
        "selection"
      ]
    },
    "context": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "notes": {
      "minItems": 1,
      "maxItems": 256,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "channel": {
            "default": 0,
            "type": "integer",
            "minimum": 0,
            "maximum": 15
          },
          "step": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "pitch": {
            "type": "integer",
            "minimum": 0,
            "maximum": 127
          },
          "expectedCurrent": {
            "type": "object",
            "propertyNames": {
              "type": "string"
            },
            "additionalProperties": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "type": "string"
                },
                {
                  "type": "boolean"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "number"
                  }
                }
              ]
            }
          }
        },
        "required": [
          "channel",
          "step",
          "pitch",
          "expectedCurrent"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "cursor",
    "context",
    "confirm",
    "dryRun",
    "notes"
  ],
  "additionalProperties": false
}
```

## bitwig_get_track_meters

Beobachtete Stereo-RMS-/Peak-Werte eines eindeutigen Tracks lesen. 1024 Schritte / normalisiert 0..1; keine erfundene dB-Skala. observedAt und Channel-ID zeigen Beobachtung und Bindung; keine hörbare Bewertung.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "track"
  ],
  "additionalProperties": false
}
```

## bitwig_list_actions

Alle aktuell verfügbaren Application Actions mit echten IDs lesen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

## bitwig_invoke_action

Exakte Application-Action-ID aus list_actions ausführen. Preconditions vor Ausführung/Dry Run. editorSelectionGuard prüft im selben Controller-Task die vollständige Editor-Auswahl, primäre ID, Projekt und Anzahl; nur vollständiges erstes Bankfenster bis 16 Einträge einschließlich Master. Bei unbekannten Flags/zusätzlichen ausgewählten IDs keine Ausführung. Action-Effekt bleibt unverifiziert; confirm=true.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "actionId": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "preconditions": {
      "maxItems": 32,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 1024
          },
          "value": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "type": "string"
              },
              {
                "type": "boolean"
              },
              {
                "minItems": 4,
                "maxItems": 4,
                "type": "array",
                "items": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            ]
          },
          "context": {
            "type": "string"
          },
          "mode": {
            "default": "normalized",
            "type": "string",
            "enum": [
              "normalized",
              "raw"
            ]
          }
        },
        "required": [
          "path",
          "value",
          "mode"
        ],
        "additionalProperties": false
      }
    },
    "editorSelectionGuard": {
      "type": "object",
      "properties": {
        "projectName": {
          "type": "string",
          "minLength": 1
        },
        "expectedCount": {
          "type": "integer",
          "minimum": 1,
          "maximum": 16
        },
        "primaryTrackId": {
          "type": "string",
          "minLength": 1
        },
        "trackIds": {
          "minItems": 1,
          "maxItems": 16,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        }
      },
      "required": [
        "projectName",
        "expectedCount",
        "primaryTrackId",
        "trackIds"
      ],
      "additionalProperties": false
    }
  },
  "required": [
    "actionId",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_api_list_handles

Tatsächlich in init angebundene API-Objekte/Values auflisten. Pfade sind kontextgebunden; vor Schreiben neu lesen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "prefix": {
      "default": "",
      "type": "string"
    }
  },
  "required": [
    "prefix"
  ],
  "additionalProperties": false
}
```

## bitwig_api_inspect

Öffentliche Methoden, Signaturen und Kindobjekte eines angebundenen API-Handles prüfen. Unterstützte Funktionen stammen ausschließlich aus offiziellen API-Interfaces.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    }
  },
  "required": [
    "path"
  ],
  "additionalProperties": false
}
```

## bitwig_api_read

Beobachteten Value-Handle aus Bitwig lesen; liefert value, normalized/raw/display und Kontext. Raw-Bereich ist laut API undefiniert.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    },
    "mode": {
      "default": "normalized",
      "type": "string",
      "enum": [
        "normalized",
        "raw"
      ]
    }
  },
  "required": [
    "path",
    "mode"
  ],
  "additionalProperties": false
}
```

## bitwig_api_query

Öffentliche Getter auf einem angebundenen API-Objekt ausführen, z.B. NoteStep-Werte oder Bankelemente. Nur geprüfte Getter, keine Setter oder Factories. Objektargumente als {handle:path}; Overload mit exact signature auflösen.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    },
    "method": {
      "type": "string"
    },
    "args": {
      "default": [],
      "maxItems": 16,
      "type": "array",
      "items": {}
    },
    "signature": {
      "type": "string"
    }
  },
  "required": [
    "path",
    "method",
    "args"
  ],
  "additionalProperties": false
}
```

## bitwig_api_set_value

SettableValue setzen: frischer Vorwert, Kontextprüfung, Setter, neue Observer-Revision, Ist/Soll-Vergleich. expectedCurrent verhindert Überschreiben manueller Änderungen. Raw ist keine garantierte physikalische Einheit.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    },
    "value": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "type": "string"
        },
        {
          "type": "boolean"
        },
        {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      ]
    },
    "mode": {
      "default": "normalized",
      "type": "string",
      "enum": [
        "normalized",
        "raw"
      ]
    },
    "expectedCurrent": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "type": "string"
        },
        {
          "type": "boolean"
        },
        {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      ]
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "transactionId": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "path",
    "value",
    "mode",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_api_invoke

Dokumentierte Methode auf angebundenem API-Objekt aufrufen. confirm=true. Bei Overloads exakte signature aus inspect. Objektargumente als {handle:path}. preconditions prüft bis zu 32 gelesene Values mit exaktem Vorwert und optionalem Kontext unmittelbar im Controller-Thread vor dem Aufruf; gilt auch für dryRun. Factories/Observer-Registrierung zur Laufzeit gesperrt. Erfolg nur bei hinterlegter Beziehung zwischen Methode und verifyPath+expected; ein beliebiger anderer Rücklesewert beweist nichts. dryRun führt Methode nicht aus.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "path": {
      "type": "string"
    },
    "method": {
      "type": "string"
    },
    "args": {
      "default": [],
      "maxItems": 16,
      "type": "array",
      "items": {}
    },
    "signature": {
      "type": "string"
    },
    "context": {
      "type": "string"
    },
    "preconditions": {
      "maxItems": 32,
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "path": {
            "type": "string",
            "minLength": 1,
            "maxLength": 1024
          },
          "value": {
            "anyOf": [
              {
                "type": "number"
              },
              {
                "type": "string"
              },
              {
                "type": "boolean"
              },
              {
                "minItems": 4,
                "maxItems": 4,
                "type": "array",
                "items": {
                  "type": "number",
                  "minimum": 0,
                  "maximum": 1
                }
              }
            ]
          },
          "context": {
            "type": "string"
          },
          "mode": {
            "default": "normalized",
            "type": "string",
            "enum": [
              "normalized",
              "raw"
            ]
          }
        },
        "required": [
          "path",
          "value",
          "mode"
        ],
        "additionalProperties": false
      }
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "verifyPath": {
      "type": "string"
    },
    "expected": {
      "anyOf": [
        {
          "type": "number"
        },
        {
          "type": "string"
        },
        {
          "type": "boolean"
        },
        {
          "minItems": 4,
          "maxItems": 4,
          "type": "array",
          "items": {
            "type": "number",
            "minimum": 0,
            "maximum": 1
          }
        }
      ]
    },
    "verifyMode": {
      "default": "normalized",
      "type": "string",
      "enum": [
        "normalized",
        "raw"
      ]
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    },
    "tolerance": {
      "default": 0.000001,
      "type": "number",
      "minimum": 0,
      "maximum": 0.01
    }
  },
  "required": [
    "path",
    "method",
    "args",
    "confirm",
    "verifyMode",
    "dryRun",
    "tolerance"
  ],
  "additionalProperties": false
}
```

## bitwig_duplicate_scene

Eine globale Scene mit allen Launcher-Slots ans Projektende duplizieren. Gestoppter Transport, vollständig inaktive Slots und frische Namen/Anzahl erforderlich. Ablauf: genau eine neue leere Scene anlegen, in diese leere Scene Inhalte über replaceInsertionPoint.copySlotsOrScenes übertragen und Name/Farbe übernehmen. Getrennte native Scene-Banks schützen Quelle/Ziel; vollständige Scene- und reguläre Track-/Clip-Metadaten bestätigen Originalsicherung und exakten Append. Kein pauschaler Audio-/Noten-/Automation-Inhaltsnachweis. Mehrere Teilphasen: Fehler enthalten effects/createdScene; teilweise Ausführung nicht wiederholen, sondern Inventur lesen. dryRun prüft Vorbedingungen ohne Mutation.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483646
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedName",
    "expectedCount",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_move_scene_to_end

Eine globale Scene mit allen Launcher-Slots ans Projektende verschieben. Gestoppter Transport, inaktive Slots und frische Namen/Anzahl erforderlich. Neue leere Scene anlegen, Inhalte einmalig dorthin verschieben und Name/Farbe übernehmen. Die bisherige Quell-Scene wird erst nach kompletter unabhängiger Matrix-Verifikation und clipCount=0 gelöscht. Letzte Scene als Quelle abweisen. Mehrere Teilphasen sind nicht atomar und besitzen kein allgemeines Rollback/Undo: effects/createdScene bei Fehler lesen, nicht wiederholen. Erfolg auf Scene-/Clip-Metadaten begrenzt, contentVerified=false. Danach Indizes und Notencursor neu binden.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "expectedCount": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483646
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "sceneIndex",
    "expectedName",
    "expectedCount",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_copy_clip

Launcher-Clip in einen explizit leeren Zielslot kopieren, auch zwischen Tracks. expectedName und confirm=true; aktive/vorgemerkte Clips abweisen. Getrennte native Quell-/Zielbanken, vollständige Slot-Vorwerte unmittelbar vor InsertionPoint.copySlotsOrScenes, neue Inhaltsbeobachtung, expliziter Erhalt der gelesenen Quell-RGBA-Farbe mit späterem Farb-Readback und unabhängige gesamte Slot-Inventur danach. Erfolg bestätigt Slot-Identität, Name/Farbe/Inhaltsexistenz und Erhalt weiterer Slots. Interne Audio-/Noten-/Automation-Daten bleiben contentVerified=false; gesondert lesen. Kein globales Undo oder automatischer Retry.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "destination": {
      "type": "object",
      "properties": {
        "track": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "index": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            },
            "name": {
              "type": "string"
            },
            "nameMatch": {
              "default": "exact",
              "type": "string",
              "enum": [
                "exact",
                "normalized"
              ]
            }
          },
          "required": [
            "nameMatch"
          ],
          "additionalProperties": false
        },
        "sceneIndex": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "track",
        "sceneIndex"
      ],
      "additionalProperties": false
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "sceneIndex",
    "expectedName",
    "destination",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_move_clip

Launcher-Clip in einen explizit leeren Zielslot verschieben, auch zwischen Tracks. expectedName und confirm=true; aktive/vorgemerkte Clips abweisen. Getrennte Quell-/Zielbanken und native InsertionPoint.moveSlotsOrScenes einmal ausführen. Neue Quellleerung/Zielinhalt-Beobachtungen, ausdrücklicher Erhalt der gelesenen Quell-RGBA-Farbe mit späterem Farb-Readback und unabhängige gesamte Slot-Inventuren prüfen. Erfolg ist auf Slot-Metadaten und strukturellen Effekt begrenzt, contentVerified=false für interne Audio-/Noten-/Automation-Daten. Kein globales Undo oder automatischer Retry.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "expectedName": {
      "type": "string"
    },
    "destination": {
      "type": "object",
      "properties": {
        "track": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "index": {
              "type": "integer",
              "minimum": 0,
              "maximum": 9007199254740991
            },
            "name": {
              "type": "string"
            },
            "nameMatch": {
              "default": "exact",
              "type": "string",
              "enum": [
                "exact",
                "normalized"
              ]
            }
          },
          "required": [
            "nameMatch"
          ],
          "additionalProperties": false
        },
        "sceneIndex": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      },
      "required": [
        "track",
        "sceneIndex"
      ],
      "additionalProperties": false
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "sceneIndex",
    "expectedName",
    "destination",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_create_note_clip

Leeren Launcher-Clip auf explizitem Track/Scene-Index erstellen. Vorhandener Inhalt wird abgelehnt. Länge in Beats. Existenz und Cursor-Loop-Länge prüfen; confirm=true.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "lengthBeats": {
      "type": "integer",
      "minimum": 1,
      "maximum": 2147483647
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "sceneIndex",
    "lengthBeats",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_bind_note_clip

Launcher-Clip über expliziten Track und globale Szene binden. cursor=track ist Standard mit Pin; cursor=selection nutzt den öffentlichen Auswahlcursor ohne Pin, mit strengem Kontextschutz und eigenem Raster. Track-ID und Szene anschließend unabhängig prüfen. Gibt Kontext für Notenbefehle zurück.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "cursor": {
      "default": "track",
      "type": "string",
      "enum": [
        "track",
        "selection"
      ]
    },
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    }
  },
  "required": [
    "cursor",
    "track",
    "sceneIndex"
  ],
  "additionalProperties": false
}
```

## bitwig_launch_clip

Clip auf explizitem Track und globalem Szenenindex starten. Track-ID, Slot-Szene und Inhalt unmittelbar vor Aufruf prüfen; isPlaying-Observer bestätigt Start. Quantisierung kann Timeout verursachen; queued bedeutet noch keinen Start.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "sceneIndex",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_control_clip

Launcher-Clip auf explizitem Track/Scene-Index aufnehmen, stoppen, umbenennen, färben oder löschen. confirm=true und erwarteter Name erforderlich. Aufnahme in vorhandenen Inhalt braucht allowOverwrite=true. Stop wirkt über Track.stop und wird nur für einen aktiven Zielslot ausgeführt; ein anderer laufender Clip wird nicht als Ersatz gewählt. Löschen verlangt einen inaktiven Clip. Rename bindet/pinnt den expliziten Clip. Vorbedingungen und Observer-/Getter-Readback; kein automatisches Undo. dryRun führt diese Clip-Mutation oder Clip-Bindung nicht aus.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "sceneIndex": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "action": {
      "type": "string",
      "enum": [
        "record",
        "stop",
        "rename",
        "color",
        "delete"
      ]
    },
    "expectedName": {
      "type": "string"
    },
    "newName": {
      "type": "string",
      "minLength": 1
    },
    "color": {
      "minItems": 4,
      "maxItems": 4,
      "type": "array",
      "items": {
        "type": "number",
        "minimum": 0,
        "maximum": 1
      }
    },
    "allowOverwrite": {
      "default": false,
      "type": "boolean"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "sceneIndex",
    "action",
    "expectedName",
    "allowOverwrite",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_browser_open

Device-Browser am Ende des eindeutig gebundenen Tracks öffnen und exists beobachten. Ein bereits geöffneter Browser wird abgelehnt, damit sein unbekanntes Insertionsziel nicht übernommen wird.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "track": {
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "index": {
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "name": {
          "type": "string"
        },
        "nameMatch": {
          "default": "exact",
          "type": "string",
          "enum": [
            "exact",
            "normalized"
          ]
        }
      },
      "required": [
        "nameMatch"
      ],
      "additionalProperties": false
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "track",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_browser_search

Geöffneten Bitwig-Browser lesen und aktuelle Ergebnisnamen nach query filtern. Nutzt Result-Bank-Paging; kein erfundener Search-Text-Setter. offset/limit begrenzen Suche; complete zeigt Vollständigkeit.

ReadOnly: true; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "query": {
      "default": "",
      "type": "string"
    },
    "offset": {
      "default": 0,
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "limit": {
      "default": 128,
      "type": "integer",
      "minimum": 1,
      "maximum": 1024
    }
  },
  "required": [
    "query",
    "offset",
    "limit"
  ],
  "additionalProperties": false
}
```

## bitwig_browser_load

Exaktes Browser-Ergebnis auswählen und laden. Erfolg erst wenn Zieltrack gleich bleibt, Device-Anzahl um eins steigt und der erwartete Device-Name aus Bitwig gelesen wird. Preset-/Sample-Load ohne passenden Nachweis bleibt unverifiziert.

ReadOnly: false; Destructive: true.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "index": {
      "type": "integer",
      "minimum": 0,
      "maximum": 9007199254740991
    },
    "resultName": {
      "type": "string"
    },
    "expectedDeviceName": {
      "type": "string"
    },
    "confirm": {
      "type": "boolean",
      "const": true
    },
    "dryRun": {
      "default": false,
      "type": "boolean"
    }
  },
  "required": [
    "index",
    "resultName",
    "expectedDeviceName",
    "confirm",
    "dryRun"
  ],
  "additionalProperties": false
}
```

## bitwig_transaction

Transaktionsjournal für API/Track-Value-Änderungen. begin → Changes mit transactionId → commit mit erneuter Prüfung. rollback stellt Vorwerte in umgekehrter Reihenfolge mit Compare-and-set und Readback wieder her. Kein globales Undo.

ReadOnly: false; Destructive: false.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "action": {
      "type": "string",
      "enum": [
        "begin",
        "status",
        "commit",
        "rollback"
      ]
    },
    "id": {
      "type": "string",
      "format": "uuid",
      "pattern": "^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"
    }
  },
  "required": [
    "action"
  ],
  "additionalProperties": false
}
```
