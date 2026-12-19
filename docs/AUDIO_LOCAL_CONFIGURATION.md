# Lokale Konfiguration der Audio-MCP-Tools

Stand: 2026-11-02.

`bitwig_find_audio_files`, `bitwig_inspect_audio_file` und `bitwig_analyze_audio_file` arbeiten lokal mit freigegebenen Dateiwurzeln und lokalen FFmpeg-Programmen. Sie rufen die Bitwig-Bridge nicht auf. Der MCP-Client kann weder eigene Wurzeln noch Parserprogramme vorgeben.

## Konfigurationspfade

Für den normalen CLI-Start (`npm.cmd start`) kann der Betreiber diese optionalen Umgebungsvariablen setzen:

- `BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE` — JSON mit erlaubten Audiobibliothekswurzeln und der gepinnten `ffprobe.exe`.
- `BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE` — JSON mit dem Pfad und SHA-256 der gepinnten `ffmpeg.exe`.

Die Umgebungswerte werden beim Start des Dienstes gelesen. Relative Werte werden relativ zum Projektverzeichnis aufgelöst. Explizit an `createService` oder `startServer` übergebene Pfade haben Vorrang. Wenn keine Umgebungsvariable gesetzt ist, bleiben die bisherigen Standardpfade `docs/AUDIO_LIBRARY_PATHS.json` und `docs/AUDIO_ANALYSIS_BACKEND.json` maßgeblich. Fehlen diese Dateien, melden die betreffenden Tools `AUDIO_LIBRARIES_UNAVAILABLE` beziehungsweise `AUDIO_ANALYSIS_BACKEND_UNAVAILABLE`.

## JSON-Form

Beispiel für die Bibliotheksdatei; `path` ist eine bewusst ausgewählte lokale Wurzel und der Hash muss zum tatsächlich verwendeten Programm passen:

```json
{
  "roots": [
    {
      "id": "user",
      "path": "D:/Audio Library",
      "origin": "user-configured"
    }
  ],
  "probe": {
    "path": "C:/Tools/ffmpeg/bin/ffprobe.exe",
    "sha256": "<64 hex characters>"
  }
}
```

Beispiel für die Analyse-Backenddatei:

```json
{
  "path": "C:/Tools/ffmpeg/bin/ffmpeg.exe",
  "sha256": "<64 hex characters>"
}
```

Hashwerte lassen sich in PowerShell ohne Änderung der Dateien lesen:

```powershell
(Get-FileHash -LiteralPath 'C:\Tools\ffmpeg\bin\ffprobe.exe' -Algorithm SHA256).Hash.ToLowerInvariant()
(Get-FileHash -LiteralPath 'C:\Tools\ffmpeg\bin\ffmpeg.exe' -Algorithm SHA256).Hash.ToLowerInvariant()
```

## Start in PowerShell

```powershell
$env:BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE = 'C:\Path\To\audio-paths.json'
$env:BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE = 'C:\Path\To\audio-backend.json'
npm.cmd start
```

Die Werte gelten für diesen Prozess und seine Kindprozesse. Nach Änderungen den MCP-Dienst neu starten. Die Dateien und Wurzeln werden weiter bei jedem Toolaufruf gegen ihre jeweiligen Eingabe-, Pfad- und Hashprüfungen geprüft. Ein `inspect`-Receipt bestätigt lokale Bytes und begrenzte Parsermetadaten; ein `analyze`-Receipt bestätigt begrenzte Pegel-/Lautheitswerte. Beide belegen keine Bitwig-Suche, kein Laden, keine Wiedergabe und keine hörbare Prüfung.

## Offline-Nachweis 2026-11-02

- Die beiden Umgebungsvariablen wurden durch einen MCP-HTTP-Test mit Fake-Bridge und temporärer Testbibliothek geprüft; explizite Servicepfade behalten Vorrang.
- Suche, `inspect` und `analyze` liefen erfolgreich auf einer eigens erzeugten 0,5-Sekunden-Mono-WAV-Datei mit 48 kHz. Die vorhandenen `ffprobe.exe`-/`ffmpeg.exe`-Dateien hatten beim Lauf SHA-256 `51e0780cd881f83749b029ed716cbb841c2eac6289f418050f2f2961b158896b` und `05f4251bce9293c2ab492cb17ca7724a0ffd0d06c881ba2ee83b82a89c2fc740`.
- Separater optionaler MCP/HTTP-Positivtest: `node --test test/audio-config.test.mjs` mit `FULL192_AUDIO_HTTP_FFPROBE` und `FULL192_AUDIO_HTTP_FFMPEG` auf dieselben lokalen Binaries gesetzt; `2/2 PASS`. Er rief Suche, Inspect und Analyse über den MCP-SDK-Client auf, prüfte gehashte Programme, 24.000 dekodierte Frames, und null Bridge-/DAW-Aufrufe. Ohne diese Umgebungsvariablen bleibt der normale portable Lauf unabhängig von den lokalen Binaries.
- Die Fixture und ihre JSON-Konfigurationen wurden nach dem Lauf entfernt. Keine Standardkonfiguration, Nutzerbibliothek, installierte Extension oder Bitwig-Projektdatei wurde geändert. Diese Evidenz ist offline und ersetzt keine native Bitwig-Abnahme.
