# Windows-Installation

Build erfordert JDK 21; Standardpfad C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10. Java auf PATH war JDK 17 und wurde nicht systemweit verändert. Node auf dem System: 26.7.0.

```powershell
Set-Location 'C:\Users\JeXTCy-Razer\source\bitwig-api-mcp'
.\build.ps1
.\install.ps1
.\start-test.ps1
.\test-bitwig-mcp.ps1 -Write
```

Archiv: dist/Bitwig-API-MCP.bwextension. Ziel: Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension. Installer sichert eine vorhandene gleichnamige Datei und vergleicht SHA256; andere Extensions werden nicht gelöscht. Alternative Datei-Kopie: node scripts/install.mjs.

Am 2026-10-04 hat install.ps1 die Extension erfolgreich kopiert und den installierten Hash geprüft. Frühere Kopierversuche waren gescheitert; diese historische Grenze ist aufgehoben. Bitwig Settings → Controllers → Add Controller → JeXTCy → Bitwig API MCP. Keine MIDI-Portzuweisung. Ggf. Extensions neu einlesen oder Bitwig nach eigenständigem Speichern schließen/öffnen; der Agent hat den laufenden DAW-Prozess nicht beendet.

GET /health muss bitwigConnected=true UND buildMatches=true zeigen. bitwigConnected=false bedeutet fehlende Extension-Verbindung. Eine kopierte Datei oder ein geöffneter HTTP-Port reicht nicht.

Optional BITWIG_MCP_TOKEN im Prozessenvironment; Token weder dokumentieren noch auf Command-Line übergeben. HTTP-Header Authorization: Bearer <environment token>. Client-Konfiguration, additive Einträge, secretsicheres Environment und konkreter MCP-Client-Handshaketest sind ein eigener Integrationsschritt.


## Codex-Client-Konfiguration

Globaler additiver Eintrag bitwig-api-local in C:/Users/JeXTCy-Razer/.codex/config.toml: streamable_http, http://127.0.0.1:8875/mcp. Vorherige Datei gesichert; Eintrag mit codex mcp get --json unabhängig gelesen. Der TOML-Strukturvergleich bestätigt, dass alle vorherigen Einstellungen erhalten sind, abgesehen von dem neuen Eintrag. Die CLI hatte beim Speichern zusätzlich node_repl.args geändert; dieser einzelne Eintrag wurde aus der Sicherung wiederhergestellt und erneut geprüft. Keine Konfigurationswerte/Secrets ausgegeben. Bundled Python/tomllib für semantischen Vergleich verwendet; kein Python installiert.

Status CONFIGURED für den dauerhaften Codex-Eintrag. Die Ladung der neuen Werkzeuge durch diese bereits laufende Desktop-Sitzung ist UNKNOWN. Ein realer SDK-HTTP-Client ist verbunden und hat alle 41 Tools entdeckt. Diese Zustände nicht gleichsetzen. Evidenz CODEX_CLIENT_CONFIGURATION.json und RUNTIME_DISCOVERY.json. Ein späterer Codex-Chat bzw. dessen MCP-Reconnect ist separat zu prüfen; Desktop nicht automatisch neu gestartet.
