# Troubleshooting

- EXTENSION_NOT_CONNECTED: Extension fehlt, ist nicht aktiviert oder Port 8876 gehört nicht zur neuen Brücke. /health lesen; keine Schreibtests vortäuschen.
- EXTENSION_BUILD_MISMATCH: aktuelle dist/bwextension kopieren und Controller neu laden. /version und Extension-buildId vergleichen.
- INIT_BINDING_FAILED: konkrete Binding-Plan-Signatur mit lokaler API und bitwig_api_inspect prüfen; keine API-Fähigkeit erfinden.
- HANDLE_LIMIT_EXCEEDED: Bindungstiefe/Fenster gezielt reduzieren und Paging verwenden.
- STALE_TARGET: Tracks/Devices/Parameter neu auflisten; alten Bank-Handle nicht weiterverwenden.
- AMBIGUOUS_*: konkrete IDs verwenden.
- AMBIGUOUS_METHOD: exakte Signatur aus inspect angeben.
- READBACK_MISMATCH: previous/requested/actual/display prüfen. Setter-Ausführung ist kein Erfolg.
- UNIT_CONVERSION_UNAVAILABLE: belegte Einheitenskala ergänzen; keine allgemeine Raw-zu-Hz/dB-Skala annehmen.
- QUERY_NOT_READ_ONLY: schreibende Methode nicht als Getter tarnen.
- CLIP_NOT_PINNED: bitwig_bind_note_clip mit explizitem Track/Scene-Index verwenden.
- TARGET_IDENTITY_UNAVAILABLE: aktueller Arranger-Cursor ist nicht eindeutig adressiert; keine verifizierte Clip-Mutation behaupten.
- Windows ENOENT beim Schreiben bei lesbarem Zielordner: aktuellen Schreibkontext prüfen. Überwachter Ordnerzugriff ist aktiv; genaue Ursache dieses konkreten Fehlers nicht abschließend bewiesen. Keine ACL-/Defender-Änderung ungefragt durchführen.

Logs: logs/server.stderr.log und rotierendes logs/audit.jsonl. Keine Autorisierungsheader, Schlüssel oder Prompts zum Debuggen ergänzen.
