## Aktueller Offline-Stand — Fortsetzung 2026-11-04

Build-ID 2834b199512f3c8c084fde3874a4c14c39706b23d96a8c42fd74d15400345a32 — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING.
Build-Report: builds/main-full191-2834b199512f3c8c084fde3874a4c14c39706b23d96a8c42fd74d15400345a32-2c7d57e8fc434382aae2f0c9b8bb6e1a/build-report.json
Build-Log: builds/main-full191-2834b199512f3c8c084fde3874a4c14c39706b23d96a8c42fd74d15400345a32-2c7d57e8fc434382aae2f0c9b8bb6e1a/build.log

Source Identity v3: 531 Dateien; Source-Manifest-SHA-256 35d0acd2847c3d62f3efcd5eea13cfa801dcf660694c65300faf0631703b81e0; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9.
Archiv-SHA-256 fcdb1d4040c55bd6f3ac7823b750a44a0bac9a75566c57c013ea8da52bb4cb91; Archivmetadaten exakt zur Quelle, sourceUnchangedDuringBuild=true.

Build: Full192-Integration 615/615, Kern-Handler 169/169; 192 Tooldefinitionen / 192 Matrixzeilen; 117 Java-Produktionsquellen, 69 Java-Testquellen / 54 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 112 Assertions und Java-zu-Node/MCP-Vertrag PASS. Evidence-Map: 66 API25_PROXY, 172 NODE_HANDLER, 75 MCP_DISPATCH (überlappend).

CreateNoteClipApi25ProxyTest PASS, 81 Assertions: gebundener Extension.execute-Proxypfad, genau ein createEmptyClip(int), Observerrevision und zwei spätere synthetische hasContent-Getter; Guards, EXECUTION_UNKNOWN/noAutomaticRetry und READBACK_MISMATCH bei Void-No-op. Keine native Cliplänge, Bitwig-Wirkung, Auswahlcursor oder Persistenz bestätigt.

Breite Node-Suite nicht erneut ausgeführt; letzter Lauf im Build e32dc92e: 1.429/1.430 PASS, 0 Fehler, 1 optionaler Skip. Kandidat nicht installiert, Bitwig nicht gestartet, nativeAcceptancePassed=false; native Matrix 192/192 NOT_TESTED, 0 NATIVE_PASS.

Read-only Lifecycle-Status lieferte CONTROL_FAILED/ENOENT. Daher kein Graceful-Stop und kein Ledger-Lesezugriff; GLOBAL_UNKNOWN Seq. 52 bleibt gesperrt. Keine Installation, Admission oder nativen MCP-/Bitwig-Aufrufe. Gesamtziel offen.
## Vorheriger Offline-Stand — Phase CT — 2026-11-03

Build-ID 09660efef8985ed89ac0912df56c48c7c6bc976f8a30396b55636601cbc65962 — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING.
Build-Report: `builds/main-full191-09660efef8985ed89ac0912df56c48c7c6bc976f8a30396b55636601cbc65962-92aca1f44fb74315b8d418b2574d8f39/build-report.json`
Build-Log: `builds/main-full191-09660efef8985ed89ac0912df56c48c7c6bc976f8a30396b55636601cbc65962-92aca1f44fb74315b8d418b2574d8f39/build.log`

Build-Manifest-SHA-256 d6fb036b0c4dfe35d020cd8873f0fa42ee226e2f563d51e97215795dc1210780.
Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9.
Archiv-SHA-256 33527007b2472fc33f99313ca7542e96bfb657cd2a3489e656662bb4bb2b7f5e; sourceUnchangedDuringBuild=true.

Full192 615/615; Kern-Handler 169/169; 192 Tooldefinitionen / 192 Matrixzeilen; 67 Java-Testquellen / 52 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions. Evidence-Map: 64 API25_PROXY, 172 NODE_HANDLER und 75 MCP_DISPATCH.

LauncherDefaultsApi25ProxyTest: PASS, 82 Checks; synthetischer API-25-Proxybeleg, keine native Abnahme.

Letzter dokumentierter Breitsuite-Lauf: Phase CS, 182 Dateien, 1.430/1.430 bestanden, 0 Fehler / 0 Skip; Log: `builds/phase-cs-broad-node-suite-efb391ca.log`. Die Breitsuite wurde nicht erneut gegen CT ausgeführt.

Native Acceptance bleibt offen: installed=false, bitwigStarted=false, nativeAcceptancePassed=false; native Matrix 192/192 NOT_TESTED, 0 NATIVE_PASS.

Seq. 52 bleibt gesperrt. Wegen des vorherigen CONTROL_FAILED/ENOENT und der fehlenden PID erfolgten weder Stop noch Ledgerzugriff; keine Installation oder nativen Aufrufe.

## Vorheriger Offline-Stand — Phase CS — 2026-11-03

Build-ID efb391ca307f9eedae926bc6a6138cdd7dd200ef954c138a303b045a6acd4413 — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING. Source Identity v3: 528 Dateien; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9; Build-Manifest-SHA-256 689973515e68b320ff18ba6be88d078fae7c07daf91881d39e5663e76eaec868; Archiv-SHA-256 0c59af12a0f906773560c518555f4aab1b330761fe5ffdb071825b1e573cf90a; sourceUnchangedDuringBuild=true.

Full192 615/615; Kern-Handler 169/169; 192 MCP-Definitionen / 192 Matrixzeilen; 66 Java-Testquellen / 51 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions. Evidence-Map: 63 API25_PROXY, 172 NODE_HANDLER und 75 MCP_DISPATCH (überlappend).

Breite Node-Suite: 182 Dateien, 1.430/1.430 bestanden, 0 Fehler, 0 übersprungen. Build-Report: builds/main-full191-efb391ca307f9eedae926bc6a6138cdd7dd200ef954c138a303b045a6acd4413-a8a41ccaebba446cabb1f75646516843/build-report.json; Build-Log: builds/main-full191-efb391ca307f9eedae926bc6a6138cdd7dd200ef954c138a303b045a6acd4413-a8a41ccaebba446cabb1f75646516843/build.log; Broad-Suite-Log: builds/phase-cs-broad-node-suite-efb391ca.log.

Begrenzte Offline-Evidenz: Playhead über zwei spätere callbackgebundene Extension.execute-Getter; ein fehlender initialer Callback schlägt fail-closed fehl. Launcher Activity über synthetische 16x16 API-25-Bankfixture mit 2.558 Checks, zwei späteren Callback-Frames sowie Revisions- und Receiver-Fences; 0 Mutation. MasterRecording Start und Stop über positive Extension.execute-Pfade mit Guards, einmaligem Dispatch und zwei späteren synthetischen Readbacks. Diese Ergebnisse belegen keine native Bitwig-Wirkung.

Native Acceptance bleibt offen: installed=false, bitwigStarted=false, nativeAcceptancePassed=false; native Matrix 192/192 NOT_TESTED, 0 NATIVE_PASS.

server:status antwortete CONTROL_FAILED/ENOENT; PID 35748 fehlt. Deshalb erfolgten weder Stop noch Ledger-Lesezugriff. Seq. 52 bleibt gesperrt und ungelesen; es gab keine Installations- oder nativen Aufrufe.

## Vorheriger Offline-Stand — Phase CR — 2026-11-03

Build-ID 1f201efa97a77accae403e3b54ee5f88a7883070d3f9ee31cb390d38ff6ccb7d — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING. Source Identity v3: 526 Dateien; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9; Build-Manifest-SHA-256 322603d2561046f0b540b0fa8700c497de2a74613183036426a2c93eb534ff37; Archiv-SHA-256 82a297b8f80319977190f1ef561b3fbef522c4a6f67c4a980093e2252c34b025; sourceUnchangedDuringBuild=true.

192 MCP-Definitionen / 192 Matrixzeilen; 117 Java-Produktionsquellen, 64 Java-Testquellen / 49 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions; Java→Node-Vertrag true.

npm.cmd test: 615/615 bestanden. Breite Node-Suite: 182 Dateien, 1.430/1.430 bestanden, 0 fehlgeschlagen, 0 übersprungen. Parser-SHA-256-Präfixe: ffprobe 51e0780c…, ffmpeg 05f4251b…. Logs: builds/phase-cr-offline-full-build.log, builds/phase-cr-npm-test.log, builds/phase-cr-final-broad-node-suite.log.

bitwig_list_bound_parameters hat einen registrierten MCP-SDK-Readback-Test mit zwei synthetischen Parametern einschließlich Kontext, Werten und Revisionen. Das ist kein API-25- oder nativer Beleg. API-25-Frischebelege für bitwig_get_clip_playhead und bitwig_get_launcher_activity bleiben offen.

Native Acceptance bleibt offen: Der aktuelle Build ist nicht installiert; seine native Matrix steht bei 192/192 NOT_TESTED und 0 NATIVE_PASS. Die historische Verteilung 190 NOT_TESTED / 1 PASS_PARTIAL / 1 BLOCKED gehört ausschließlich zum Altbuild 8e1363d. GLOBAL_UNKNOWN Seq. 52 bleibt gesperrt und ungelesen.

## Vorheriger Offline-Stand — Phase CQ — 2026-11-03

Build 9a192ac1d4873f222934541b0a20602a7892ee93fa37261155196c00d9583740 — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING. Source Identity v3: 526 Dateien; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9; Build-Manifest-SHA-256 8b890163d9cca29176a905d6ff64eed95e036d59a8f237d2b97c6476491037f8; sourceUnchangedDuringBuild=true. Archiv-SHA-256 fd2a65e659675e1a7722b400a518b0d70f69d6f47c92d5294da0deb65e8064fd.

Full192-Integration 614/614; Kern-Handler 169/169; 192 Tooldefinitionen und 192 Matrixzeilen; 117 Java-Produktionsquellen, 64 Java-Testquellen / 49 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions; Node-Vertrag true. Coverage-Map: 172 HANDLER, 75 DISPATCH und 61 API25-Zuordnungen (überlappend); bitwig_list_tracks ist zusätzlich HANDLER-zugeordnet.

Die Zuordnungen beschreiben Offline- und synthetische Evidenz; sie belegen keine native Funktionsabnahme in Bitwig.

Breite Node-Suite: 182 Dateien, 1.428/1.428 PASS, 0 FAIL, 0 SKIP; Log: builds/phase-cq-broad-node-suite-with-parsers.log; Parser-Hashes verifiziert.

Native Acceptance bleibt offen: nativeAcceptancePassed=false; der aktuelle, nicht installierte Kandidat hat 192/192 native Statuswerte NOT_TESTED und 0 NATIVE_PASS. Letzter historischer nativer Status des installierten Builds 8e1363d: 190 NOT_TESTED, bitwig_list_tracks PASS_PARTIAL, bitwig_create_track BLOCKED. GLOBAL_UNKNOWN Seq. 52 bleibt ungelöst und gesperrt.

## Vorheriger Offline-Stand — Phase CP — 2026-11-03

Build 381fef899998c828d6ea89bc8a3b6490ef43d2c6b804d5b5d84fb32925bfb96b — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING. Source Identity v3: 526 Dateien; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9; Build-Manifest-SHA-256 4977211e8c842f46a97d8b8488a713c04333a5f743efc927ffa3be164440f7c5; sourceUnchangedDuringBuild=true. Archiv-SHA-256 e7d6b8b183ce222409cd61ecc88c46c6b48b1d5505773c9cfb629bb73635433f.

Full192-Integration 614/614, Kern-Handler 169/169; 117 Java-Produktionsquellen, 64 Java-Testquellen / 49 Entrypoints; 303 Produktionsklassen / 0 Mismatches; 192 eindeutige Tooldefinitionen; Inspect 104 Assertions. Die Coverage-Map enthält zusätzliche synthetische API-25-Proxybelege sowie NODE_HANDLER- und MCP_DISPATCH-Zuordnungen; diese Ebenen sind überlappend und keine native Funktionsabnahme.

Neu in Phase CP: `bitwig_get_master_recording_state` und `bitwig_get_punch_recording_region` wurden über Extension.execute mit späteren synthetischen Getterframes geprüft. Das bestätigt begrenzte API-25-Lesepfade. `bitwig_configure_punch_recording_region` hat weiterhin keinen positiven API-25-Setzbeleg. Aufnahme, Audio, Routing und Persistenz wurden nicht geprüft.

Breite Node-Suite: 182 Dateien, 1.428 Tests bestanden, 0 fehlgeschlagen, 0 übersprungen; Log: `builds/phase-cp-broad-node-suite-with-parsers.log`. Der Lauf verwendete die lokal vorhandenen FFmpeg-9.0-Parser mit geprüften SHA-256-Hashes.

Native Acceptance bleibt offen: 
nativeAcceptancePassed=false, Kandidat nicht installiert, Bitwig nicht gestartet; für den aktuellen Kandidaten: 192/192 native Statuswerte NOT_TESTED, 0 NATIVE_PASS. Letzte historische native Matrix des installierten Builds 8e1363d: 190 NOT_TESTED, 1 PASS_PARTIAL (bitwig_list_tracks), 1 BLOCKED (bitwig_create_track). GLOBAL_UNKNOWN Seq. 52 bleibt auf Nutzerwunsch gesperrt und wurde weder gelesen noch geändert. Kein Ledger-, Lifecycle-, Admission-, produktiver MCP-Host- oder nativer Bitwig-Aufruf. Das Gesamtziel ist nicht abgeschlossen.
## Vorheriger Offline-Stand — Phase CO — 2026-11-03

Build `af5c8130baaa7ccfd19350f882b647cdcfff81d340e612f18c08663cc0821563`. Source Identity v3: 526 Dateien; Node-Source-SHA-256 `dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9`; Build-Manifest-SHA-256 `e34f7bce832669e270ba50dba105eda7893673e0c37d58c1e44b79a585a0ba8a`; Quellstand während Build unverändert. Archiv-SHA-256 `11e11e966e8756a583303516555739261aafcdb3e88c7a7cf65dd1d74fd5669a`, unabhängig geprüft.

`npm.cmd run build:full191`: Full192-Integration 614/614, Kern-Handler 169/169; 117 Java-Produktionsquellen, 64 Testquellen / 49 Entrypoints; 303 Produktionsklassen / 0 Mismatches; 192 eindeutige Tooldefinitionen; Inspect 104 Assertions. Evidence-Map: 58 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen (überlappend).

Neue synthetische API-25-Proxys: `bitwig_get_performance_mix` (Projektzustand), `bitwig_configure_performance_mix` (ein Crossfade-Setter mit zwei späteren Getterframes), `bitwig_set_track_crossfade` (gebundener Track-Enum-Setter), `bitwig_configure_recording` (zwei gestaffelte Preferences mit späterem Readback) sowie `bitwig_get_track_monitoring` und `bitwig_configure_track_monitoring` (gebundene Statuswerte und ein monitorMode-Setter). Die bisherigen `bitwig_get_recording_settings` und `bitwig_get_track_crossfade`-Reads bleiben enthalten. Keine native Bitwig-, Routing-, Audio- oder Persistenzwirkung daraus abgeleitet.

Breite Node-Suite: 182 Dateien, 1.427/1.428 bestanden, 0 fehlgeschlagen; ein optionaler Parser-Smoke war ohne gesetzte Pfade übersprungen. Mit den lokal vorhandenen, SHA-256-geprüften FFmpeg-9.0-Binärdateien bestand der aktuelle Full192-Integrationslauf 614/614 ohne Skip.

Der erste kombinierte Lauf fand einen fehlenden synthetischen Projektkonstanten-Namen; der nächste Lauf fand falsche `CursorTrack.name()`- und `isActivated()`-Proxytypen. Nach Korrektur auf die passenden API-25-Handletypen bestand der finale Build. Alle 192 nativen Statuswerte bleiben `NOT_TESTED`; `nnativeAcceptancePassed=false`. Kandidat nicht installiert, Bitwig nicht gestartet. `GLOBAL_UNKNOWN` Seq. 52 bleibt auf Nutzerwunsch gesperrt und wurde nicht gelesen oder geändert. Gesamtziel und native Abnahme bleiben offen.

## Vorheriger Stand — Phase CN — 2026-11-03

Build 004415b72ca94b72a01b8c94982e56acf2b899a6049ce4761a3ce54332a58f66; das Inventar führt 192 eindeutige Tooldefinitionen. Full192-Integration 614/614; Kern-Handler 169/169; 63 Java-Testquellen / 48 Entrypoints, alle bestanden.

Evidence-Map: 52 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen. Neue API25-Zuordnungen: bitwig_get_arranger_loop → SetArrangerLoopApi25ProxyTest; bitwig_get_recording_settings → TransportPreferencesRecordingApi25ProxyTest; bitwig_get_track_crossfade → PerformanceMixStateApi25ProxyTest. Die Proxybelege bleiben synthetisch; alle nativen Werte NOT_TESTED.

## Vorheriger Offline-Stand — Phase CM — 2026-11-03

Build `4cdc52cdcb1b7ebaa08637a031df94f6f6c77cdfbe0bc86a09fed7b568fbcbcc`; das Full192-Inventar enthält 192 eindeutige Tooldefinitionen. Full192-Buildintegration 614/614, Kern-Handler 169/169, 61 Java-Testquellen / 46 Entrypoints; alle 46 Entrypoints liefen im finalen Offline-Build durch.

Evidence-Map: 49 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; Kategorien überlappen und sind keine Funktionsquote. Neue Proxyreferenzen: `bitwig_get_send_bank` → `SendBankStateApi25ProxyTest`, `bitwig_select_note` → `SelectNoteApi25ProxyTest`, `bitwig_get_clip_playback_settings` → `GetClipPlaybackSettingsApi25ProxyTest`.

Alle Belege bleiben offline/synthetisch. Native Acceptance ist false, alle 192 nativen Statuswerte `NOT_TESTED`; Seq. 52 bleibt gesperrt. Details: `TEST_RESULTS.md` und `HANDOVER.md`.

## Vorheriger Offline-Stand — Phase CL — 2026-11-03

Build `881ed4183089e34a9dd96ec43e99cce88402677530a2a4ee1014767af2a778a1`; Source Identity v3: 520 Dateien, Manifest-SHA-256 `b1b44fd189c7cc9244cbf91d55c7446162081e56148e7b9aa551644ab2beab9a`; Archiv-SHA-256 `0fcb357805ba78d88d75573e4a0abb623b51de457cb1ffde08a67bdbaccd971f`.

Das Full192-Inventar führt 192 eindeutige Tools. Evidence-Map: 46 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; Kategorien überlappen. `ActionsApi25ProxyTest` ergänzt `bitwig_list_actions`; `ClipPlaybackSettingApi25ProxyTest` ergänzt den Shuffle-Setterpfad für `bitwig_set_clip_playback_setting`. Beide Belege bleiben synthetisch.

Full192-Buildintegration 614/614; Kern-Handler 169/169; 117 Java-Produktionsquellen, 58 Testquellen / 43 Entrypoints; 303 Klassen / 0 Mismatches; Inspect 104 Assertions; Java→Node/MCP-Verträge 5/5. Die breite Node-Suite: 1.423/1.424 PASS, 0 FAIL, 1 optionaler Skip; der lokal gepinnte Real-Parser-Smoke bestand in der Full192-Inventardatei mit 608/608 ohne Skip.

Alle 192 nativen Werte `NOT_TESTED`; nnativeAcceptancePassed=false; Kandidat nicht installiert, Bitwig nicht gestartet. Seq. 52 bleibt gesperrt. Details: `TEST_RESULTS.md` und `HANDOVER.md`.

## Vorheriger Offline-Stand — Phase CK — 2026-11-03

Build `2e13298c524a2a77d96f83b24ce8d02c477f32703ef1d01415e271dc9b567b9d`; Source Identity v3: 518 Dateien, Manifest-SHA-256 `69313505c4a2b98a34ac1381d73983d203c9a2b0e7b50e5545a593e8cba7e5f5`; Archiv-SHA-256 `431e5503df2d10d7a2e5c134b84b5478a75bca405c93f50824eb02ea82650e49`.

Das Full192-Inventar führt 192 eindeutige Tools. Die Evidence-Map zählt 44 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; die Ebenen überlappen. Drei Java-Fixtures ergänzen vier Toolpfade: `bitwig_set_parameter`, `bitwig_set_bound_parameter`, `bitwig_cancel_browser` und `bitwig_set_arranger_loop`, jeweils mit begrenzten öffentlichen API-Aufruf- und synthetischen späteren Readbacknachweisen.

Build-Integration 614/614, Kern-Handler 169/169; 117 Java-Produktionsquellen, 56 Testquellen / 41 Entrypoints, 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions; beide Java→Node/MCP-Verträge 5/5. `sourceUnchangedDuringBuild=true`, Archivhash unabhängig gegengeprüft. Native Acceptance false, nicht installiert, Bitwig nicht gestartet; alle 192 nativen Werte bleiben `NOT_TESTED`. Seq. 52 bleibt gesperrt.

## Vorheriger Offline-Stand — Phase CI — 2026-11-03

Build `0cc0f5b2226b7654b16424113fb56b8d613b9131b08118501ec3adb4e0ab3962`; Source Identity v3 umfasst 512 Dateien, Manifest-SHA-256 `b4302d3a7c7559273b39d98df97ae00a091c60ec43212d0afd4f14ae8a33ca85`; Archiv-SHA-256 `dffe795a8ec69376bbd5a1c80896205c2d3718cceab8c8369521ef86f773bfcc`.

Das MCP-Offlineinventar führt 192 eindeutige Tools. Die getrennte Evidence-Map zählt 38 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Referenzen; Kategorien überlappen. Vier API-25-Testklassen ergänzen die Offlinezuordnung für Note-Edit/Delete, Note-Input-Tabellen und Send-Konfiguration. Diese Referenzen sagen nichts über eine bestätigte DAW-Änderung aus.

Build-Integration 614/614, Kern-Handler 169/169; Java 117 Produktionsquellen, 50 Testquellen / 35 Entry-Points, 303 Produktionsklassen / 0 Abweichungen. Alle 192 aktuellen nativen Statuswerte bleiben `NOT_TESTED`; nnativeAcceptancePassed=false, nicht installiert, Bitwig nicht gestartet, GLOBAL_UNKNOWN Seq. 52 gesperrt.

## Vorheriger Offline-Stand — Phase CH — 2026-11-03

Build d61f41da9b31c6116ed8889187d7a0a6bb95471cde0f1abb029b9677135e890f; Source Identity v3 umfasst 506 Dateien, Manifest-SHA-256 3b38e899b8575a0609d5df4b237925d062eeb69ef2d95e497147649848890431. Archiv-SHA-256 9e75a01e5ed4dc8a4f904cdd6a2531e7caffdefeb039b6747201527b31cb86a0.

Neu ist der API-25-Proxytest WriteNotesApi25ProxyTest für bitwig_set_notes: echter Extension.execute→writeNotes-Pfad, leere Zielzelle vor dem Setter, exakt ein Clip.setStep(0, 3, 64, 96, 0.5), zwei spätere öffentliche Getterticks und erhaltene Nachbarnote. Das ist synthetische Proxy-Evidenz, keine native Bitwig-, Persistenz- oder Audioverifikation.

npm.cmd run build:full191 und direktes npm.cmd test bestanden mit 614/614; Kern-Handler 169/169. Java-Build: 117 Produktionsquellen, 44 Testquellen / 29 Entrypoints, 303 Klassen / 0 Mismatches; Inspect 104 Java-Assertions; Java→Node/MCP-Verträge jeweils 5/5. Breite Node-Suite: 181 Dateien / 1.424/1.424 PASS, 0 Fehler/Skips, mit SHA-256-geprüften lokalen FFmpeg-9.0-Binaries; debug-state-http-preview.test.mjs ausgelassen.

Die Evidence-Map klassifiziert 192 Tools: 31 API25_PROXY, 171 NODE_HANDLER, 75 MCP_DISPATCH, nicht exklusive Referenzzahlen. Für alle aktuellen Kandidaten bleiben native Statuswerte NOT_TESTED; nnativeAcceptancePassed=false, nicht installiert, Bitwig nicht gestartet. Historische native Matrixwerte bleiben getrennt ausgewiesen. Seq. 52 bleibt gemäß Nutzerentscheidung gesperrt; das Gesamtziel ist offen.

## Vorheriger Offline-Stand — Phase CG — 2026-11-03

Kandidat 08b55885f8389d6170da929047ddc27b7bf0d39db77e2e4c4eba84fc23566c11; Source Identity v3 bindet 505 Dateien; Manifest-SHA-256 ea619abcdcaafa5fee7ed9162308605dc2fe9c339b19f203b67315f2519e1e67. Quelle blieb während des Builds unverändert.

Neu: test/full192-tool-evidence-map.mjs klassifiziert die Offline-Belege für alle 192 Tools nach API25_PROXY, NODE_HANDLER und MCP_DISPATCH. Die Zuordnungszahlen sind nicht exklusiv: 27 API-25-Proxy-, 171 Handler- und 75 Dispatch-Referenzen. Für kein Tool wird native Verifikation behauptet; explizite syntheticOnly-Quellen werden gesondert ausgewiesen.

Zwei API-25-Proxytests ergänzen den Vertrag: NoteInputConfigurationPositiveSafetyTest prüft die exakte MPE-/Aftertouch-Setterzuordnung sowie einen ehrlichen Setter-Exception-Receipt; SessionSnapshotApi25ProxyTest prüft sortiertes Prefix-Paging, Offsets, partielle und fehlende Werte, Getterfehler und leere Launcher-Slot-Farbe. Die drei Matrixzeilen bleiben nativ NOT_TESTED.

npm.cmd run build:full191 bestand: Full192-Integration 614/614, Kern-Handler 169/169, 43 Java-Testquellen / 28 Entry-Points, 303 Produktionsklassen und 0 Klassenabweichungen. Breite Node-Suite: 181 Testdateien / 1.424/1.424 PASS, 0 FAIL, 0 SKIP; debug-state-http-preview.test.mjs ausgelassen.

Archiv-SHA-256 609f305d3f82db57e01adfe2dc0a7ddc63bb24d807ae937d9915cdfbd2f683a8. Der Buildscript prüft die SHA-256-Pins der lokalen Gyan FFmpeg 9.0 Binaries und setzt deren Pfade nur für den Offline-Integrationslauf; die Prozessumgebung wird danach wiederhergestellt.

Für den neuen, nicht installierten Kandidaten bleiben alle 192 nativen Statuswerte NOT_TESTED; nnativeAcceptancePassed=false. Die Matrixspalte Letzter nativer Status bewahrt historische Werte des installierten Builds 8e1363d: 190 NOT_TESTED, bitwig_list_tracks PASS_PARTIAL und bitwig_create_track BLOCKED. bitwig_set_absolute_midi_note bleibt im Assessment API_LIMITATION und nativ NOT_TESTED.

Keine Installation, kein Bitwig-Start und keine Ledger-, Lifecycle-, Admission-, produktiven MCP- oder Bitwig-Aufrufe. GLOBAL_UNKNOWN Seq. 52 bleibt auf Nutzerentscheidung gesperrt; das Gesamtziel ist offen.

## Vorheriger Offline-Stand — Phase CF — 2026-11-03

Offline-Kandidat `655ecde381ec9d49b9e0a4d37a14e3eba8770cd5f264560613efa40dedbb6d8b`; Source Identity v3 bindet 502 Dateien, Manifest-SHA-256 `07eddc5a494118f524c1fc42810ed279c89d2cfc119da0020c9766128c6a32cc`, `sourceUnchangedDuringBuild=true`. Katalog: 192 Tooldefinitionen.

Neu zugeordnet sind fünf positive SDK-Getterrouten und fünf API-25-Safetyproxys. Die Coverage-Matrix beschreibt synthetische Readbacks und die konkreten Guardgrenzen; alle nativen Werte bleiben `NOT_TESTED`. Lokale API-25-Interfaces lassen für vollständige Clipinhalte und absoluten Key-Origin keinen belastbaren Readback zu.

`npm.cmd run build:full191` bestand; Kern-Handler 169/169, Java→Node/MCP-Vertrag 5/5. Direktes Full192-Inventar: 608/608 PASS. Breite Node-Suite: 181 Dateien / 1.424/1.424 PASS, 0 Fehler/Skips. Build: 117 Produktionsquellen, 41 Java-Testquellen / 26 Entry-Points, 303 Klassen / 0 Mismatches. Archiv SHA-256 `9a1654fc35e180801891114857f47de603282cdea9830576366d60f258de8376`.

Kandidat nicht installiert; Bitwig nicht gestartet; `nnativeAcceptancePassed=false`. Seq. 52 bleibt gesperrt. Bekannte Unterschiede zwischen installiertem Build und `CURRENT_RELEASE.json` blieben unangetastet. Gesamtziel offen.

## Vorheriger Offline-Stand — Phase CE — 2026-11-03

Offline-Kandidat `fd263df1c8c80efd59484dfc2030e3dfc3d4bc4b6bc2fce124ce3db9f8d928a4`; Source Identity v3 bindet 502 Dateien, Manifest-SHA-256 `8830c2b47ecd36600472a9ceb68a45c9e4fd243a85d1d99ae17ea7e882011e78`, `sourceUnchangedDuringBuild=true`. Katalog: 192 Tooldefinitionen.

Neu sind ein positiver synthetischer MCP-SDK-Receiptpfad für `bitwig_api_query`/`bitwig_api_list_handles`, vier Zuordnungen vorhandener API-25-Proxytests und drei Zuordnungen vorhandener positiver SDK-Getterreadbacks. Die Map und Matrix grenzen diese Belege als Fixture-/Proxy-Evidenz ab; alle nativen Werte bleiben `NOT_TESTED`.

`npm.cmd run build:full191` bestand; Kern-Handler 169/169 und Java→Node/MCP-Vertrag 5/5. Direktes Full192-Inventar: 608/608 PASS. Breite Node-Suite: 181 Dateien / 1.424/1.424 PASS, 0 Fehler/Skips. Build: 117 Produktionsquellen, 41 Java-Testquellen / 26 Entry-Points, 303 Produktionsklassen, 0 Mismatches. Archiv-SHA-256 `5b0f89872a0b046b2c9088a4bd36b0ea0620d0f88408381b8af81533f320b662`.

Kandidat nicht installiert; Bitwig nicht gestartet; `nnativeAcceptancePassed=false`. Seq. 52 bleibt gesperrt. Die bekannten Unterschiede zwischen installiertem Build und `CURRENT_RELEASE.json` blieben unangetastet. Gesamtziel offen.

## Vorheriger Offline-Stand — Phase CD — 2026-11-03

Offline-Kandidat `c4a6edf75d88b628c10e033d211450dcf32ca057b46f8ffb39f51691915b3b44`; Source Identity v3 bindet 501 Dateien, Manifest-SHA-256 `01f062506e48023bded6f3783d0d635514e4304df9976616bf99896efc24a887e`, `sourceUnchangedDuringBuild=true`. 192 Tools. Buildintegration/npm 613/613 PASS; direktes Inventar 607/607; breite Node-Suite 180 Dateien / 1.422/1.422; 0 Fehler/Skips.

Neu: registrierter MCP-SDK-Set/Get-Test für `bitwig_apply_groove_profile`/`bitwig_get_groove_profile` sowie API-25-Zuordnung des vorhandenen `TransportAutomationPositiveSafetyTest` zu `bitwig_transport_automation`.

API-25-Build: 117 Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Klassen / 0 Mismatches. Archiv-SHA-256 `3b529bcf40330db826bc03c283725bd7f8bbe16cd3e6fb7330e18b2b769e8f9c`. Kandidat nicht installiert; Bitwig nicht gestartet; native Acceptance false; alle 192 nativen Statuswerte `NOT_TESTED`.

Read-only-Target enthält Build `8e1363d…`/SHA `591e2c02…`, während `CURRENT_RELEASE.json` Build `c3b996…`/SHA `4366004e…` beschreibt; auch seine erwarteten Vorher-/Fallback-Hashes weichen ab. Seq. 52 bleibt gesperrt; keine Ledger-, Lifecycle-, Admission-, produktiven MCP- oder Bitwig-Aktion. Gesamtziel offen.

## Vorheriger Stand — Phase BY: Full192-Inventar und Build — 2026-11-03

Der aktuelle Offline-Kandidat ist 23fc509ba64117eca0de3aa0395ddf3210229169dd3a4b3353766cddca5e3329. 192 eindeutige Tooldefinitionen und die HTTP-Katalog-/Schemaabdeckung bestanden in der Buildintegration mit 608/608; der direkte gemappte Inventarlauf bestand mit 602/602. Source Identity v3 bindet 495 Dateien; Source blieb im Build unverändert. Archiv-SHA-256 dfa147b1e5bc69dfae3e04a221c0b5aa6aae9c2628c053bdc4d9cb2224cc2c41 unabhängig bestätigt.

bitwig_select_active_device_chain besitzt jetzt einen synthetischen MCP-SDK-Select- und separaten State-Readback. Dieser Node-Servicevertrag belegt keine Java-Observerfolge und keinen nativen Bitwig-Status. Kandidat nicht installiert, Bitwig nicht gestartet; alle aktuellen nativen Statuswerte bleiben NOT_TESTED. Historische Einzelstatus beziehen sich auf Build 8e1363d. Seq. 52 bleibt gesperrt.

## Vorheriger Stand — Phase BX: Full192-Inventar und Build — 2026-11-03

Der aktuelle Offline-Kandidat ist 05a51670f919ee04c331617292b3ee9f2ac5b2911d45e654ff6b81150ebc4137. 192 eindeutige Tooldefinitionen und die MCP-HTTP-Katalog-/Schemaabdeckung bestanden in der Buildintegration mit 607/607; der direkte gemappte Inventarlauf bestand mit 601/601. Source Identity v3 bindet 495 Dateien; Source blieb im Build unverändert. Archiv-SHA-256 e2f963ee77dc7ed4569f58a2a103cf53c5e6339b9c16ac409c3e7d334062fbad unabhängig bestätigt.

Der synthetische Marker-Priming-Fall ist dem Tool bitwig_transport und der Markeränderung bitwig_api_set_value zugeordnet. Das beweist keinen nativen Bitwig-Status. Kandidat nicht installiert, Bitwig nicht gestartet; alle aktuellen nativen Statuswerte bleiben NOT_TESTED. Historische Einzelstatus beziehen sich auf den zuletzt installierten Build 8e1363d. Seq. 52 bleibt gesperrt.

## Vorheriger Stand — Phase BW: Full192-Offlinelauf und API-25-Build — 2026-11-03

Aktueller API-25-Offline-Build: `e76e0615bec2676daa8556bb98883627c6fb086af7dc75fab1087b27cd489146`; 192 eindeutige Tooldefinitionen, 117 Java-Produktionsquellen, 41 Testquellen / 26 Entrypoints, 303 Produktionsklassen und 0 Klassenmismatches. Source identity v3 bindet 495 Dateien, `sourceUnchangedDuringBuild=true`. Archiv-SHA-256: `b6fe637fc7699eb7b40963656a709fe552a07e291f5c76a9bc307f9a6e53d1cd`. Der Kandidat ist nicht installiert; `nnativeAcceptancePassed=false`.


`npm test` startet `test:full192:offline`: gemappte Offline-Toolrouten, HTTP-Katalog und Source-Identity-Tests. Ergebnis **606/606 PASS**, 0 Fehler/Skips; der direkte Inventarlauf bestand mit **600/600 PASS**. Breite Node-Suite: 174 Dateien / **1.408/1.408 PASS**; Kern-Handler 169/169. Sechs neue synthetische Readbacks decken Browser-Wildcard, Scene-Farbe, normalisiertes Tempo, Ergebnisfenster-Scroll, Clip-Löschen und direkte Transportposition ab. Der freie Arranger-Start (z. B. Takt 65) bleibt eine dokumentierte API-Grenze. Das ist ausschließlich Offline-/synthetische Evidenz; kein NATIVE_PASS wurde neu gesetzt. Seq. 52/Writer-Lock gehalten. Der bisherige Full191-Smoke bleibt unter `test:full191:smoke`.

## Vorheriger Stand — Phase BO — 2026-11-03

Zusätzliche synthetische SDK-Abdeckung für Projektmix, Drum-Pad-Mix, Browserresultat und Transport; exakter lokaler Streamable-HTTP-Katalogabgleich für alle 192 eindeutigen Namen und Schemas. Full192 589/589 PASS, 0 SKIP; Node 153 Dateien / 1.353/1.353 PASS, 0 SKIP. Die Arranger-Matrix weist `Clip.getPlayStart()` als ungeklärten API-Kandidaten aus. Der API-25-Kandidat bleibt unverändert und nicht installiert; es gibt keine native Acceptance.

## Vorheriger Stand — Phase BN — 2026-11-03

Neu: Drum-Pad-Set/Get-Readback, vier NoteInput-Fail-Closed-Fälle und bestandener lokaler Parser-HTTP-Smoke für Suche/Inspektion/Analyse. Full192 578/578 PASS, 0 SKIP; Node 145 Dateien / 1.332/1.332 PASS, 0 SKIP. Der API-25-Kandidat bleibt nicht installiert; keine native Acceptance. Historische Matrixwerte sind kein Pass dieses Kandidaten.

## Vorheriger Stand — Phase BM — 2026-11-03

Coverage-Map ergänzt vier Offline-SDK-Verhaltensfälle: zwei positive Pfade (Cursor-Navigation/getter und `transform_notes`/`get_notes`) sowie zwei fail-closed Fälle (Tap-Tempo und Scene-Capture nach API-Eintritt, Effekte unverifiziert). Full192 573 / 572 PASS / 0 FAIL / 1 SKIP; Node-Vollsuite 143 Dateien / 1.322 / 1.320 PASS / 0 FAIL / 2 SKIP. Für den aktuellen Kandidaten gibt es keine native Acceptance; Seq. 52/Writer-Lock gehalten.

## Vorheriger Stand — Phase BL — 2026-11-03

`bitwig_stop_launcher` besitzt einen unabhängigen Playback-Readback. API-25-MIDI-Proxy-Test deckt NoteOn/NoteOff-Callback, Panic-Reihenfolge und Guardstop ab. Full192 569 / 568 PASS / 0 FAIL / 1 SKIP; Vollsuite 140 Dateien / 1.314 / 1.312 PASS / 0 FAIL / 2 SKIP. `MidiNoteLifecycleSafetyTest PASS`; 88 synthetische SDK-Operationspfade; keine native Bestätigung.

## Neuester Stand — Phase BK — 2026-11-03

Neue synthetische SDK-Readbacks: Device-Bind, Browser-Load, Browser-Commit, Note-Clip-Bind und Transport-Nudge. MIDI-Import-Readback ist beim `bitwig_get_notes`-Getter explizit zugeordnet. Full192 568 / 567 PASS / 0 FAIL / 1 SKIP; Vollsuite 140 Dateien / 1.312 / 1.310 PASS / 0 FAIL / 2 SKIP. Gesamt 87 positive Operationspfade; keine native Bestätigung.

## Neuester Stand — Phase BJ — 2026-11-03

Neue synthetische SDK-Handlerbelege: Track erstellen/auswählen, Szene erstellen/starten/stoppen, Clip starten, Akkordfolge und Arpeggio. Full192 563 / 562 PASS / 0 FAIL / 1 SKIP; Vollsuite 136 Dateien / 1.302 / 1.300 PASS / 0 FAIL / 2 SKIP. Gesamt 82 positive Operationspfade; keine native Bestätigung.

## Neuester Stand — Phase BI — 2026-11-03

Zusätzliche synthetische SDK-Handlerbelege: `bitwig_accent_notes`, `bitwig_humanize_note_starts`, `bitwig_quantize_note_starts`, `bitwig_apply_note_swing` und `bitwig_select_remote_control_page`. Full192 555 / 554 PASS / 0 FAIL / 1 SKIP; Vollsuite 1.286 / 1.284 PASS / 0 FAIL / 2 SKIP. Gesamt 74 positive Operationspfade; keine native Bestätigung.

## Neuester Stand — Phase BH — 2026-11-03

Neue synthetische SDK-Handlerbelege: `bitwig_humanize_notes`, `bitwig_legato_notes`, `bitwig_quantize_note_durations`; jeder mit separatem `bitwig_get_notes`-Readback. Full192 550 / 549 PASS / 0 FAIL / 1 SKIP; Vollsuite 1.276 / 1.274 PASS / 0 FAIL / 2 SKIP. Gesamt 69 positive Operationspfade; keine native Bestätigung.

## Neuester Stand — Phase BG — 2026-11-03

Zusätzliche SDK-Readbacks decken `bitwig_control_clip` stop, `bitwig_control_scene` rename und `bitwig_increment_value` ab. Full192 547 Tests / 546 PASS / 0 FAIL / 1 optionaler Skip; Vollsuite 122 Dateien / 1.270 Tests / 1.268 PASS / 0 FAIL / 2 SKIP. Kumulativ 66 Operationspfade.

## Neuester Stand — Phase BF — 2026-11-03

Alle zwölf Enumvarianten von `bitwig_set_track_property` haben nun synthetische positive SDK-Readbacks, einschließlich `monitorMode`, Track-RGBA und Gruppenansicht. Full192 544 Tests / 543 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 119 Dateien / 1.264 Tests / 1.262 PASS / 0 FAIL / 2 SKIP. Kumulativ 63 Operationspfade.

Alle nativen Statuswerte `NOT_TESTED`; Seq. 52/Writer-Lock weiter gehalten.

## Neuester Stand — Phase BE — 2026-11-03

`bitwig_set_track_property` hat zusätzliche positive synthetische Readbacks für Monitor, AutoMonitor, Aktivierung und Name. Noch offen in diesem Enum: MonitorMode, Gruppenansicht und Farbe. Full192 541 Tests / 540 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 116 Dateien / 1.258 Tests / 1.256 PASS / 0 FAIL / 2 SKIP. Kumulativ 60 Operationspfade.

## Neuester Stand — Phase BD — 2026-11-03

Drei positive synthetische Operationspfade ergänzen Track-Arm, Note-Pitch-Inversion und Device-Move. Der Move prüft Quell- und Zielketten separat. Full192 537 Tests / 536 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 113 Dateien / 1.250 Tests / 1.248 PASS / 0 FAIL / 2 SKIP. Kumulativ 56 Operationspfade.

Keine native Bitwig-Ausführung oder Installation; Seq. 52/Writer-Lock weiter gehalten.

## Neuester Stand — Phase BC — 2026-11-03

Drei weitere synthetische Operations-/Readback-Nachweise: Track Pan, Note rooted-scale constraint und Transportautomation Arranger write. Track-Property hat jetzt Mute/Solo/Volume/Pan getrennt geprüft. Full192 534 Tests / 533 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 110 Dateien / 1.244 Tests / 1.242 PASS / 0 FAIL / 2 SKIP. Kumulativ 53 Operationen.

Keine native Wirkung oder Persistenz verifiziert; Seq. 52/Writer-Lock bleiben gehalten.

## Neuester Stand — Phase BB — 2026-11-03

Drei weitere positive synthetische Operationspfade ergänzen `bitwig_set_track_property` (Volume), `bitwig_apply_note_velocity_curve` und `bitwig_delete_parameter_automation`. Letzterer wurde mit echtem `createService`-Wrapper und normaler Scope-Sicherheit gegen eine getrennte synthetische Bridge getestet. Full192 531 Tests / 530 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 107 Dateien / 1.238 Tests / 1.236 PASS / 0 FAIL / 2 SKIP. Kumulativ 50 Operationspfade.

Keine native Bitwig-Wirkung bestätigt; Seq. 52/Writer-Lock bleiben gehalten.

## Neuester Stand — Phase BA — 2026-11-03

Drei weitere Tooloperationen haben positive synthetische SDK-Readbacks: `bitwig_select_scene` (Auswahlgetter), `bitwig_increment_bound_parameter` (separater ranged-value getter) und `bitwig_browser_open` (Ergebnisfenster über `bitwig_browser_search`). Full192 528 Tests / 527 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 104 Dateien / 1.232 Tests / 1.230 PASS / 0 FAIL / 2 SKIP. Kumulativ 47 positive Operationspfade.

Keine native Bitwig-Ausführung oder Installation; Seq. 52 und Writer-Lock bleiben gehalten.

## Neuester Stand — Phase AZ — 2026-11-03

Drei weitere Operation-/Readback-Fälle ergänzen den Toolinventar-Nachweis: Euclidean-Notengenerierung, Solo-Property für `bitwig_set_track_property` und Rename-Aktion für `bitwig_control_clip`. Mute und Clip-Farbe besitzen je einen separaten bestehenden Positivtest. Insgesamt 44 positive synthetische Operationspfade. Full192 525 Tests / 524 PASS / 0 FAIL / 1 optionaler SKIP; Vollsuite 101 Dateien / 1.226 Tests / 1.224 PASS / 0 FAIL / 2 SKIP.

Kein nativer Bitwig-Nachweis, kein Produktionsbuild und keine Installation. Seq. 52 und Writer-Lock bleiben gehalten.

## Neuester Stand — Phase AY — 2026-11-03

Fünf Toolzeilen erhielten zustandsbehaftete positive synthetische MCP-SDK-Schreib-/Readback-Tests: `bitwig_insert_device`, `bitwig_create_note_clip`, `bitwig_control_clip` (Farbe), `bitwig_set_cursor_device_enabled` und `bitwig_set_cursor_device_view`. Zusammen mit dem vorherigen Stand sind 41 positive synthetische Schreib-/Readback-Pfade erfasst. `bitwig_duplicate_clip_content` ist als erwarteter `CONTENT_DUPLICATION_UNVERIFIED`-Receipt dokumentiert, nicht als positiver Erfolg.

Full192-Dispatch/Inventar: 522 Tests / 521 PASS / 0 FAIL / 1 optionaler Skip; die Matrix bestätigt 192 eindeutige registrierte Toolnamen und Aufrufzuordnungen. Vollsuite: 98 Dateien / 1.220 Tests / 1.218 PASS / 0 FAIL / 2 SKIP. Die Fixtures belegen keine native Bitwig-Wirkung. Kein Produktionsbuild geändert/installiert; Seq. 52 und Writer-Lock gehalten.

## Neuester Stand — Phase AX — 2026-11-03

Zwölf Toolzeilen erhielten neue positive Offline-MCP-SDK-Schreib-/Readback-Tests: `bitwig_delete_notes`, `bitwig_duplicate_device`, `bitwig_delete_device`, `bitwig_duplicate_scene`, `bitwig_move_scene_to_end`, `bitwig_copy_clip`, `bitwig_move_clip`, `bitwig_create_cue_marker`, `bitwig_delete_cue_marker`, `bitwig_set_workspace_view`, `bitwig_set_launcher_default` und `bitwig_set_master_recording_active`. Zusammen mit den früheren Pfaden sind 36 solche synthetischen Tests/Operationen dokumentiert.

Full192-Dispatch/Inventar: 516 Tests / 515 PASS / 0 FAIL / 1 optionaler Skip; 192/192 registrierte Tools wurden den Handler-/SDK-Aufrufen zugeordnet. Vollsuite: 92 Dateien / 1.208 Tests / 1.206 PASS / 0 FAIL / 2 SKIP. Offline-Service-Doubles sind kein nativer Funktionsbeleg. Kandidat nicht geändert/installiert, Seq. 52 und Writer-Lock gehalten; keine nativen oder Lifecycle-Aufrufe.

## Neuester Stand — Phase AW — 2026-11-03

Die Full192-Tool-Map und Coverage-Matrix wurden um neun positive synthetische MCP-SDK-Schreib-/Readback-Pfade erweitert: Taktart, Parameter-Reset, Metronom, Aufnahmevorgaben, Arranger-Loop, Track-Crossfade, Track-Monitoring, Punch-Recording-Region und Performance-Mix. Full192-Lauf: 505 Tests, 504 PASS, 0 FAIL, 1 optionaler Skip; die Prüfung bestätigt 192/192 eindeutige Toolnamen, Handleraufrufe und SDK-Aufrufrouten. Vollsuite: 82 Dateien, 1.186 Tests, 1.184 PASS, 0 FAIL, 2 SKIP.

Diese Zählung belegt registrierte Offline-Aufrufpfade und synthetische Testzustände. Sie ändert keine native Statusangabe. Der Offlinekandidat 58d707… blieb nicht installiert; Seq. 52/Writer-Lock bleiben gehalten. Es erfolgten keine Ledger-, Lifecycle-, Admission-, Installations- oder nativen MCP-/Bitwig-Aufrufe.

## Neuester Stand — Phase AV — 2026-11-03

Offline-Kandidat 58d707abe4c158fd04e656443d4d4f0009368fe27791aa82c06f34b6b4570f24, Archiv-SHA-256 0f938f73df5a1f828b6f9147c3162a0ee604335fbcf0ff6b1ba9b79f8c10862c. Buildreport: 192 Tooldefinitionen, 117 Java-Produktionsquellen, 35 Testquellen / 20 Entrypoints, 303 Produktionsklassen und 0 Klassenmismatches; Archivmetadaten stimmen exakt. Kandidat nicht installiert; nnativeAcceptancePassed=false, bitwigStarted=false.

Der Offline-Build bestand inklusive Integration 192 Definitionen, 93/93 gepinnter Namen, 138 lokaler Module, 0 Bridge-Aufrufen, Kernhandlern 162/162, Java-Entrypoints 20/20 und Java→Node-Scope-Receiptvertrag 5/5. Die vollständige Node-Suite bestand mit 73 Dateien, 1.168 Tests, 1.166 PASS, 0 FAIL, 2 SKIP. Gezielter MCP-SDK-Dispatch und Full192-Inventar: 496 Tests, 495 PASS, 0 FAIL, 1 optionaler Audio-Parser-SKIP; 192/192 Toolnamen und Handler wurden aufgerufen.

Fünfzehn zusätzliche positive Offline-SDK-Pfade prüfen: bitwig_create_track/bitwig_delete_track mit separatem Trackinventar, bitwig_duplicate_track, bitwig_group_tracks, bitwig_create_scene plus list_scenes-Readback, bitwig_set_notes plus get_notes-Readback, bitwig_import_midi_notes plus get_notes-Readback im relativen Raster, bitwig_move_track mit separatem Ordnungs-/Parent-Readback, bitwig_edit_notes mit expectedCurrent und anschließendem get_notes-Readback, bitwig_set_bound_parameter mit get_ranged_value-Readback, bitwig_set_track_property mit get_track-Readback, bitwig_configure_send mit getrenntem Send-Readback, bitwig_set_clip_playback_setting mit Playback-Settings-Readback, bitwig_set_parameter plus get_parameter-Readback, bitwig_set_send_value plus get_ranged_value-Readback sowie bitwig_control_scene mit action=delete plus list_scenes-Readback. Zustandsänderungen kommen aus synthetischen Testservices; diese Tests belegen weder native Bitwig-Wirkung noch Persistenz.

Drei synthetische API-25-Proxyregressionen prüfen CueMarker.launch, Timeline-Sichtbarkeit und Transportautomation. Transportautomation unterscheidet jetzt eine bekannte Ablehnung vor API-Eintritt, UNKNOWN nach Eintritt ohne Rückkehr und UNKNOWN bei fehlendem Evidence-Frame; der Receipt nennt den typisierten API-Aufruf.

Phase C offline: Es gibt keinen belegten direkten MCP/API-25-Weg, einen Arranger-Clip auf benannter Spur bei absoluter Bar 65 zu erzeugen und danach Track, Position, Dauer und Noten unabhängig zu lesen. bitwig_import_midi_notes schreibt nur in relative Steps eines gebundenen Launcher-/Selection-Rasters; bitwig_get_arranger_state liefert Statusseiten und höchstens 256 Zellen am aktuell ausgewählten Cursor, ohne vollständige Timeline-/Clipidentitätsbestätigung. create_note_clip, move_clip und Launcher-Dateiimport zielen auf Launcher-Slots. Der offizielle Bitwig-Guide dokumentiert GUI-Drag in eine gewünschte Timelineposition sowie Launcher-Aufnahme in den Arranger; diese Wege wurden hier nicht ausgeführt oder unabhängig verifiziert. Der separate SongStructure-DAWproject-Exporter kodiert Bar 65 in 4/4 als Beat 256 und 16 Takte als 64 Beats; Bitwigs Importwirkung und Readback bleiben offen. Vollständige Machbarkeitsmatrix: BITWIG_API_LIMITATIONS.md.

logs/audit.jsonl blieb bei 973422 Byte und SHA-256 52600008BE4BA7E8BA6CE0C5F8263404833F19D40ECFF4415E77FBB406A60FD1. Der unabhängige Klassenhashvergleich bestätigte 4 neue + 27 geänderte Klassen, keine fehlenden Klassen; die Operation-Klasse ist geändert, nicht hinzugefügt. GLOBAL_UNKNOWN Seq. 52 bleibt gesperrt; kein Ledger-, Lifecycle-, Admission-, Installations- oder nativer MCP-/Bitwig-Aufruf erfolgte. CURRENT_RELEASE.json bleibt bei c3b996… / 93 Tools. Für den nicht installierten Kandidaten 58d707… sind alle 192 nativen Statuswerte NOT_TESTED; die historische installierte Coverage-Matrix weist 190 NOT_TESTED, 1 PASS_PARTIAL (bitwig_list_tracks), 1 BLOCKED (bitwig_create_track) und 0 NATIVE_PASS aus. Die 191-Zeilen-Tabelle in MCP_TOOL_INVENTORY.md ist ein historisches cc53b7-Inventar und beschreibt nicht den aktuellen Kandidaten. Native Phase B/D und Gesamtziel sind offen.

Buildreport und Logs liegen in builds/main-full191-58d707abe4c158fd04e656443d4d4f0009368fe27791aa82c06f34b6b4570f24-67a56b80b1394542918c7be530120220/.

## Vorheriger Full192-Stand — Phase AR — 2026-11-03

API-25-Offlinkandidat e11167915c5bcc5b839f6e867368cef20d51b27eb2d0624f6ad580d49cdc86f2, Archiv-SHA-256 9776c59d96b4fa1455b8a8284736d129f7c34eb4c7edc008977924b57dac761e; 192 Tooldefinitionen, 117 Java-Produktionsquellen, 32 Java-Testquellen / 17 Entrypoints, 303 Produktionsklassen, 0 Klassenabweichungen. Nicht installiert; native Acceptance false.

Der gezielte API-Dispatch plus Full192-Inventarlauf besteht mit 481 Tests, 480 PASS, 0 FAIL und 1 optionalem Audio-Parser-SKIP. Laufzeit-Inventar: 192/192 MCP-SDK-Client.callTool-Namen und 192/192 Handler. Build: Kernbatch 162/162, Java 17/17, Java→Node-Scopevertrag 5/5; Integrationssmoke 192 Definitionen, 93/93 gepinnte Namen, 138 Module und 0 Bridge-Aufrufe. CueStructurePositiveSafetyTest deckt einen einmaligen positiven Marker-Delete mit zwei späteren stabilen Readbacks synthetisch ab.

Die komplette 64-Datei-Node-Suite wurde nach den neuen API-Tests nicht erneut ausgeführt; letzter kompletter Baseline-Lauf davor: 1.134 Tests, 1.132 PASS / 0 FAIL / 2 SKIP. Das produktive Auditlog blieb bei 973422 Byte / SHA-256 52600008BE4BA7E8BA6CE0C5F8263404833F19D40ECFF4415E77FBB406A60FD1. CURRENT_RELEASE.json verweist weiterhin auf c3b996… / 93 Tools; alle 192 nativen Statuswerte bleiben NOT_TESTED, Seq. 52 bleibt gemäß Nutzerentscheidung gesperrt.

## Vorherige Zusammenfassung — Phase AI — 2026-11-03

Offlinekandidat `0a3cea7485d6c1c74d7a42445458521224a87342df43fe4a7b2f068f1088ab8f`; Node-Source-SHA-256 `dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9`; Archiv-SHA-256 `e822fd9b8ce0854cf10f50f6e5f150693c42fd7b41e57395074052989e25be56`. Buildreport: 192 Tooldefinitionen, 117 Java-Produktionsquellen, 30 Java-Testquellen / 15 Entrypoints, 303 Produktionsklassen, 0 Mismatches. Core-HTTP 146/146; Receipt-Vertrag 5/5.

Laufzeit-Inventar zählt im isolierten Testprozess tatsächliche Client.callTool-Aufrufe: 192/192 registrierte Tools und 192/192 instrumentierte Handler. Die statische Transportaufteilung ist 186 InMemoryTransport, 13 Streamable HTTP, 7 Überschneidungen. Vollständige Node-Suite: 64 Dateien, 1.134 Tests, 1.132 PASS / 0 FAIL / 2 SKIP; das historische Preview-Testfile wurde ausgelassen. Gezieltes Inventar: 463 PASS / 0 FAIL / 1 SKIP. Positive synthetische SDK-Fälle prüfen semantische schreibgeschützte Antwortfelder für bitwig_get_arranger_loop, bitwig_get_performance_mix, bitwig_get_master_recording_state, bitwig_get_track_meters, bitwig_get_metronome_settings, bitwig_get_recording_settings, bitwig_get_ranged_value und bitwig_get_parameter_automation; bitwig_select_note und bitwig_configure_note_input_mpe bleiben Dry-runs. Der direkte groupTracks-Orchestratorfall prüft keinen MCP-SDK-Erfolgsweg. Das belegt SDK-Routen und Offline-Verträge, keine native Bitwig-Wirkung.

Die aktuelle API-25-Java-Inspect-Receipt-Regression besteht 104 Assertions über 118 kompilierte Java-Einheiten und den Java→Node/MCP-Vertrag. Sie bestätigt den Offline-Receipt-Pfad, ändert aber keine nativen Toolstatuswerte.

`logs/audit.jsonl` blieb 973422 Byte / SHA-256 `52600008BE4BA7E8BA6CE0C5F8263404833F19D40ECFF4415E77FBB406A60FD1`. Die ältere installierte Buildbewertung bleibt 189 `NOT_TESTED`, 1 `PASS_PARTIAL`, 1 `BLOCKED`, 1 `API_LIMITATION` (0 `NATIVE_PASS`); für den nicht installierten Kandidaten `0a3cea…` sind alle 192 nativen Toolstatus `NOT_TESTED`. `git status` zeigt 34 untracked Einträge und `HEAD` fehlt, daher steht kein nutzbarer Git-Diffbaseline bereit. Kandidat nicht installiert; `nnativeAcceptancePassed=false`. `CURRENT_RELEASE.json` zeigt weiter auf `c3b996…` / 93 Tools. Nutzerentscheidung „Lock beibehalten“ gilt; `GLOBAL_UNKNOWN` Seq. 52 bleibt ungeklärt. Keine Ledger-, Lifecycle-, Lock-, Marker-, Admission-, Installation- oder native MCP-/Bitwig-Aktion.

## Vorheriger Stand — Phase Z — zusätzliche Unknown-Quarantänepfade — 2026-11-03

- `bitwig_set_bound_parameter`, `bitwig_tap_tempo`, `bitwig_play_timed_note`, `bitwig_note_input_panic`, `bitwig_nudge_transport` und `bitwig_commit_browser_device`: synthetisches `EXECUTION_UNKNOWN` bleibt erhalten; Quarantäne blockiert Folgeaufrufe vor einem zweiten Bridge-Aufruf.
- Gezielte Läufe `39/39`, `16/16`, `14/14`, `23/23`, API-Dispatch `11/11`, API/Safety `14/14`; Full192 `334 PASS / 0 Skip`, 192/192 Handler; Map 72 DISPATCH / 120 HANDLER; vollständige Node-Suite `877 PASS / 0 Fail / 0 Skip`.
- Offline-Nachweise plus gezielter Prozess-Safety-Fix für Inspect-Receipts; Offline-Build `99b13bf9…`, Archiv-SHA `2b8fc8eb…`, nicht installiert. Native Full192 bleibt wegen Seq. 52 gesperrt.

## Phase Y — Audio-Parser und zusätzliche Handlerpfade — 2026-11-03

- Full192-Inventar `327 PASS`, 0 Skip, 192/192 Handler; vollständige Node-Suite Exitcode 0.
- Coverage-Map: 79 DISPATCH- und 113 HANDLER-Zuordnungen; der Inventartest prüft 192 eindeutige Namen und instrumentierte Handleraufrufe.
- Audio-MCP/HTTP-Smoke besteht mit kanonischen gehashten Parserdateien; WinGet-Shim-Symlinks werden durch den sicheren Pfadcheck korrekt verweigert.
- Zusätzlich getestet: Tap-Tempo unknown ohne Retry, MIDI-Import mehrdeutiger Überlappung vor Service und `increment_value`-Context/CAS im echten Adapter-Dry-run.
- Nur Offlinebelege; `NATIVE_PASS=0`; Seq. 52 gesperrt.

## Phase X — API-25-Transport-Guards — 2026-11-03

- `ClipPlaybackSettingsSafetyTest` und `PunchRecordingRegionSafetyTest` blockieren Setter bei `transport.isPlaying=true`; synthetische API-Proxies, keine Bitwig-Verbindung.
- Offline-Build `91119a32…`, Archiv-SHA `521ba12d…`; Full192-Inventar 323 PASS / 1 optional übersprungen, 192/192 Handler; vollständige Node-Suite Exitcode 0.
- Kein nativer Pass. Seq. 52 bleibt gesperrt.

## Phase W — Cue-, Clip- und Automation-Fail-Closed-Fälle — 2026-11-03

- Automation-Delete: `verified:false` verhindert Clear und ergibt `READBACK_FAILED` (`37/37`); Cue-Delete behält `dryRun:true` (`14/14`); Clip-Playback-Setting verlangt `expectedCurrent` (gezielt `1/1`).
- Full192-Inventar `323 PASS` / 1 optional übersprungen, 192/192 Handler; volle Node-Suite Exitcode 0.
- Build `6bf47ade…`, Archiv-SHA `31509bd8…`; Offlinebelege, keine Installation/nativ verifizierte Wirkung. Seq. 52 bleibt gesperrt.

## Vorherige Phase V — API-, Recording- und Parameter-Safety-Grenzen — 2026-11-03

- `bitwig_api_invoke`-Schema verweigert fehlende Bestätigung vor Dispatch; Recording-Schema verlangt vollständiges `expectedCurrent`; Parameter-Setter bricht bei mehrdeutiger/fehlender ID vor `setDirect` ab.
- Gezielte Läufe: 1/1 für Invoke-Guard, 27/27 Transport-/Recordingdatei, 36/36 Geräte-/Mixerdatei. Full192 `320 PASS` / 1 optional übersprungen, 192/192 Handler; vollständige Node-Suite Exitcode 0.
- Build `6bf47ade…`, Archiv-SHA `a127b3b0…`; nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase U — Browser-, Transport- und Parameterfälle — 2026-11-03

- Browser-Paging globaler Offset 33 über Bankoffset 32/local index 1: 22/22; Transport `launcherWrite`: 13/13; mehrdeutiger `bitwig_get_parameter`-Targetfehler: 35/35.
- API-25-Build `6bf47ade…`, Archiv-SHA `662ca226…`; Full192-Inventar `317 PASS` / 1 optional übersprungen, 192/192 Handler; vollständige Node-Suite Exitcode 0.
- Nur synthetische Offlinebelege; nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase T — Note-, API- und Track-Handlerfälle — 2026-11-03

- `bitwig_transform_notes` clipweiter `quantizeClip`-Dry-run: `12/12`; SysEx-Request an `noteInput` wird vor Dispatch abgewiesen: API-Datei `8/8`; `bitwig_get_track` verweigert eine stale Channel-ID vor Snapshot und ohne Retry: Track/Scene/Clip-Datei `9/9`.
- API-25-Build `6bf47ade…`, Archiv-SHA `62405872…`; 192 Tooldefinitionen, 303 Produktionsklassen, 0 Abweichungen. Full192-Inventar `314 PASS` / 1 optional übersprungen; vollständige Node-Suite Exitcode 0.
- Synthetische Offlinebelege; Kandidat nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase S — Dispatch- und Guardlücken — 2026-11-03

- Offlinefälle ergänzen `bitwig_device_container_window` (`scroll`), `bitwig_launch_cue_marker` (`launch`), `bitwig_inspect_plugin_file` (außerhalb konfigurierter Wurzeln, vor Servicezugriff) und Note-Input-Schema-Grenzwerte.
- Gezielt: 34/34 Geräte/Mixer, 26/26 Cue-/Transport, 18/18 lokale Datei/MIDI, 11/11 Note-Tools. Full192-Inventar 311 PASS / 1 optional übersprungen; 192/192 Handler. Gesamte Node-Suite Exitcode 0.
- Build `6bf47ade…`, Archiv-SHA `74ef99ab…`; nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase R — MIDI-Zeitbasen und Transport-/Automation-Schutz — 2026-11-03

- Lokale MIDI-Tests `17/17 PASS`: Format 2 mit unabhängigen Tracks; SMPTE `-29` fps/80 Ticks pro Frame wird vor Servicezugriff mit `MIDI_TIME_BASE_UNSUPPORTED` abgewiesen.
- `ParameterAutomationSafetyTest` und `TransportControlTest` bestehen im API-25-Build; beide arbeiten mit synthetischen Proxies.
- Full192-Inventar `307 PASS`, 1 optionaler Parserfall übersprungen, 192/192 Handler aufgerufen; vollständige Node-Suite Exitcode `0`.
- Kandidat `6bf47ade…` ist nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase Q — Browser-Ergebnisfenster, `scope: 'results'` — 2026-11-03

- Registrierter Handler testet jetzt `scope: 'session'` und `scope: 'results'`; der neue synthetische Fall prüft genau einen `browserResults/window/results`-Serviceaufruf und unveränderte Receipt-Weitergabe.
- Browser-Handlerdatei `21/21 PASS`; Full192-Inventar `304 PASS`, 1 optionaler Parserfall übersprungen; komplette Node-Suite Exitcode `0`.
- Build `83c8592b…` unverändert und nicht installiert; native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Phase P — Java-RangedValue-Lesebeleg — 2026-11-03

- `GraphTest` prüft `bitwig_get_ranged_value` zusätzlich auf Ebene `RangedGetterState.Operation`: initialer Sample zählt nicht, zwei spätere unterschiedliche Ticks bestätigen normalized/raw/display, ein doppelter Tick nicht; Observerrevision bleibt unverändert.
- `npm.cmd run build:full191` bestanden; Full192-Inventar 303 PASS / 1 optional übersprungen, 192/192 Handler aufgerufen.
- Vollständige Node-Suite mit aktuellem Build-Metadatenstand beendet mit Exitcode `0`.
- Kandidat `83c8592b…` nicht installiert; native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Phase O — Relativer MIDI-Import — 2026-11-03

- `bitwig_import_midi_notes` besteht jetzt zusätzlich auf einer synthetischen Format-1-Datei mit separatem Tempo-/Noten-Track, explizitem Quelltrack und -kanal, `sourceStartTick=480`, `targetStartStep=5`, `stepSizeBeats=0.5` und Zielkanal 9. Der Test bestätigt zwei Noten im `selection`-Dry-run und weist Tempo-/Taktartimport, absolute Koordinaten und nativen Erfolg ausdrücklich zurück.
- Testdatei `14/14 PASS`; Full192-Inventar `303 PASS`, 1 optional übersprungen; alle 192 registrierten Handler wurden ausgeführt.
- Vollständige Node-Suite nach dem neuen Test: Exitcode `0`.
- Reguläre MCP/HTTP-Auditrecords wurden an `logs/audit.jsonl` angehängt; aktive Datei 50.614 Byte, Rotationsdatei `.1` unverändert bei 2.096.771 Byte.
- Kandidat `747d3477…` bleibt unverändert, nicht installiert, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorherige Phase N — Arranger-Statusroute und Inspect-Vertrag — 2026-11-03

- `bitwig_get_arranger_state` hat zusätzlich zum direkten Handler-Test einen MCP/HTTP-SDK-Test mit drei synthetischen vollständigen Snapshotbereichen und abschließender Projektidentität. `REGISTERED_STATE_WINDOWS_READ`, `executed=false`, null Bridge-Aufrufe. Kein Bitwig-Readback; nativer Status `NOT_TESTED`.
- Inspect Java-Produktionsregression: 82 Assertions PASS; Java→Node→MCP-Vertrag 2/2 PASS. Der UNKNOWN-Receipt verhindert den Folge-Invoke; Admission-Ledger nur speicherintern.
- Full192-Inventar 302 PASS / 1 optional übersprungen; `npm.cmd test` PASS; vollständige Node-Suite Exitcode 0. Build `747d3477…` unverändert und nicht installiert; native Acceptance false.
- `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt. Keine native MCP-/Bitwig-Aktion, Ledger-/Lifecycleaktion oder neue Admission.

## Vorherige Phase M — Vier MCP/HTTP-Positivpfade — 2026-11-03

- `bitwig_find_device_files` besteht über den registrierten MCP/HTTP-Handler mit temporärer vertrauenswürdiger Metadatei, Hashbindung, Filterprüfung und null Bridge-Aufrufen. Bedienung: [DEVICE_FILE_CONFIGURATION.md](docs/DEVICE_FILE_CONFIGURATION.md).
- `bitwig_batch_status` besteht über MCP/HTTP mit einem synthetischen, ausschließlich im Speicher gehaltenen `RUNNING`-Journal. Das Tool meldet `BATCH_JOURNAL_READ`, `executed=false` und `targetStateReverified=false`; Originaljournal und Bitwig-Projekt wurden nicht gelesen.
- `bitwig_search_tools` besteht über MCP/HTTP als lokaler Registry-Metadatenpfad; keine DAW-Verbindung oder Laufzeitfähigkeit wird behauptet.
- `bitwig_get_time_signature` besteht über MCP/HTTP gegen einen synthetischen Serviceadapter; kein nativer Taktart-Readback.
- Build `747d3477…` bleibt un-installiert, `nnativeAcceptancePassed=false`; `GLOBAL_UNKNOWN` Seq. 52 und alle nativen Statuswerte bleiben unverändert.

## Vorherige Phase L — MCP/HTTP-Erfolgspfad lokaler Audiowerkzeuge — 2026-11-02

- Optionaler Test `test/audio-config.test.mjs` bestand `2/2` über MCP/HTTP: Suche, ffprobe-Inspect und ffmpeg-Analyse einer temporären synthetischen WAV mit Hash-gepinnten lokalen Programmen, Fake-Bridge und null Bridge-/DAW-Aufrufen.
- Portable Full192-Inventarprüfung bestand mit `297` Fällen plus einem optional übersprungenen Parserfall; sie instrumentierte mindestens einen Aufruf je 192 Definitionen. Vollständige Node-Suite: Exitcode `0`.
- Build `578d4fbb…` und Native-Zustände unverändert; der Build ist nicht installiert und `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst. Es wurde keine native Wirkung geprüft.

## Vorheriger Stand — Phase K — Offline-Konfiguration und lokale Audio-Erfolgszweige — 2026-11-02

- Neuer Kandidat `578d4fbb5740f7a3578edc70fc193b82cf0813931f750bc2b87d3b6a58f6241c`, API 25; Node-SHA `8f009d76975d6ce284cfa5a3f68f670e3985c26c7f396ef7d35af11a9c837fc2`; Archiv-SHA `66a422ea88e155461c1c935467053cbdf5028aee77ab2e3f1d7c0b1a8a90b45b`. 192 eindeutige Toolnamen, 303 Klassen, null Paketabweichungen; nicht installiert, Bitwig nicht gestartet, native Abnahme false.
- `createService` unterstützt jetzt die optionalen Betreiber-Variablen `BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE` und `BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE`. Explizite Servicepfade haben Vorrang; relative Umgebungswerte werden an der Projektwurzel aufgelöst. Fehlende Userwurzeln und Parserkonfigurationen wurden nicht rekonstruiert. [Konfiguration und JSON-Form](docs/AUDIO_LOCAL_CONFIGURATION.md).
- MCP-HTTP-Test der env-basierten Audiobibliothek besteht; gezielte Audio-/Startup-Suite `4/4`. Direkter positiver Offlinepfad für Suche, `inspect` und `analyze` auf synthetischer WAV besteht mit `dawCallsIssued=0`; das ist kein Bitwig-Nachweis.
- Gesamte Node-Suite Exitcode 0, Core `145/145`, HTTP/SDK-Katalog `192` Tools / `0` Bridge-Aufrufe, Java→Node-Scope-Vertrag `5/5`. Native Statusverteilung bleibt unverändert; `GLOBAL_UNKNOWN` Seq. 52 ungelöst.
- Der nachgereichte Lifecycleversuch wurde in dieser Phase nicht gesendet: Desktop Commander war offline, während die lokale PID-/Listenerprüfung zum zuvor als RUNNING bezeichneten PID 35748 keinen Prozess und keinen Port-8875-Listener fand. Wegen dieses widersprüchlichen Zustands wurde das Ledger nicht geöffnet.

## Phase J — Neuester Offline-Stand — 2026-11-02

- Build `73e373a269d911ef3712b4df209147a55e8c4b12efb32d3bfa7c4e98fc416c46`, API 25, Node-SHA `f9c788dae46b1994ef1e6bdc08eab2980e8742ab0882b94ebdd8398697c159ba`, 192 eindeutige Toolnamen, 303 Klassen, null Paketabweichungen. Archiv-SHA `5b4da4971a91c23e9c4ad9828fb3700a06cabde0795d56d3d344b948bc0dd1a4`; nicht installiert, Bitwig nicht gestartet, native Abnahme false.
- Full192-Handlerinstrumentierung `296/296`; vollständige Node-Testmenge Exitcode 0; Core-Tests `145/145`; HTTP/SDK-Smoke 192 Tools / null Bridge-Aufrufe.
- Java-Inspect-Produktionsregression `82` Assertions und aktueller Java→Node→MCP-Vertrag `2/2`; historischer Missing-Receipt-Quarantänerepro `1/1`.
- Audio-Defaultpfade zeigen auf Projekt-`docs`; `startServer` reicht explizite Konfiguration weiter. Temporäre Bibliothek über MCP/HTTP mit Fake-Bridge getestet. Aktuelle `AUDIO_LIBRARY_PATHS.json` und `AUDIO_ANALYSIS_BACKEND.json` fehlen; Audio-Inspect-/Analyze-Erfolgszweige bleiben offen und ohne gültige Konfiguration fail-closed.
- `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst. Die Phase-G-Freigabe für einen einzelnen Graceful-Stop und read-only Originalledgerprüfung wurde bereits verwendet; keine neue Native-, Ledger-, Admission-, Installations- oder Restartfreigabe liegt vor.

## Phase D — Katalogänderungsstatus — 2026-11-02

Keine MCP-Tooldefinition wurde ergänzt oder geändert. Der Full192-Katalog bleibt offline bei 192 Definitionen; die neue Review-/Release-API ist intern im Ledgermodul und nicht im MCP-Toolkatalog exponiert. Finaler Build `c42ca77a2bdad868364f462972d11918845d6016ffd31eef883c627fd8724521` meldet 0 Bridge-Aufrufe und keine native Abnahme. Die Aufklärung wurde nicht am Originalledger ausgeführt; Seq. 52 bleibt ungelöst.

## Phase A — Katalog- und Toolstatus — 2026-11-02

Der Offline-Build `79e43365708edc5d21ecad71019322d8071b10c8c1c3514af7eff7b5ca8c2f72` bestätigt `192` eindeutige Source-/SDK-Tooldefinitionen. Das ist kein aktueller Live-`tools/list`- oder Native-Nachweis. `bridgeCalls=0`; keine Toolzeile wurde auf `NATIVE_PASS` hochgestuft.

- Java-Dispatcher `op=inspect` (`path=application`): `PASS_PARTIAL` im echten Java-Dispatcher/JSON-Producer der Offline-Produktionsregression, 82 Assertions.
- `bitwig_create_track`: `BLOCKED`; permanenter globaler UNKNOWN auf Sequenz 52, der Create-Invoke wurde in der Fehlerreproduktion nicht versandt.
- Alle anderen Toolverträge behalten ihre vorherigen Einzelstatus und Belege. Die 16er TEST-Allowlist ist weiterhin keine pauschale Full192-Freigabe.

## Arranger-/MIDI-Fähigkeit — Offline-Quellprüfung 2026-11-02

- `bitwig_get_arranger_state`: sampled state only; `completeArrangerTimeline=false`.
- `bitwig_get_notes` am Arranger-Cursor: relatives Raster ohne stabile Clipidentität; `verified=false`, `clipIdentityVerified=false`. Optionale Navigation bleibt mutierend und der veröffentlichte Toolvertrag `readOnly=false`.
- `bitwig_create_note_clip`: erzeugt einen Launcher-Slot über Track/Scene/Länge, nicht einen Arranger-Clip an absolutem Takt.
- `bitwig_set_notes` / `bitwig_import_midi_notes`: arbeiten auf einem gebundenen relativen Notenraster; kein absoluter Arranger-Zielstart.
- Es gibt in der geprüften 192er-MCP-Oberfläche keinen Toolvertrag für absolute Arranger-Clip-Erzeugung/-Platzierung. Browser-Drag-and-drop, Launcher-Aufnahme und DAWproject sind separate, hier nicht ausgeführte Routen. Keine Toolzeile wird dadurch nativ bestätigt.

## Recovery-/Native-Checkpoint vor Phase A — 2026-11-02 18:22 CET

**Gesamtziel weiterhin aktiv und unvollständig.** Der originale Full192-Hauptserver und die installierte Extension verwenden Build `8e1363d5127f770a850ee6c5377c6dc1da2c0917dbcadd47926fd3fa767e17a6`, API 25 / Bitwig 6.1. Source-Seal und 192 eindeutige Runtime-Tools sind bestätigt. Legacy- und v2-Writer-Recovery erhalten das ursprüngliche Ledger; Start/Stop/Restart haben einen kontrollierten lokalen IPC-Weg.

Die korrigierte Live-Scope-Probe, einmalige TEST-Admission und Trackinventur bestanden. Der folgende einzelne Create-Track-Versuch erzeugte wegen des fehlenden Inspect-Ausführungsreceipts einen **permanenten GLOBAL_UNKNOWN bei Ledger Sequence 52**. Keine weiteren nativen MCP-Aufrufe, Retries, Rollbacks, neue Admission oder Resets. Die ursprünglichen 859 Ledgerbytes und der Marker bleiben unverändert; der UNKNOWN ist append-only erhalten. Keine zusätzliche Spur beobachtet, kein bestätigter Instrumenten-/MIDI-/Parameter-/Persistenz-/Playback-Erfolg.

Ausführliche Übergabe: [FULL192_RECOVERY_HANDOVER_20261102.md](docs/FULL192_RECOVERY_HANDOVER_20261102.md). Vollständiger Anforderungsabgleich: [FULL192_REQUIREMENTS_AUDIT_20261102.md](docs/FULL192_REQUIREMENTS_AUDIT_20261102.md). Eine Änderung der permanenten UNKNOWN-Semantik ist [nur als Entscheidungsvorlage](docs/FULL192_UNKNOWN_REVIEW_PROPOSAL_20261102.md) beschrieben und nicht freigegeben oder implementiert.
Aktuell192 eindeutige Source- und SDK-Runtime-Definitionen; alle93 gepinnten Namen erhalten. `bitwig_set_absolute_midi_note` vorhanden; `bitwig_get_notes.readOnlyHint=false` bleibt wegen optionaler Navigation korrekt. Die bestehende TEST-Admission ist auf16 benannte Workflowtools beschränkt; daraus folgt keine Freigabe sämtlicher192 Tools. Aktuelle persistierte Admission1 überstimmt GLOBAL_UNKNOWN nicht. Weitere Musikschritte wie Transport-/Tempo-/Notenedits sind weder durch die16er Allowlist noch durch eine Katalogzählung automatisch nativ abgenommen.
## Aktuelle Katalogprüfung — 2026-10-30 19:42 CET

- Offline-Tooldefinitionen bleiben 192 eindeutig, darunter bitwig_set_absolute_midi_note. Live-MCP-Registrierung weiterhin nicht geprüft, weil der Serverstart durch WRITER_LOCKED endet.
- Zwei gezielte Regressionen halten die Unterscheidung fest: öffentliches Tool bleibt readOnly=false; Navigation mit scrollToKey(42) führt zu bekannt ausgeführtem, unverifiziertem Receipt und quarantänisiert den Scope ohne GLOBAL_UNKNOWN. Ein nicht navigierender Sample-Read mit executed=false kann unverifiziert bleiben, ohne die Quarantäne auszulösen.
- Vier Offline-Testdateien: 29/29 PASS. Kein MCP initialize/tools/list und kein nativer Handler am Bitwig-Laufzeitpfad.
- Codex-MCP-Metadaten zeigen 190 Einträge im Namespace mcp__bitwig_api_local; diese sind nicht nachweislich der gestoppten Hauptserverinstanz zugeordnet.
- Maschinenbeleg: builds/main-full192-scrollToKey-safety-offline-20261030T1842Z.json.

## Historische Katalogprüfung — 2026-10-30 19:31 CET

- Offline-Import der Hauptserverquelle src/server.mjs: 192 eindeutige Definitionen, bitwig_set_absolute_midi_note enthalten.
- PID 257876 existiert nicht; 8875 ist frei. npm.cmd start wurde versucht, aber durch WRITER_LOCKED abgewiesen. Daher keine aktuelle MCP initialize/tools/list-Laufzeitprüfung und keine Aussage, dass 192 Tools erreichbar registriert sind.
- Die Toolmetadaten, die Codex in der Namespace-Gruppe mcp__bitwig_api_local bereitstellt, umfassen 190 Einträge. Diese Schemata sind nicht als Live-Katalog des gestoppten Hauptservers verifiziert.
- Root build-info benennt b17e, Parent c3e76, API 25 und Quellhash c1152626a6c58a9fde4c01b8a8f2d9cc47e35629824ca0ebc73648aa3d4bd1a9. Installiertes Archiv b17e hat SHA-256 8e7fe62839c3e3e14a6bf02e2a69d97962a65f480c770431c1b2927e7556f5e0; seine eingebettete Node-Quellhash ist 6fbc4001958719d3a3e4e790c8fdd2db955d71dd4fc4b011fe88386c2ec061a.
- Keine Tools wurden am Livehost aufgerufen; keine nativen Funktionstests. Maschinenbeleg: builds/main-full192-start-blocked-20261030T1831Z.json.

## Historischer Runtime-Katalog — 2026-10-30 17:19 CET

- MCP SDK `initialize` + `tools/list` am laufenden Node-Host ergab 192 eindeutige Tools, einschließlich `bitwig_set_absolute_midi_note`.
- Der Runtime-Build ist b17e (`b17e7ddc…a23b9f9f`), Parent c3e76; Health meldet `buildMatches=true`, Bitwig 6.1/API 25 verbunden. 0 pending, Transport aus. Das ist Katalog-/Build-Evidenz, keine native Workflow-Abnahme.
- Laufzeitannotationen: `bitwig_get_notes.readOnlyHint=true` und `bitwig_set_absolute_midi_note.readOnlyHint=false`; der aktuelle lokale `src/server.mjs` definiert `bitwig_get_notes` als `readOnly=false` und seine SHA stimmt nicht mit `build-info.nodeSourceSha256` überein. Der aktuelle Quellstand ist nicht nachweislich im aktiven Host geladen.
- `quarantined=true`, ein blockierter process-local Scope, automatische Recovery aus und keine Persistenz über Serverneustart. Kein nativer Toolaufruf nach Discovery.
- Auf dem Laufzeitkatalog ist `bitwig_get_notes.readOnlyHint=true`, während die aktuelle On-Disk-Definition dieses navigierbaren Tools `readOnly=false` veröffentlicht. Disk-Quelle und laufender Prozess sind nicht identisch.
- Maschinenbeleg: `builds/main-full192-restart-blocked-20261030T1517Z.json`.
# MCP-Toolinventar und Nachweisstand

## Aktueller Laufzeit- und Toolkatalog — 2026-10-30 15:22 CET

- Laufender Hauptserver: Node PID 383232 auf 8875, gestartet über `npm start` mit `src/server.mjs`; BitwigStudioApp PID 375996 auf 8876. Bitwig 6.1/API 25 verbunden, Transport aus.
- Buildmatch ist true für b17e `b17e7ddc1893febe96ac727351458f78b10b90bb7b6d69897411b778a23b9f9f` (Parent c3e76). Archiv SHA-256 `8e7fe62839c3e3e14a6bf02e2a69d97962a65f480c770431c1b2927e7556f5e0`.
- Direkter MCP-SDK-Katalog: 192 eindeutige Runtime-Tools inklusive `bitwig_set_absolute_midi_note`. Der Connector-Katalog bleibt eine separate Zählung.
- Vor dem Workflow war die Quarantäne aus. Polysynth-Gerätebaum/Parameterwerte, ein neuer leerer 16-Beat-Clip in Scene 0, vollständige Slot-Inventur und gebundener Clipcursor wurden gelesen.
- Blockiert: Raster-`scrollToKey(42)` war bekannt ausgeführt, aber der get-notes-Aufruf lieferte `VERIFICATION_UNAVAILABLE`; anschließend `quarantined=true`, ein geblockter Scope. Kein Note-/Parameterwrite; keine weiteren Handler nach Quarantäne.
- Keine Hochstufung der 192 Tools zur nativen Abnahme. Detaillierter Readback: `builds/main-full192-b17e-live-readback-blocked-20261030T1422Z.json`.

## Aktueller Stand — 2026-10-30 02:52 UTC

- Installierte Extension: c3e76/API 25, Build-ID `c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce`, Archiv-SHA-256 `fad497ba82523a9a98c5b4f2901d8b6c12e15bfef0312fb2032af68492f6781e`. Bitwig PID 299432 auf 8876 hat das TEST-Projekt `MCP TEST Full191 c3e76 Native Test 2026-10-30` geladen; Projektdatei-SHA-256 `f8cfaf7e948addcc5581c5636c098487b25b0250281d233864cd8166b2db089f`.
- Root-Kandidat ist konsistent: `build-info.json` meldet c3e76; `src/server.mjs` und `nodeSourceSha256` haben beide SHA-256 `7b81ee1d8acb80dff9be463416e5e57a51eabcb9c5763200b8255db9b9b2991b`.
- Der noch laufende Node-Host PID 257876 auf 8875 meldet über `/version` weiterhin Build 61a6 (`nodeSourceSha256` `89f3552f5ad9cbbe825ead9acd6e4eea54820e56d4a6255ff6d2a9578d3fb2f2`), daher `buildMatches=false`. Health: Bitwig verbunden, Projekt c3e76-TEST, 0 pending; `quarantined=true`, ein blockierter `bridge_process_local`-Scope, automatische Erholung aus.
- Direkter SDK-Read-only-Katalog am laufenden Host: `initialize` + `tools/list` erfolgreich, 191 eindeutige Runtime-Tools. `bitwig_build_production` und `bitwig_edit_notes` vorhanden; `bitwig_set_absolute_midi_note` fehlt. Kein `tools/call`, nativer Handler oder Bridge-RPC.
- Codex-Connector-Metadaten sind eine andere Zählung: 189 Tools; dort fehlen `bitwig_build_production`, `bitwig_edit_notes` und `bitwig_set_absolute_midi_note`. Der c3e76-Quellkatalog hat 192 Tools. Diese drei Stände nicht zusammenziehen.
- c3e76 bleibt nativ 192/192 `NOT_TESTED`, `nnativeAcceptancePassed=false`. Neustart von Node und native Testaufrufe stehen aus; der Nutzer führt den Hostneustart über den Besitzerweg selbst aus. Der alte UNKNOWN-Scope/Journale wurden nicht verändert.
- [Maschinenreadback 02:52 UTC](builds/main-full191-c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce-ae2bde3d15b648399807f2e329510505/native-preflight-readback-20261030T0252Z.json).

## Vorheriger Stand — 2026-10-29 23:22 UTC

- Aktuelle Laufzeit: Node 257876 / 8875 und Bitwig 232920 / 8876; API 25 / Bitwig 6.1. Geladen/installed ist Build 61a6, Archiv-SHA-256 `f3490b9cc95375c72586f4acd10aef823a8a47c28097618da9c10088a1cb3014`, `buildMatches=true`. TEST-Projekt gestoppt, 0 pending, Quarantäne aktiv (ein `bridge_process_local`-Scope, automatische Erholung aus).
- Frischer MCP-SDK-Test am bestehenden Server: `initialize` und `tools/list` PASS, 191 eindeutige Tooldefinitionen. `bitwig_set_absolute_midi_note` fehlt im geladenen Katalog. Kein `tools/call`, nativer Handler oder Bridge-RPC.
- Hauptprojektkandidat cd8f/API 25 ist gebaut und enthält 192 Tools (93/93 gepinnte Namen, 133 lokale Importmodule, 0 Bridge-Aufrufe, Core 133/133; Java-Compile/gezielte Tests PASS). Archiv-SHA-256 `79badd3a1ee9300a011e0445263958a89ad5e138f74f29505dc59eb49cd19ed4`; nicht installiert. Kandidatenstatus 192/192 `NOT_TESTED`.
- Nutzer genehmigte ausschließlich Neustart von Node PID 257876 und Test. Neustart wurde am Gate nicht ausgeführt: aktueller Quellstand cd8f weicht von installierter Extension 61a6 ab; das gepinnte Startmanifest zeigt auf c3b996 / Archiv-SHA `4366004ec03f17938fdfdebcacc74fa87826505e85bdb52db682f064b3b9428a`, ebenfalls nicht installiert. Ein passender 61a6-Node-Quellstartstand ist nicht verifiziert; Neustart aus dem Checkout würde den Mismatch laden und die aktive Prozessquarantäne zurücksetzen.
- 61a6-Native-Zähler bleiben 20 `READBACK_PASS` / 2 `PARTIAL_PASS` / 169 `NOT_TESTED`; diese übertragen sich nicht auf cd8f. Projektdatei unverändert bei 50.330 Bytes / SHA-256 `be966ab49940daed15326188cb3270005f7d3dfa108d737111c2221190438a39`. UNKNOWN-Journal unverändert.
- [Neuer Gate-/Readbackbericht](builds/main-full191-cd8f2b8573d5571b5440b7f3bf1ad97d4d21f581a6e1e94fe117ed9e683f0402-4d906414d24c498189d82b0c77df9203/node-restart-gate-readback-20261029T2322Z.json); [Statusmatrix](builds/full191-tool-status-matrix-20261029.json).

## Runtime- und Abnahmestand vor dem neuesten Readback — 2026-10-29 21:30 UTC

Installiert und geladen bleibt Full191/API 25 Build `61a6d839d860047947d0986d22243a6862a055e6991636c22941179387932814`, Archiv-SHA-256 `f3490b9cc95375c72586f4acd10aef823a8a47c28097618da9c10088a1cb3014`. Passiver Runtime-Readback: Node 257876 auf 8875, Bitwig 232920 auf 8876, Bitwig 6.1/API 25, Buildmatch, Projekt `MCP TEST Full191 Music Workflow`, Transport aus, 0 pending. Quarantäne bleibt aktiv (ein Scope, automatische Erholung aus). Der Neustartversuch von Node wurde vor Ausführung durch `blocked by policy` zurückgewiesen; nach dem UNKNOWN wurden keine nativen Handler gesendet.

Neuer Quell-/Archivkandidat ist Build `764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4`, Archiv-SHA-256 `66339821b82f70aaa3ebdc7e788fec73d7edcd3e2dccaae0fd2fa422667e0b80`. Full191-Offlinesbuild und Klassenverifikation bestanden; nicht installiert oder gestartet, daher für diesen Kandidaten 191/191 nativ `NOT_TESTED`. Die bisherige native Evidenz 20 `READBACK_PASS` / 2 `PARTIAL_PASS` / 169 `NOT_TESTED` gilt weiterhin ausschließlich für den installierten 61a6-Kandidaten. Das rohe `EXECUTION_STATUS_UNKNOWN` bleibt erhalten. [Buildreport](builds/main-full191-764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4-7c85c2e9b0fb410ba6026d338f1ceceb/build-report.json), [Statusmatrix](builds/full191-tool-status-matrix-20261029.json), [Testnachweise](TEST_RESULTS.md).
Post-build Offline-QA im Checkout: `bitwig_set_parameter` ohne optionale `transactionId` dispatcht den Handler genau einmal; gezielter Test 3/3, Core-Suite 132/132. Keine Bridge-/Bitwig-Aktion; native Counts unverändert. [Report](builds/full191-offline-parameter-no-transaction-20261029T213009Z.json).
Zwei getrennte Offline-Builds mit demselben `SOURCE_DATE_EPOCH` stimmen in Build-ID und Archivhash bytegenau überein; der zweite Build ließ `build-info.json` unverändert.
## Historischer Runtime- und Abnahmestand — 2026-10-29 17:04 UTC

Der damalige Kandidat 1dc78c und seine 17:04-Abnahme sind historisch; der oben beschriebene 61a6-Scope ersetzt diesen Status nicht rückwirkend.

## Historischer Runtime-Katalog — 2026-10-29 16:17 UTC

Der laufende HTTP-MCP-Endpunkt auf Port 8875 lieferte über den SDK-Client initialize und tools/list erfolgreich 191 Tooldefinitionen vom Server bitwig-api-mcp 0.1.0. Die für den geplanten Musikworkflow nötigen Tools bitwig_create_track, bitwig_insert_device, bitwig_create_note_clip, bitwig_bind_note_clip, bitwig_set_notes, bitwig_get_notes, bitwig_list_device_parameters, bitwig_set_bound_parameter und bitwig_transport waren vorhanden. Kein tools/call wurde ausgeführt; Toolverfügbarkeit ist kein Ausführungs- oder Bitwig-Nachweis. Für den aktuellen 1dc78c-Build bleiben die nativen Status 191/191 NOT_TESTED.

Statusmatrix-Scope: Das Top-Level-Feld build gehört zum historischen Build bc7889 und hat 11 PARTIAL_PASS, 11 READBACK_PASS, 1 BLOCKED, 168 NOT_TESTED. currentSourceCandidate c2aa hat 3 READBACK_PASS, 1 PARTIAL_PASS, 1 BLOCKED, 186 NOT_TESTED. latestUninstalledCandidate 1dc78c hat 191/191 NOT_TESTED. Diese Zahlen nicht zusammenziehen.

## Historischer Build- und Laufzeitstatus — 2026-10-29 16:01 UTC

Der neueste Full191/API-25-Offlinekandidat ist Build/`nativeExtensionBuildId` `1dc78c4b536f87431ec47a5a0d919d94e12f81a09e3f75d236b879c33c4fcc7d`, Archiv-SHA-256 `7a0995a9976f9a526979e36cf2bb3c7c982e196e43db397ebb7aafba487432ce`. `npm run build:full191` PASS: 191 Tools, 93/93 gepinnte Namen, 133 Module, 116 Java-Produktions-/17 Testquellen, 300 Klassen, 0 Mismatches. Core 126/126 einschließlich MIDI-Planer 7/7; Scene-Playback/Stop je 8/8; `check:integration` PASS ohne Bridge-Aufrufe. `GraphTest` prüft den Selection-Receipt-End-to-End-Pfad.

Das Buildartefakt ist nicht installiert; der Buildreport weist `installed=false`, `bitwigStarted=false`, `nnativeAcceptancePassed=false` aus. Für diesen Kandidaten bleiben 191/191 Native-Toolstatus `NOT_TESTED`. Frühere native Status gehören ihren jeweiligen Builds und Scopes und werden nicht übertragen.

Read-only `/health`-/`/version`-Readback am 2026-10-29 16:01:08 UTC: Node PID 124824 und geladene Extension melden beide Build `c2aa48f8…`, API 25, Bitwig 6.1, `bitwigConnected=true`, `buildMatches=true`; Projekt `MCP TEST Full191 Music Workflow`, Transport gestoppt, 0 pending Commands. Der Bridge-Prozess bleibt mit einem UNKNOWN-Scope quarantänisiert (`automaticRecoveryAllowed=false`, `persistentAcrossServerRestart=false`). Auf Port 8876 lauscht Bitwig PID 172872. Kandidat 1dc78c ist nicht installiert/geladen; die GET-Routen sendeten keinen Bridge-RPC. PID 194816 aus der alten Freigabe fehlt.

Die letzte direkte Antwort galt genau dem bereits installierten Hash `b0d2f7…6774b` und beendeten PID 194816. Sie deckt Kandidat `7a0995…7432ce` und aktuelle PIDs 124824/172872 nicht ab. Vor Austausch/Neustart ist aktualisierte direkte Freigabe nötig. [Buildreport](builds/main-full191-1dc78c4b536f87431ec47a5a0d919d94e12f81a09e3f75d236b879c33c4fcc7d-422cd088998e41ac9c59e799b3f4641e/build-report.json), [Checkpoint](docs/MAIN_FULL191_MUSIC_WORKFLOW_CHECKPOINT_20261029.md), [Toolstatusmatrix](builds/full191-tool-status-matrix-20261029.json).

## Vorheriger Build- und Laufzeitstatus — 2026-10-29 14:33 UTC

Der aktuelle Quellbuild ist `7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb`, API 25, Archiv SHA-256 `3d81a1d583efa25aa64b46497af991bfea315b814e73651ee6c3aad383347781`. Er besteht den Full191-Offlinbuild, den Direkt-HTTP-Integrationscheck ohne Bridge-Aufrufe und Core-Handler-Tests (43/43). Der Trackgruppen-Regressionstest besteht 9/9. Der Kandidat ist **nicht installiert**.

Der bestehende Selection-Unknown-Pfad legt einen erlaubten Exceptiontyp nur bei aktuellem `GUARD_READ_UNKNOWN` in `error.causeType`. Ein späterer Latch-Abbruch trägt den alten Typ nicht als Ursache des neuen Fehlers aus. Der Java-Test deckt Allowlist und die engere Fehlerstatusbedingung ab; native Abnahme ist noch offen.

Installiert bleibt c2aa SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b`; PID 124824 bedient Port 8875. `/version` und `/health` bestätigen Bitwig 6.1/API 25 und `buildMatches=true`, aber `quarantined=true`, ein blockierter Scope, null pending commands. Build 7143 hat 191/191 native `NOT_TESTED`; c2aa-Teilreads sind buildgebunden und nicht übertragbar.

Belege: [Buildreport](builds/main-full191-7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb-612cd8d693604c83a5c0dddce6859bf9/build-report.json), [Vorinstallationsreadback](builds/main-full191-preinstall-7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb-20261029T143352961Z.json), [191er Toolmatrix](builds/full191-tool-status-matrix-20261029.json).

## Vorheriger Build- und Laufzeitstatus — 2026-10-29 14:30 UTC: Build 1426, seitdem superseded

Der neueste Quellbuild ist `1426a67efe740e3732bf832fe2a5e77abaa53bf38274cbde8e9b6bccdbab3d56`, API 25, Archiv SHA-256 `7043dc39ce137c5628cf104f1a17e3ceea63e71b120f2d613de4249a714c4b05`. Er ist offline gebaut/geprüft, nicht installiert und nicht nativ abgenommen. Die 191 Zeilen der Toolmatrix führen diesen neuesten Kandidaten separat mit `NOT_TESTED`.

Installiert bleibt c2aa mit Archivhash `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b`; PID 124824 bedient Port 8875. `/version` und `/health` belegen Bitwig 6.1/API 25 und `buildMatches=true`, aber `nativeSafety.quarantined=true`, `blockedScopeCount=1`, `pendingCommands=0`. Der vorhandene TEST-Projektscope und die Projektdatei blieben unverändert; nach dem Auswahl-`GUARD_READ_UNKNOWN` gab es keine weiteren nativen Handler.

Der Java-Receipt-Patch erfasst nur einen festen allowlistierten Exceptionklassennamen für den bestehenden Callback-Refresh-Unknown-Fall. Die Auswahlursache selbst wurde noch nicht durch Bitwig bestätigt. `nnativeAcceptancePassed=false`; die c2aa-Teilreads werden nicht auf Build 1426 übertragen. [Buildreport](builds/main-full191-1426a67efe740e3732bf832fe2a5e77abaa53bf38274cbde8e9b6bccdbab3d56-bf64f25220b14211968dcdd273acb019/build-report.json) · [191er Matrix](builds/full191-tool-status-matrix-20261029.json)

## Vorheriger Installations- und Laufzeitstatus — 2026-10-29 14:08 UTC

Das freigegebene API-25-Archiv `c2aa48f8…` mit SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b` ist installiert. Der frische Node-Host PID 124824 bedient 8875; `/version` und `/health` bestätigen Bitwig 6.1, API 25 und `buildMatches=true`. Aktuelles Projekt: `MCP TEST Full191 Music Workflow`, Root `479a16e4-9278-4dbd-ad5d-9223b585d61d`, Extension-Instanz `8e0ea04a-455b-4351-9251-f804900013e0`.

Kandidatenspezifisch verifiziert: `bitwig_get_workspace_state`, `bitwig_get_project_mix_state` und `bitwig_list_tracks`. Ein einzelner `bitwig_get_track_selection`-Read endete mit `GUARD_READ_UNKNOWN` an der Editor-Observer-Registrierung; die nachfolgende Health weist einen quarantänisierten Scope aus. Keine weiteren nativen Handler wurden nach diesem Fehler gesendet. Der vorherige UNKNOWN-Scope und das neue UNKNOWN-Ergebnis werden nicht wiederverwendet oder zurückgesetzt.

Die Projektdatei blieb unverändert (50.065 Bytes, SHA-256 `550FFB56FD4094756BEE9AC80A2688938B7181D138F4BE368A2C800B04D26C96`). Es erfolgte kein Save und keine Bitwig-Mutation. Kandidatenstatusmatrix: [Runtime-Readback 14:08 UTC](builds/main-full191-runtime-readback-20261029-1408.json); die Vollabnahme bleibt offen.

Der Quellbaum enthält inzwischen einen **noch nicht installierten** Diagnosebuild `d271fd6e…`, API 25, Archiv SHA-256 `9ca29cec4a6633ef8640d7a60d4c917b2d94f8fa785c10cbc567ef87e80a81ff`. Er ergänzt ausschließlich ein eng allowlist-geprüftes Exception-Klassenfeld im redigierten Selection-Audit. Offlinebuild und Prüfungen bestanden; die Änderung behebt oder bestätigt die Bitwig-Ausnahmeursache nicht. Die installierte Extension und laufende Runtime bleiben auf `c2aa48f8…`.

## Vorheriger Installations- und Laufzeitstatus — 2026-10-29 13:21 UTC

Das freigegebene API-25-Archiv `c2aa48f8…` mit SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b` liegt am Bitwig-Extension-Ziel; der Zielhash wurde erneut bestätigt. Der vorherige Build ist hashgesichert. Der laufende Node-Host PID 194816 meldet weiterhin Build `bc7889e6…`; Read-only `/health` ergibt `buildMatches=false`, `bitwigConnected=true`, API 25, `pendingCommands=0` und `nativeSafety.quarantined=true` mit einem blockierten Scope. Seit Installation wurde kein nativer Handler aufgerufen.

Der Nutzer hat den Neustart genau dieser PID direkt freigegeben. Die automatische Befehlsprüfung hat den Prozessstopp vor Ausführung mit „blocked by policy“ zurückgewiesen; PID 194816 und Listener 8875 laufen weiter. Diese Laufzeitgrenze wird nicht über einen anderen Prozess- oder UI-Weg umgangen. Die frühere native Matrix bleibt ausschließlich an `bc7889e6…` gebunden; für `c2aa48f8…` gibt es noch keine native Abnahme.

Die 191-Zeilen-JSON-Matrix wurde auf die inzwischen erfolgte Installation aktualisiert: `currentSourceCandidate.installed=true`, Archivhash gegen das Extension-Ziel geprüft, Runtimebuild und Quarantäne separat erfasst, Native-Akzeptanz weiterhin `false`. Jede Toolzeile enthält zusätzlich `currentCandidateNativeStatus=NOT_TESTED` (191/191). Die historischen Native-Statuscounts bleiben ausschließlich für `bc7889e6…`.

## Historische Native-Matrix — 2026-10-29

Die 191-Zeilen-Matrix [Full191-Toolstatus](builds/full191-tool-status-matrix-20261029.json) enthält den begrenzten nativen Workflow auf Build bc7889e6…: 11 PARTIAL_PASS, 11 READBACK_PASS, 1 BLOCKED, 168 NOT_TESTED. Die 22 positiven Zeilen belegen nur ihre beschriebenen Teilanwendungen. bitwig_get_track_selection erhielt zwei native Calls; der zweite endete mit GUARD_READ_UNKNOWN und quarantänisierte die Bridge. Das Werkzeug ist daher nicht bestanden.

Die lokale Auditdatei enthält zwischen den zwei Selection-Fehlern 92 native Dispatch-Toolzeilen, speichert aber keine Projekt-/Root-ID. Die Scopezuordnung der Zwischenzeilen bleibt teilweise unbekannt. Ein späterer Workflow-Readback und die gespeicherte TEST-Projektdatei bleiben separat dokumentiert; sie beweisen keine Zuordnung aller Auditzeilen. Details: [Auswahlcallback-Diagnose](docs/MAIN_FULL191_SELECTION_CALLBACK_DIAGNOSTIC_20261029.md) und [Musikworkflow-Checkpoint](docs/MAIN_FULL191_MUSIC_WORKFLOW_CHECKPOINT_20261029.md).

Der Quellkandidat c2aa48f8… / API 25 besteht die dokumentierten Offlineprüfungen und ist inzwischen installiert, aber noch nicht nativ abgenommen. Frühere Native-Ergebnisse werden nicht auf ihn übertragen. [Buildreport](builds/main-full191-c2aa48f8cebc61534fefc3881b9f2d6ec8ef16ae8506c8914347467f85152bcd-c2759ef0129e495a90d6b6dbcff8ccaa/build-report.json). Fehlversuche ohne Ausführung, unter anderem bitwig_track_device_browser und ein unvollständiger quantize-Request, werten keine Toolzeile positiv; bitwig_edit_notes bleibt NOT_TESTED.
## Historisches Auswahlread-Follow-up — 2026-10-28 20:07 UTC

`bitwig_get_track_selection` hat in einem späteren direkten MCP-Preflight `GUARD_READ_UNKNOWN` gemeldet und ist nicht als bestanden eingestuft. Der geplante Track-Create wurde nicht gesendet. Offline ist zusätzlich eine Abweichung zwischen installierter Extension-Provenienz und aktuellem Root-Build belegt; `buildMatches=true` vergleicht nur die gemeldete `buildId`, nicht die `nativeExtensionBuildId` oder `nodeSourceSha256`. Details und genaue Werte: [Auswahlread-Diagnose](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/MAIN_FULL191_SELECTION_READ_DIAGNOSTIC_20261028.md). Keine der übrigen 191 Toolbewertungen wird dadurch hochgestuft.

## Aktueller Root-Katalog — 2026-10-28

Der Root-Entrypoint `src/server.mjs` wurde mit dem integrierten Full191-Kandidaten aktualisiert. Aktiver `/version`/`tools/list`: **191 eindeutige Tools**, Build-ID `d9f5de360d505e33197757b148e24a3010768ba88e3beaf1f86bcda20381564f`. Gepinnter 93er-Release ist unverändert und separat. Offline-/HTTP-Vergleich: [Integration](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/MAIN_FULL191_INTEGRATION_20261028.json).

Native-Live-Evidenz ist begrenzt auf API-25-Build-ID-Gate, direkte 191er-Discovery, Scene-Create-/Cleanup mit unabhängigen Reads sowie eine zusätzliche read-only Gruppe aus sechs no-argument Gettern und vier Vorher-/Nachher-Baseline-Readern. Für diese Gruppe blieben Projekt/Root, Tracks und Arm/Mute/Solo, Mix/Transport, Scene-Inventar und Auswahl unverändert; aufgerufen wurden null MCP-Write-Tools. Interne temporäre Bankfenster-Navigation der List-Handler wurde nicht instrumentiert. Das ist **keine** native Verifikation jeder Toolzeile. Details: [Native Abnahme](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/MAIN_FULL191_NATIVE_ACCEPTANCE_20261028.json), [Read-only Live-Protokoll](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/MAIN_FULL191_LIVE_READ_SMOKE_20261028.json). Nur die zehn konkret ausgeführten Tools erhalten unten einen gruppengebundenen Live-Status; übrige Bewertungen bleiben historische Vertragsmatrix-Evidenz.

Offline ergänzend geprüft: Der gepinnte Ollama-API-Decode verliert im Strukturvergleich Angaben in allen 191 Schemas (2.135 entfernte Angaben, 14 Tests bestanden). Namen und Beschreibungen bleiben erhalten. Dies ist kein Live-Prompt- oder neuer Bitwig-Nachweis; serverseitige Originalschemas unverändert. [Diagnose](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/chat-template-preflight-20261021/HANDOVER.md).

Der dynamische OpenCode-Router verlangt aktuell exakt 191 eindeutige Originalverträge. SHA-256 der serialisierten `name`, `description`, `inputSchema` und `annotations`: `817be6d95991f79a45bec7e9218f9cfe020ffbaf26d2b58a12f80ab066254ab0`. Der Wert wurde direkt mit der archivierten Vertragsliste verglichen; fehlende, doppelte oder geänderte Verträge werden vor MCP-Session-Start zurückgewiesen. Das bestätigt Vertragsintegrität und ändert keinen Tool-Ausführungs- oder Native-Abnahmestatus.


Stand 21.10.2026. Die frühere cc53b7-Matrix ist ein historischer Kandidatenstand. Neuere Belege werden nach Build und Scope getrennt geführt; keine allgemeine 191-Tool-Abnahme behauptet.

## OpenCode 191er Kandidatenbindung — 22.10.2026

Der vollständige MCP-Wirekatalog wurde direkt aus dem späteren Kandidatenmodul über den echten MCP-SDK-InMemory-Transport gelesen: **191 eindeutige Verträge, 191 Handlerfunktionen**, exakt derselbe gepinnte SHA-256-Vertragshash. Der neue Slim-Router verwendet dessen `createMcp(service)` statt den 62er Arbeitsserver oder den 93er aktuellen Release als Backend. Der stdio-Prozess führt diesen Katalogvergleich vor dem Anzeigen der Routertools aus.

Echte OpenCode-CLI-Modellwahl mit MiniMax M3.1 Flash Free leitete einen Aufruf des Kandidatenhandlers `bitwig_search_tools` weiter. Das Ergebnis war ausschließlich lokale Werkzeugregistrierung; `executed=false`, `dawConnectionVerified=false`, `bridgeCalls=0`, `nativeRequests=0`. Status: `MODEL_TOOL_CHOICE_PASS`, nicht `NATIVE_PASS`. [Bericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-dynamic-tool-router-20261021/runs/2026-10-21T21-59-09-242Z-10c0f34d/OPENCODE_191_CANDIDATE_MODEL_CHOICE.json).

Die historische 191-Zeilen-Tabelle unten und ihre `PASS_PARTIAL`/`NOT_TESTED`-Bewertungen wurden nicht verändert. Der ursprüngliche Kandidat unter `drafts/launcher-four-note-post-runtime-20261021` besitzt weiterhin absolute Windows-Importpfade. Eine getrennte normalisierte Integrationskopie liegt jetzt unter `drafts/main-full191-integration-20261028`; sie wurde nicht als aktuelles Release installiert. Keine native Toolzeile wird durch Offline- oder Modellprüfungen hochgestuft.

## Historischer Integrationsstand vor Root-Promotion — 2026-10-28

Die neue Integrationskopie normalisiert 125 absolute Importe (123 im Serverentwurf und 2 im Wartehelfer), löst 133 lokale Module auf und weist null fehlende oder externe Imports auf. Der direkte HTTP-Vergleich bestanden: 191 eindeutige Kandidatentools, alle 93 gepinnten Namen erhalten, gemeinsame erforderliche Felder und MCP-Annotations erhalten, zwei Ressourcen-URIs erhalten. Sieben optionale Eingabefelder und elf Toolbeschreibungen sind neu/anders. Zwei isolierte Fake-Bridges erhielten zusammen null Aufrufe; beide Server meldeten `bitwigConnected=false`.

Der damalige Offline-Stand und der vor Freigabe protokollierte Native-Vorbereitungszustand sind in `MAIN_FULL191_INTEGRATION_20261028.json` historisch erhalten. Root-Promotion und aktuelle Live-Ergebnisse siehe den aktuellen Root-Katalog am Dokumentanfang und `MAIN_FULL191_NATIVE_ACCEPTANCE_20261028.json`.

Der gespeicherte native OpenCode-Lauf **b469c427 auf d9f5** bestätigt einen Launcherclip, vier Noten sowie erste Velocity 0,5 und Dauer 0,125. Vier begrenzte Tool-Schreibaufrufe, 123 unabhängig nachgeprüfte öffentliche Reads und 1.497 Native-Receipts; Audioengine blieb inaktiv. Er nutzte ein kontrolliertes Ein-Tool-Gateway je Stufe. Das beweist noch keine normale Modellbedienung mit allen 191 gleichzeitig angebotenen Tools. Siehe [nativer Viernotenbericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/launcher-four-note-post-runtime-20261021/execution/INDEPENDENT_FOUR_NOTE_RESULT.json) und [zusammengeführte gespeicherte Belege](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/capability-summary-update-20261021/SAVED_NATIVE_WORKFLOW_CHECKPOINT.json).

Der normale vollständige 191er-Clientharness ist offline geprüft. Reale OpenCode-Discovery und vollständiger Providerrequest sind beobachtet; Anbieterantwort 400 ist kein Modell-Toolwahlbeweis. Der getrennte CPU-Kapazitätslauf 311e7509 endete nach 15 Minuten mit LOCAL_REQUEST_DEADLINE ohne bestätigten Prefill; Modell-Toolwahl bleibt offen. [normaler Clientharness](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-normal-client-runtime-20261021/HANDOVER.md); [Kapazitätsreview](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/normal-client-capacity-total-deadline-20261021/CAPACITY_REVIEW.md).

## Historisches Vertragsinventar cc53b7 vom 19.10.2026

Die folgenden 191 Zeilen und ihre Bewertungen bleiben unverändert aus dem alten Kandidatenstand. Sie sind keine aktuelle d9f5-Vollabnahme. Quelle der historischen Schemas: [SCOPE_TERMINAL_20261019_CONTRACTS.json](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/SCOPE_TERMINAL_20261019_CONTRACTS.json). readOnlyHint ist kein Beweis fehlender Cursor- oder Lesenebeneffekte. Aktuelle begrenzte Workflowbelege siehe oben.

| Nr. | Tool | readOnlyHint | Native Evidenz |
|---:|---|---|---|
| 1 | `bitwig_find_preset_files` | true | NOT_TESTED |
| 2 | `bitwig_find_audio_files` | true | NOT_TESTED |
| 3 | `bitwig_inspect_audio_file` | true | NOT_TESTED |
| 4 | `bitwig_find_plugin_files` | true | NOT_TESTED |
| 5 | `bitwig_inspect_plugin_file` | true | NOT_TESTED |
| 6 | `bitwig_get_performance_mix` | true | LIVE_READ_ONLY_GROUP_PASS |
| 7 | `bitwig_configure_performance_mix` | false | NOT_TESTED |
| 8 | `bitwig_get_track_crossfade` | true | NOT_TESTED |
| 9 | `bitwig_set_track_crossfade` | false | NOT_TESTED |
| 10 | `bitwig_get_metronome_settings` | true | LIVE_READ_ONLY_GROUP_PASS |
| 11 | `bitwig_configure_metronome` | false | NOT_TESTED |
| 12 | `bitwig_get_recording_settings` | true | LIVE_READ_ONLY_GROUP_PASS |
| 13 | `bitwig_configure_recording` | false | NOT_TESTED |
| 14 | `bitwig_get_arranger_loop` | true | LIVE_READ_ONLY_GROUP_PASS |
| 15 | `bitwig_set_arranger_loop` | false | NOT_TESTED |
| 16 | `bitwig_inspect_midi_file` | true | NOT_TESTED |
| 17 | `bitwig_import_midi_notes` | false | NOT_TESTED |
| 18 | `bitwig_get_track_bank_window` | true | PASS_PARTIAL |
| 19 | `bitwig_scroll_track_bank_window` | false | NOT_TESTED |
| 20 | `bitwig_get_master_recording_state` | true | LIVE_READ_ONLY_GROUP_PASS |
| 21 | `bitwig_set_master_recording_active` | false | NOT_TESTED |
| 22 | `bitwig_set_note_input_key_translation` | false | NOT_TESTED |
| 23 | `bitwig_set_note_input_velocity_translation` | false | NOT_TESTED |
| 24 | `bitwig_configure_note_input_mpe` | false | NOT_TESTED |
| 25 | `bitwig_map_note_input_aftertouch` | false | NOT_TESTED |
| 26 | `bitwig_get_remote_control_pages` | true | NOT_TESTED |
| 27 | `bitwig_select_remote_control_page` | false | NOT_TESTED |
| 28 | `bitwig_play_timed_note` | false | NOT_TESTED |
| 29 | `bitwig_note_input_panic` | false | NOT_TESTED |
| 30 | `bitwig_search_tools` | true | NOT_TESTED |
| 31 | `bitwig_get_launcher_defaults` | true | NOT_TESTED |
| 32 | `bitwig_set_launcher_default` | false | NOT_TESTED |
| 33 | `bitwig_generate_chord_progression` | false | NOT_TESTED |
| 34 | `bitwig_generate_arpeggio` | false | NOT_TESTED |
| 35 | `bitwig_get_workspace_state` | true | NOT_TESTED |
| 36 | `bitwig_set_workspace_view` | false | NOT_TESTED |
| 37 | `bitwig_continue_transport` | false | NOT_TESTED |
| 38 | `bitwig_select_active_device_chain` | false | NOT_TESTED |
| 39 | `bitwig_restart_transport` | false | NOT_TESTED |
| 40 | `bitwig_launch_cue_marker` | false | NOT_TESTED |
| 41 | `bitwig_create_cue_marker` | false | PASS_PARTIAL |
| 42 | `bitwig_delete_cue_marker` | false | NOT_TESTED |
| 43 | `bitwig_generate_euclidean_notes` | false | NOT_TESTED |
| 44 | `bitwig_humanize_notes` | false | NOT_TESTED |
| 45 | `bitwig_legato_notes` | false | NOT_TESTED |
| 46 | `bitwig_accent_notes` | false | NOT_TESTED |
| 47 | `bitwig_quantize_note_durations` | false | NOT_TESTED |
| 48 | `bitwig_apply_note_velocity_curve` | false | NOT_TESTED |
| 49 | `bitwig_constrain_notes_to_rooted_scale` | false | NOT_TESTED |
| 50 | `bitwig_invert_note_pitches` | false | NOT_TESTED |
| 51 | `bitwig_humanize_note_starts` | false | NOT_TESTED |
| 52 | `bitwig_quantize_note_starts` | false | NOT_TESTED |
| 53 | `bitwig_apply_note_swing` | false | NOT_TESTED |
| 54 | `bitwig_get_time_signature` | true | LIVE_READ_ONLY_GROUP_PASS |
| 55 | `bitwig_set_time_signature` | false | NOT_TESTED |
| 56 | `bitwig_export_note_window` | false | NOT_TESTED |
| 57 | `bitwig_clip_play_range` | false | NOT_TESTED |
| 58 | `bitwig_find_device_files` | true | NOT_TESTED |
| 59 | `bitwig_batch_status` | true | NOT_TESTED |
| 60 | `bitwig_batch` | false | PASS_PARTIAL |
| 61 | `bitwig_build_production` | false | NOT_TESTED |
| 62 | `bitwig_insert_device` | false | PASS_PARTIAL |
| 63 | `bitwig_midi` | false | NOT_TESTED |
| 64 | `bitwig_get_capabilities` | true | PASS_PARTIAL |
| 65 | `bitwig_get_session_snapshot` | true | NOT_TESTED |
| 66 | `bitwig_move_device` | false | NOT_TESTED |
| 67 | `bitwig_select_device_route` | false | NOT_TESTED |
| 68 | `bitwig_list_tracks` | true | LIVE_READ_ONLY_GROUP_PASS |
| 69 | `bitwig_get_track_selection` | true | NOT_TESTED |
| 70 | `bitwig_select_track` | false | NOT_TESTED |
| 71 | `bitwig_list_track_tree` | false | NOT_TESTED |
| 72 | `bitwig_duplicate_track` | false | NOT_TESTED |
| 73 | `bitwig_move_track` | false | NOT_TESTED |
| 74 | `bitwig_group_tracks` | false | NOT_TESTED |
| 75 | `bitwig_duplicate_device` | false | NOT_TESTED |
| 76 | `bitwig_delete_device` | false | NOT_TESTED |
| 77 | `bitwig_get_track` | true | NOT_TESTED |
| 78 | `bitwig_create_track` | false | PASS_PARTIAL |
| 79 | `bitwig_delete_track` | false | NOT_TESTED |
| 80 | `bitwig_set_track_property` | false | PASS_PARTIAL |
| 81 | `bitwig_get_mixer_state` | true | NOT_TESTED |
| 82 | `bitwig_list_devices` | true | PASS_PARTIAL |
| 83 | `bitwig_list_device_tree` | true | NOT_TESTED |
| 84 | `bitwig_get_device` | true | NOT_TESTED |
| 85 | `bitwig_list_device_parameters` | true | PASS_PARTIAL |
| 86 | `bitwig_get_parameter` | true | NOT_TESTED |
| 87 | `bitwig_set_parameter` | false | NOT_TESTED |
| 88 | `bitwig_bind_device` | false | NOT_TESTED |
| 89 | `bitwig_list_bound_parameters` | true | NOT_TESTED |
| 90 | `bitwig_increment_bound_parameter` | false | NOT_TESTED |
| 91 | `bitwig_set_bound_parameter` | false | NOT_TESTED |
| 92 | `bitwig_transport` | false | PASS_PARTIAL |
| 93 | `bitwig_get_drum_pad_bank` | true | NOT_TESTED |
| 94 | `bitwig_set_drum_pad_value` | false | NOT_TESTED |
| 95 | `bitwig_select_drum_pad` | false | NOT_TESTED |
| 96 | `bitwig_scroll_drum_pad_bank` | false | NOT_TESTED |
| 97 | `bitwig_get_drum_pad_mix_state` | true | NOT_TESTED |
| 98 | `bitwig_unmute_all_drum_pads` | false | NOT_TESTED |
| 99 | `bitwig_unsolo_all_drum_pads` | false | NOT_TESTED |
| 100 | `bitwig_get_groove_profile` | true | NOT_TESTED |
| 101 | `bitwig_apply_groove_profile` | false | NOT_TESTED |
| 102 | `bitwig_get_project_mix_state` | true | LIVE_READ_ONLY_GROUP_PASS |
| 103 | `bitwig_unsolo_project` | false | NOT_TESTED |
| 104 | `bitwig_unmute_project` | false | NOT_TESTED |
| 105 | `bitwig_unarm_project` | false | NOT_TESTED |
| 106 | `bitwig_nudge_transport` | false | PASS_PARTIAL |
| 107 | `bitwig_tap_tempo` | false | NOT_TESTED |
| 108 | `bitwig_transport_automation` | false | NOT_TESTED |
| 109 | `bitwig_get_arranger_state` | true | NOT_TESTED |
| 110 | `bitwig_list_clips` | true | PASS_PARTIAL |
| 111 | `bitwig_list_scenes` | true | LIVE_READ_ONLY_GROUP_PASS |
| 112 | `bitwig_get_scene_playback` | true | NOT_TESTED |
| 113 | `bitwig_launch_scene` | false | NOT_TESTED |
| 114 | `bitwig_stop_launcher` | false | NOT_TESTED |
| 115 | `bitwig_stop_scene` | false | NOT_TESTED |
| 116 | `bitwig_get_scene_selection` | true | LIVE_READ_ONLY_GROUP_PASS |
| 117 | `bitwig_select_scene` | false | NOT_TESTED |
| 118 | `bitwig_create_scene` | false | NOT_TESTED |
| 119 | `bitwig_control_scene` | false | NOT_TESTED |
| 120 | `bitwig_get_notes` | true | PASS_PARTIAL |
| 121 | `bitwig_duplicate_clip_content` | false | NOT_TESTED |
| 122 | `bitwig_get_clip_playhead` | true | NOT_TESTED |
| 123 | `bitwig_select_note` | false | NOT_TESTED |
| 124 | `bitwig_transform_notes` | false | NOT_TESTED |
| 125 | `bitwig_set_notes` | false | PASS_PARTIAL |
| 126 | `bitwig_edit_notes` | false | PASS_PARTIAL |
| 127 | `bitwig_delete_notes` | false | NOT_TESTED |
| 128 | `bitwig_get_track_meters` | true | NOT_TESTED |
| 129 | `bitwig_list_actions` | true | PASS_PARTIAL |
| 130 | `bitwig_invoke_action` | false | NOT_TESTED |
| 131 | `bitwig_api_list_handles` | true | NOT_TESTED |
| 132 | `bitwig_api_inspect` | true | NOT_TESTED |
| 133 | `bitwig_api_read` | true | PASS_PARTIAL |
| 134 | `bitwig_api_query` | true | NOT_TESTED |
| 135 | `bitwig_api_set_value` | false | NOT_TESTED |
| 136 | `bitwig_get_parameter_automation` | true | NOT_TESTED |
| 137 | `bitwig_delete_parameter_automation` | false | NOT_TESTED |
| 138 | `bitwig_increment_value` | false | NOT_TESTED |
| 139 | `bitwig_api_invoke` | false | NOT_TESTED |
| 140 | `bitwig_import_launcher_file` | false | NOT_TESTED |
| 141 | `bitwig_duplicate_scene` | false | NOT_TESTED |
| 142 | `bitwig_move_scene_to_end` | false | NOT_TESTED |
| 143 | `bitwig_copy_clip` | false | NOT_TESTED |
| 144 | `bitwig_move_clip` | false | NOT_TESTED |
| 145 | `bitwig_create_note_clip` | false | PASS_PARTIAL |
| 146 | `bitwig_bind_note_clip` | false | NOT_TESTED |
| 147 | `bitwig_launch_clip` | false | NOT_TESTED |
| 148 | `bitwig_control_clip` | false | NOT_TESTED |
| 149 | `bitwig_parameter_reset` | false | NOT_TESTED |
| 150 | `bitwig_cue_markers` | false | PASS_PARTIAL |
| 151 | `bitwig_device_presets` | false | NOT_TESTED |
| 152 | `bitwig_browser_control` | false | NOT_TESTED |
| 153 | `bitwig_browser_open` | false | NOT_TESTED |
| 154 | `bitwig_browser_search` | true | NOT_TESTED |
| 155 | `bitwig_browser_load` | false | NOT_TESTED |
| 156 | `bitwig_transaction` | false | NOT_TESTED |
| 157 | `bitwig_get_send_bank` | true | NOT_TESTED |
| 158 | `bitwig_set_send_value` | false | NOT_TESTED |
| 159 | `bitwig_get_ranged_value` | true | NOT_TESTED |
| 160 | `bitwig_sample_parameter_modulation` | true | NOT_TESTED |
| 161 | `bitwig_get_track_monitoring` | true | NOT_TESTED |
| 162 | `bitwig_configure_track_monitoring` | false | NOT_TESTED |
| 163 | `bitwig_get_punch_recording_region` | true | NOT_TESTED |
| 164 | `bitwig_configure_punch_recording_region` | false | NOT_TESTED |
| 165 | `bitwig_analyze_audio_file` | true | NOT_TESTED |
| 166 | `bitwig_configure_send` | false | NOT_TESTED |
| 167 | `bitwig_select_browser_filter_wildcard` | false | NOT_TESTED |
| 168 | `bitwig_scroll_browser_filter_window` | false | NOT_TESTED |
| 169 | `bitwig_get_browser_result_window` | true | NOT_TESTED |
| 170 | `bitwig_select_browser_result` | false | NOT_TESTED |
| 171 | `bitwig_navigate_browser_results` | false | NOT_TESTED |
| 172 | `bitwig_scroll_browser_result_window` | false | NOT_TESTED |
| 173 | `bitwig_cancel_browser` | false | NOT_TESTED |
| 174 | `bitwig_get_clip_playback_settings` | true | NOT_TESTED |
| 175 | `bitwig_set_clip_playback_setting` | false | NOT_TESTED |
| 176 | `bitwig_capture_launcher_scene` | false | NOT_TESTED |
| 177 | `bitwig_get_launcher_activity` | true | NOT_TESTED |
| 178 | `bitwig_get_device_sibling_chain` | true | NOT_TESTED |
| 179 | `bitwig_device_container_window` | false | NOT_TESTED |
| 180 | `bitwig_get_device_container_state` | true | NOT_TESTED |
| 181 | `bitwig_enter_device_chain` | false | NOT_TESTED |
| 182 | `bitwig_navigate_parent_device` | false | NOT_TESTED |
| 183 | `bitwig_launcher_clip_browser` | false | NOT_TESTED |
| 184 | `bitwig_track_device_browser` | false | NOT_TESTED |
| 185 | `bitwig_get_cursor_device_state` | true | NOT_TESTED |
| 186 | `bitwig_set_cursor_device_enabled` | false | NOT_TESTED |
| 187 | `bitwig_set_cursor_device_view` | false | NOT_TESTED |
| 188 | `bitwig_navigate_device_cursor` | false | NOT_TESTED |
| 189 | `bitwig_get_browser_device_commit_state` | true | NOT_TESTED |
| 190 | `bitwig_commit_browser_device` | false | NOT_TESTED |
| 191 | `bitwig_open_cursor_device_browser` | false | NOT_TESTED |

## Historie und Pflege

[Vollständige vorherige Fassungen und Hashes](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/DOCUMENTATION_HISTORY_INDEX_20261019.md). Frühere Fachbelege bleiben unverändert in docs/ und eingefrorenen builds/. Aktive Dateien nach ihrem Zweck aktualisieren; keine neuen vollständigen Statuschroniken an alle Dateien anhängen. Neue Ergebnisse im Checkpoint und einem passenden Fachbeleg erfassen, dann nur betroffene aktuelle Zusammenfassungen ändern.


## OpenCode-Router und aktueller Backendabgleich — 21.10.2026

Der normale OpenCode-stdio-Prozess veröffentlicht vier Routerwerkzeuge; der Router bewahrt und durchsucht weiterhin den gepinnten Katalog aus 191 Originalverträgen. Der Cloudmodelltest wählte Suche, Beschreibung und einen Read an einen Mock. Das ist Modell-/Mockbeleg, keine zusätzliche Native-Abnahme einer Tabellenzeile.

Der aktuelle Releaseeintrag in docs/CURRENT_RELEASE.json veröffentlicht 93 MCP-Werkzeuge; src/server.mjs der Arbeitskopie veröffentlicht 62. Ein Regressionstest belegt, dass der Router das 93er Backend vor Weiterleitung als Katalogabweichung hält. Keine der historischen 191 Bewertungen wurde geändert. Die produktive 191er Backendbindung ist offen.

## 22.10.2026 — portierter 191er Router-Backend-Einstieg

`src/opencode-full191-backend.mjs` enthält den portierten echten Kandidatenserver mit 191 eindeutigen Handlern. Die Router-Binding-Factory liest dessen MCP-Wirekatalog und stoppt weiterhin vor Forwarding, falls einer der gepinnten Originalverträge abweicht. Fachmodule stammen weiterhin aus `release-candidates/note-preflight-evidence-20261010/src/`; dies ist keine Behauptung, dass jede Toolvariante implementiert oder nativ abgenommen ist.

Erhaltene Originalkatalogsumme: 191; SHA-256: `817be6d95991f79a45bec7e9218f9cfe020ffbaf26d2b58a12f80ab066254ab0`. `src/server.mjs` (62) und `docs/CURRENT_RELEASE.json` (93) bleiben unverändert. Die Native-Matrix ist nicht geändert. Referenz: `drafts/opencode-dynamic-tool-router-20261021/PRODUCTION_WORKFLOW_REVIEW.md`.

## 22.10.2026 — Router-Backendpromotion

Der promovierte Routerpfad stellt erneut alle **191** Originalverträge/Handler des echten Kandidatenservers bereit. Neuer Offlineintegrationstest führt `bitwig_search_tools` am echten Handler aus; dieser liest ausschließlich Registrymetadaten. Das ist `OFFLINE_PASS`, kein Live-Read und keine Höherstufung einer Toolzeile. Die Native-/Variantenmatrix bleibt unverändert.

Katalogstände bleiben: `src/opencode-full191-backend.mjs` 191, `src/server.mjs` 62, manifestierter Release 93. Produktionsprovider und unabhängige Bitwig-Rücklesungen fehlen.

## 22.10.2026, 00:56 Europe/Berlin — Routerkatalog-Abgleich und Laufzeitstatus

Der Routerkatalog beruht auf 191 realen Definitionen/Handlern aus dem promovierten Kandidaten. Regression checks/opencode-full191-catalog-reconciliation.test.mjs bestätigt, dass die 62er Source und der 93er Current Release Namens-Teilmengen sind und ihre bisherigen Inputfelder/erforderlichen Angaben im 191er Wirekatalog kompatibel bleiben. Exakte Verträge: 41/62 und 82/93; Erweiterungen: 21 und 11. Vertragsfingerabdruck des vollständigen Routers bleibt 817be6d95991f79a45bec7e9218f9cfe020ffbaf26d2b58a12f80ab066254ab0. Das ist Offline-Katalogbeleg, keine Native-Abnahme; Statuszeilen der Toolmatrix bleiben unverändert.

<!-- opencode-router-model-choice-20261022-inventory:start -->

## 22.10.2026 — OpenCode MiniMax und vollständige Offline-Regression

Der portierte Router-Backendpfad aus `src/opencode-full191-backend.mjs` stellt weiterhin die **191 echten Originalverträge und Handler** bereit (Vertragshash `817be6d95991f79a45bec7e9218f9cfe020ffbaf26d2b58a12f80ab066254ab0`). Das unterscheidet den gezielten OpenCode-Einstieg von `src/server.mjs` (62) und `docs/CURRENT_RELEASE.json` (93); die letzten beiden Entrypoints wurden nicht zusammengeführt oder umgeschaltet.

In einer vollständigen isolierten Kandidatenkopie bestanden `npm run test` mit **3.952/3.952** und `npm run test:opencode-router` mit **37/37** (`OFFLINE_PASS`). OpenCode CLI 1.18.32 nutzte `opencode/minimax-m3.1-flash-free` im `--pure`-Lauf. MiniMax wählte Suche und Originalvertrag und führte danach über den Router genau einen `bitwig_catalog_call` zum echten lokalen Registryhandler `bitwig_search_tools` aus. Unabhängiges Journalreadback bestätigte zwei gültige SHA-256-verknüpfte Ereignisse. Status: `MODEL_TOOL_CHOICE_PASS` für Registrymetadaten; Backendresultat `REGISTRY_PAGE_VERIFIED`, `executed=false`, `dawConnectionVerified=false`. Das wertet keine native Matrixzeile auf.

`openrouter/minimax/minimax-m3.1-flash:free` war als kostenlos und tool-call-fähig gelistet; der Request wurde vor Endpointauswahl an der vorhandenen ZDR-Kontorichtlinie gestoppt. Kein Fallback, keine Kontenänderung, kein kostenpflichtiger Aufruf. Vollständiger Beleg: `drafts/opencode-dynamic-tool-router-20261021/runs/2026-10-22-full191-offline-complete-b9e52d54/RUN_SUMMARY.md`.

<!-- opencode-router-model-choice-20261022-inventory:end -->

<!-- deepseek-free-opencode-20261022-inventory:start -->
## 22.10.2026 — zweites OpenCode-Free-Modell am echten Routerhandler

OpenCode CLI 1.18.32 führt aktuell zehn aktive Built-in-Gratismodelle mit Tool-Calling-Metadaten und Kosten 0/0. Zusätzlich zum zuvor geprüften MiniMax M3.1 Flash Free bestand DeepSeek V4.1 Flash Free einen normalen OpenCode-CLI-Lauf über den lokalen Slim-Router: Suche, Abruf des Originalvertrags und genau ein Aufruf des echten lokalen 191er Registryhandlers bitwig_search_tools.

Das Resultat REGISTRY_PAGE_VERIFIED fand bitwig_get_metronome_settings. Zwei frische Journale wurden unabhängig geprüft; das Modelljournal enthält router_reserved und router_returned_verified mit gültiger SHA-256-Kette. Das ist MODEL_TOOL_CHOICE_PASS für lokale Registrymetadaten. Die Bridge blieb disconnected; es gab keine Bitwig-Reads, Nativewrites oder Projektänderungen. Die Native-Matrix wurde nicht hochgestuft.

Details und aktueller Modellkatalog: drafts/opencode-dynamic-tool-router-20261021/runs/2026-10-22-deepseek-flash-free-cad537ff/RUN_SUMMARY.md. Die produktive Live-Sessionfactory, frische A1-Freigabe, Musikworkflow, Arranger, Save/Reopen und die Abnahme aller 191 Werkzeuge bleiben offen.
<!-- deepseek-free-opencode-20261022-inventory:end -->


<!-- three-model-opencode-20261022-inventory:start -->
## 22.10.2026 — OpenCode-Modellkompatibilität

Drei aktuelle kostenlose Built-in-Modelle (MiniMax M3.1 Flash Free, DeepSeek V4.1 Flash Free und GLM-5.3-Flash Free) haben im normalen OpenCode-CLI-Lauf die Routerfolge Suche → Originalvertrag → echten bitwig_search_tools Registryhandler gewählt. Alle drei Resultate verifizieren lokale Metadaten, nicht Bitwig. Gesamtstatus bleibt MODEL_TOOL_CHOICE_PASS für Registry-Suche; keine Native-Matrixzeile wird hochgestuft.

Modellkatalog, genaue IDs, Kostenmetadaten, einzelne Runbelege und die sieben noch nicht getesteten Gratismodelle: drafts/opencode-dynamic-tool-router-20261021/OPENCODE_MODEL_COMPATIBILITY.md. Frischer Live-Sessionprovider und konkrete A1-Freigabe bleiben offen; historischer Listener 8876/PID 40260 wurde nicht kontaktiert.
<!-- three-model-opencode-20261022-inventory:end -->


## 22.10.2026 — DAWproject-Export bleibt Zusatzwerkzeug; nativer Teil-Readback

Der wiederverwendete SongStructure-Exporter ist ein eigenes OpenCode-STDIO-MCP-Tool und ändert die ursprünglichen 191 Bitwig-Werkzeugverträge nicht. Der normale OpenCode-CLI-Test mit `openrouter/minimax/minimax-m3.1-flash:free` für den Export endete HTTP 404 vor Toolwahl, weil OpenRouter sein einziges verfügbares Endpoint unter der vorhandenen ZDR-Kontorichtlinie ausschloss; 0 Toolcalls und keine neue Datei. Das ist `MODEL_RUN_INCOMPLETE`, kein Modelltoolwahl-Nachweis. Ein früherer Registry-only `MODEL_TOOL_CHOICE_PASS` bleibt auf Metadaten-Suche beschränkt.

Nach normaler Öffnung des DAWproject bestätigte frisches G0 und native Reads vier passende Instrument-/MIDI-Tracknamen und fünf passende Cue-Marker. Dies hebt keine Arranger-Clip- oder Notenfähigkeit hoch: `completeArrangerTimeline=false`; Notes `TARGET_NOT_FOUND`; Abschlusscheck `NATIVE_SCOPE_QUARANTINED`. Belege: `drafts/opencode-dawproject-arranger-20261022/runs/native-dawproject-readback-2026-10-22T08-26-42.671Z-c44121b0-448f-4fe3-badf-230852a7b6a9/`. Die 191er-Gesamtabnahme bleibt offen.
## 22.10.2026, 13:57 Europe/Berlin — 191er-Vertragsbestand gegenüber Toolmanifest und Endpunkt

Statischer Abgleich im Checkout: src/opencode-full191-backend.mjs enthält 191 eindeutige define(...)-Registrierungen; der Router bindet weiter an den gepinnten 191er-Vertragshash. Im aktuell sichtbaren Codex-Toolmanifest bitwig_api_local stehen 189 Werkzeuge. Gegenüber den 191 Backendnamen fehlen dort bitwig_build_production und bitwig_edit_notes; zusätzliche Namen gibt es nicht. Das ist ein Manifestvergleich, kein Beleg, dass der entfernte MCP-Server diese Registry aktuell ausliefert.

Ein gezielter, ausdrücklich offline beschriebener bitwig_search_tools-Registrylookup sollte nur lokale Vertragsmetadaten lesen, scheiterte aber vor einer MCP-Antwort beim Transport zu http://127.0.0.1:8875/mcp. Es erfolgte keine Handlerantwort und kein Bridge-/Bitwig-Aufruf. Eine passive Folgeprüfung fand keinen Listener auf 8875. Kein Retry.

Passiver Prozessstand: nur BitwigStudioApp PID 5624 mit Listener 127.0.0.1:8877; Projektfenstertitel MCP TEST OpenCode A1 20261022. Dieser Scope bleibt nach TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED ausgeschlossen. Remote Desktop Commander verlangt weiterhin Reauthentifizierung. Kein separater Bitwig-Prozess, frisches G0, nativer Import, Write oder NATIVE_PASS. Nächster Schritt: erst verfügbare sichere Laufzeit/UI-Verbindung herstellen; dann die zwei fehlenden Toolmanifestnamen und die produktive 191er-Bindung prüfen, ohne PID 5624 anzusprechen.
## 22.10.2026, 15:21 Europe/Berlin — Registry-Tool per normaler OpenCode-Modellwahl

Der Originalhandler bitwig_search_tools wurde in einem isolierten normalen OpenCode-CLI-Lauf vom Modell kilo/cohere/north-mini-code:free ausgewählt und über bitwig_catalog_call mit dem Originalschema ausgeführt. Das unabhängige Fixture-Journal bestätigte Reservierung und verifizierte Rückgabe. Einstufung MODEL_TOOL_CHOICE_PASS für den lokalen Kataloghandler; keine Bitwig-Verbindung. Die historische Tabelle und native Statuswerte wurden nicht geändert. Siehe drafts/opencode-kilo-north-mini-code-corrected-20261022-151756-453-b3f981dc/.
### Einordnung der Modellwahl (15:24 Europe/Berlin)

Der erfolgreiche CLI-Prompt gab bitwig_search_tools und seine Argumente ausdrücklich vor. Der Lauf belegt, dass das Modell im normalen OpenCode-Workflow die Routerwerkzeuge für Suche, Vertragsabruf und Dispatch korrekt verwendete und das Offline-Registryergebnis verarbeitete. Er belegt keine freie Auswahl eines konkreten DAW-Getters aus einer allgemeinen Musikaufgabe. Der erste, weniger spezifizierte Prompt wählte bitwig_get_metronome_settings, wurde aber vor Backenddispatch durch die Offline-Freigabeschranke abgewiesen. Die native Toolwahl und jede Bitwig-Wirkung bleiben offen.

## 22.10.2026, 18:52 Europe/Berlin — zusätzlicher DAWproject-Exporter

`dawproject_export_arrangement` wird von `bitwig-dawproject-arrangement-export` als separater lokaler MCP-Server angeboten. Das ist ein Dateiexport-Workflow und kein Mitglied der 191 ursprünglichen Bitwig-Toolverträge; Anzahl und Wire-Verträge des 191er-Katalogs bleiben unverändert. Der Export schreibt eine `.dawproject`-Datei und behauptet keinen Bitwig-Import.

## 23.10.2026 — Provider-neutrale Router-Vertragssuche

Normaler OpenCode-CLI-Lauf mit Kilo North Mini Code Free wählte selbst `bitwig_catalog_groups`, `bitwig_catalog_search` und `bitwig_catalog_describe`, fand `bitwig_create_track`/`bitwig_insert_device` und las die Originalschemas. `MODEL_TOOL_CHOICE_PASS` nur für diesen Katalogschritt; `bitwig_catalog_call` wurde ausdrücklich gesperrt, also keine Originalhandler- oder Bitwig-Ausführung. Details: `docs/OPENCODE_FREE_MODEL_AND_NATIVE_SCOPE_READBACK_20261023.md`.

## 2026-10-23T09:11Z — DAWproject-Wiederverwendung und erneuerte A1

Der SongStructure-Exporter wurde erneut lesend geprüft; sein SHA-256 ist unverändert. Die kontrollierte MCP-Portierung bleibt als zusätzliches MCP-Werkzeug außerhalb der 191 Originalverträge. OpenCode/Kilo hat den Export in einem vorherigen normalen CLI-Lauf selbst gewählt. Neue Offlineprüfung: Exporter-Suite 5/5; unabhängige XSD-/Positions-/Notenprüfung 3 Tracks, 12 Clips, 48 Noten, Marker/Starts bei 0/16/32/48 Beats, 16 Beats Dauer. Bericht: docs/OPENCODE_NATIVE_A1_AND_DAWPROJECT_RECHECK_20261023T0911Z.md.

Neue direkte A1 für Kandidat 9d697558-f990-473b-809a-e74f92051e1b, Port 52390, Ablauf 09:20:52Z. PlanOnly besteht; Liveinventur zeigt aber weiter nur den ausgeschlossenen PID 81416/8877, kein Kandidatenlistener und keine installierte Kandidatenextension. Deshalb kein frisches G0, Manifest, Bridge-/MCP-Aufruf oder Write. Die Datei kodiert Arrangementpositionen, native Bitwig-Importbestätigung fehlt. Arranger-Import und direkte Controller-API-Platzierung bleiben getrennt.

## 2026-10-23T09:23Z — Erneuter Startversuch und kostenloser Router-Kataloglauf

Der exakt freigegebene Full191-Portable-Starter wurde innerhalb der A1 einmal gestartet, lieferte aber BITWIG_START_NOT_CONFIRMED: kein Kandidatenprozess, kein eigenes Fenster, kein Listener auf 52390. Sky zeigte nur das alte Projekt im ausgeschlossenen PID 81416/8877. Die A1 lief bis 09:20:52Z ab; es gab kein G0, keine Bridge-/MCP-Anfrage und keinen Write.

OpenCode CLI 1.18.32 mit dem im Kilo-Katalog aktiven, tool-call-fähigen Modell kilo/nvidia/nemotron-3.5-lightning:free (Metadatenkosten Input/Output 0) fand und beschrieb alle sechs benötigten Originalverträge über Gruppen, sieben Suchen und Describe. Der CLI-Lauf endete dennoch nach 120s ohne Abschlussantwort: MODEL_RUN_INCOMPLETE, kein kompletter MODEL_TOOL_CHOICE_PASS, null Originaldispatches und native Calls. Der globale OpenCode-Hash blieb unverändert. Bericht: docs/OPENCODE_NATIVE_RECHECK_AND_KILO_MODEL_RESULT_20261023T0923Z.md.

## 2026-10-23T09:36Z — OpenCode-Modellkatalog und isolierter Portable-Sandbox-Preflight

OpenCode listet openrouter/minimax/minimax-m3.1-flash aktiv mit Tool-Calling, aber zu Metadatenkosten Input 0,15 / Output 0,60. Keine kostenfreie MiniMax-Variante in den gelisteten MiniMax-Einträgen; kein Inferenzaufruf. Der vorhandene Kilo-Cohere-Free-Lauf bleibt MODEL_TOOL_CHOICE_PASS für die Suche und vollständigen Schemas der sechs Zielverträge. Der Nemotron-Lauf blieb nach korrekter Vertragssuche wegen Timeout MODEL_RUN_INCOMPLETE.

Neu: scripts/start-opencode-full191-test-bitwig-portable-sandbox-9d697558.ps1. PowerShell-Parser und -PlanOnly bestanden (OFFLINE_PASS). Der Plan kopiert nur Launcher/AppInfo in einen eindeutigen TEMP-Root, bindet den Programmordner als Junction ein und isoliert frische lokale sowie Roaming-Appdaten; die vorhandenen PortableApps-Daten werden nicht verwendet. PlanOnly erstellte keine Dateien und startete keinen Prozess.

A1 ist seit 09:20:52Z abgelaufen. Laufend bleiben nur PID 81416/8877 (ausgeschlossen); Port 52390 ist frei. Kein G0, Bridge-/MCP-Call oder Write. Detail: docs/OPENCODE_MINIMAX_CATALOG_AND_PORTABLE_SANDBOX_20261023T0936Z.md.
## 2026-10-23T10:05Z — Tatsächlichen OpenCode-Routereintrag geprüft

Die aktuelle globale OpenCode-Konfiguration enthält bitwig-slim aktiviert. Sein Startkommando entspricht der getesteten CLI-Projektion; es gibt kein Live-Manifest, daher startet die Bindung katalog-only. OpenCode CLI 1.18.32 meldete den isolierten stdio-Router unter mcp list --pure als connected. Kein Modellrequest, kein Originaldispatch, keine Bridge-/Bitwig-Anfrage, keine Änderung der globalen Konfiguration. Der ältere bitwig-mcp-Remoteeintrag blieb unangetastet und wurde nicht kontaktiert. Bericht: docs/OPENCODE_SLIM_CONFIG_DISCOVERY_20261023T1005Z.md.

## Aktueller Full191-Nativ-Read nach Scope (24.10.2026, 00:40 CEST)

`bitwig_list_tracks` hat für Extension-Build `f84cef9ce419c2456b43a5d9f874b900274856bfdf3eb73c92db3c17f6f4d5e6`, Bitwig PID 48512/Port 63949 und Projektroot `7ff8b633-2341-4932-8930-455109bb874e` den Status `NATIVE_READ_PASS`: ein Trackobjekt wurde unabhängig gelesen, dessen `arm=true`-Zustand stimmt. Der Track-Create-Gate blieb `ARMED_TRACK_PROTECTED`; null Writes. Das ist ein scope-/buildgebundener neuer Beleg und ändert keine anderen historischen Toolbewertungen.

Beleg: `docs/OPENCODE_NATIVE_PROJECT_RECHECK_20261024T0040CEST.md`.
## Zusatzwerkzeug ohne Änderung des 191er-Katalogs — 2026-10-24

dawproject_export_arrangement ist ein getrenntes lokales OpenCode-MCP für DAWproject-Dateien. Es ergänzt den Workflow, ohne einen ursprünglichen Vertrag zu ersetzen oder die 191er-Zielvorgabe zu verändern. Die Exportdatei kann Clipstarts, Clipdauer, MIDI-Noten und Marker tragen; nativer Import und Bitwig-Arranger-Readback sind eigenständige, noch offene Abnahmen. Aktueller Beleg: docs/OPENCODE_NATIVE_SCOPE_RECHECK_AND_DAWPROJECT_20261024T0040Z.md.

## 2026-10-24 11:25 UTC — Sieben native Full191-Reads im frischen G0-Scope

Der 191er-Vertragsbestand und die Routeroberfläche wurden in diesem Lauf nicht geändert. Im aktuellen nativen TEST-Scope sind sieben Lesehandler (Track-/Device-/Launcher-/Transport-Inventar) durch direkten Full191-Backendaufruf mit unabhängiger `verified`-Rücklesung bestanden. Das belegt keine Modelltoolwahl und keine Schreibfunktion. Die gewünschte Clip-/Notenabnahme wartet auf eine neue A1; wegen 0 Launcher-Slots muss diese zusätzlich genau eine leere Scene erlauben. Vollbeleg: `docs/OPENCODE_NATIVE_G0_TRACK_POLYSYNTH_READ_20261024T1124Z.md`.


## 2026-10-28 — Registrierungsstand getrennt von Live-Verifikation

| Entrypoint | Definitionen | Offline registriert | Duplikate | Bridge/Bitwig-Aufrufe | Status |
|---|---:|---:|---:|---:|---|
| src/server.mjs | 62 | 62 | 0 | 0 | Offline-Schema und Registrierung geprüft |
| Gepinnter Release remote-pages-20261011-c3b9962933e7 | 93 | 93 | 0 | 0 | Offline-Schema und Registrierung geprüft |
| Entwurf launcher-four-note-post-runtime-20261021/candidate-node.mjs | 191 | 191 | 0 | 0 | Offline-Schema und Registrierung geprüft; nicht portabel integriert |

Die drei Kataloge sind verschiedene Stände. Diese Zahlen belegen keine Bitwig-Erreichbarkeit. Am 2026-10-28 gab es keinen Bitwig-Prozess, keinen Listener auf 8875/8876/62000 und keine vorhandene Main-Extension am dokumentierten Ziel. Es gibt in dieser Runde keine neue Live-verifizierte Werkzeugzeile.

Zusätzlicher Transportnachweis: Der gepinnte 93er-Release bestand einen direkten lokalen Streamable-HTTP-MCP-Smoke (`health`, `version`, `initialize`, `tools/list`) in einer isolierten Buildkopie. Die Antwort enthielt 93 eindeutige Werkzeuge mit erwarteter Build-ID; die Fake-Bridge blieb getrennt (`bitwigConnected=false`, null Bridge-Aufrufe). Das verifiziert den lokalen Transport und die Registrierung, aber keine Bitwig-Funktion. Ergebnis: `docs/CURRENT_RELEASE_HTTP_SMOKE_20261028.json`.

WigAI Full ist ein separater Forschungscheckout. Statische Zählung: 17 Specs in McpServerManager plus 75 eindeutige Namen in EditTools, insgesamt 92. Das Projekt wurde nicht gestartet und nicht live geprüft. Details, Verträge, Hashes und Vergleich stehen in docs/MAIN_PROJECT_RECOVERY_20261028.md.


## API-25 / Build-1334 Native Acceptance Delta — 2026-10-29 18:51 UTC

Der Full191-Registryumfang bleibt 191 eindeutige Tools; diese begrenzte Fortsetzung ändert keine Schemas. Aktuell belegte Varianten:

| Tool | Status | Nachweisumfang |
|---|---|---|
| bitwig_get_scene_playback | READBACK_PASS | Vollständige nichtatomare Scene-/Track-/Slot-Matrix mit unabhängiger Bitwig-Rücklesung |
| bitwig_launch_clip | PARTIAL_PASS | Vorhandenen Szene-1-Clip auf TEST Forest Synth gestartet |
| bitwig_get_track_meters | PARTIAL_PASS | Nach bekanntem Idle sourceContext-Fehler vier neue scopegebundene öffentliche Callbackwerte während Clipwiedergabe gelesen |
| bitwig_control_clip | PARTIAL_PASS | Einen TEST-Launcher-Slot gestoppt und rückgelesen |
| bitwig_transport | PARTIAL_PASS | Globalen Transport im isolierten TEST-Projekt gestoppt und unabhängig zurückgelesen |

Der Meterhandler liefert keine kalibrierte dB-Skala und bestätigt weder synchronisierte Vierkanalwerte noch hörbares Audio. Die Gesamtmatrix bleibt 8 READBACK_PASS / 4 PARTIAL_PASS / 1 BLOCKED / 178 NOT_TESTED; vollständige Full191-Abnahme offen. Detailbeleg: builds/main-full191-1334a12f69fb04c4f894199cab127e25e9253e7a339f404caff233eaf83b7b15-d1d74104d8bc436686dda7a9aaf04997/native-acceptance-meter-20261029.json.

## Neuester API-25-Quellkandidat — 2026-10-29 19:05 UTC

Build `6cff4a47adf5c75338b45057562e18cefadc2896c204c58b35b292f02d5b3110`, Archiv-SHA-256 `146678d7b863780be77633ed62d9222cb9b7fb1557f932aa94b2fd33ab5693d1`. Der Diagnosefix korrigiert nur `preconditionHelperReadUnknown`; Callback-Observer-UNKNOWN bleibt fail-closed mit unverändertem Latch/No-Retry. Offlinebuild, Integration (191 Tools, 93 gepinnte Namen, 133 Module, null Bridge calls), Core 129/129 und Java-Offlinesuites PASS; 0 Klassenabweichungen. Nicht installiert und nicht nativ getestet: Kandidatenstatus 191 `NOT_TESTED`, `nnativeAcceptancePassed=false`.

Der aktive native Kandidat bleibt Build 1334 und seine 8/4/1/178-Zählung. Passiver Laufzeitread nach dem Meter-Test bestätigt Build-/Extension-Match, API 25, Bitwig 6.1, Projekt `MCP TEST Full191 Music Workflow`, Transport aus, 0 pending, aktueller Scope nicht quarantänisiert. Der ältere Selection-UNKNOWN-Receipt bleibt getrennt und unverändert. Maschinenmatrix: [Full191-Toolstatus](builds/full191-tool-status-matrix-20261029.json); Kandidatenreport: `builds/main-full191-6cff4a47adf5c75338b45057562e18cefadc2896c204c58b35b292f02d5b3110-3adc5cf67a724addbd4174babde483ad/selection-diagnostic-fix-report.json`.

Aktuelle passive Gegenprüfung um 21:34Z: GET /health und /version sowie Listener-, Archiv- und Projektdatei-Hash bestätigt weiterhin Node 257876 / Bitwig 232920, Build 61a6, Quarantäne aktiv, keine RPCs. [Maschinenbericht](builds/main-full191-runtime-passive-readback-20261029T213421Z.json).




## 2026-10-30 16:42 CET — Laufzeit-Discovery

- MCP SDK tools/list über Streamable HTTP: 192 eindeutige Toolnamen.
- bitwig_set_absolute_midi_note ist registriert.
- Die Runtime-Annotation für bitwig_get_notes lautet readOnlyHint=true; aktuelle Quelldefinition setzt readOnly=false, Runtime und Diskquelle stimmen hier nicht überein.
- Discovery belegt Registrierung, keine native Musikfunktion. Kein Toolhandler wurde aufgerufen. Maschinenbeleg: builds/main-full192-runtime-gate-20261030T1542Z.json.
## Runtime-Readback — 2026-10-30 18:10 CET

- MCP SDK initialize + tools/list am bestehenden Host liefert 192 eindeutige Tools einschließlich bitwig_set_absolute_midi_note.
- Das ist read-only Discovery; es wurde in dieser Prüfung kein tools/call gesendet.
- Laufzeitbindung: Build b17e (Parent c3e76), Bitwig 6.1/API 25, buildMatches=true. Lokale src/server.mjs-Metadaten sind an den aktuellen Source-Hash gebunden; der aktive Prozess hat den Patch mit /safety/status noch nicht geladen.
- Der native Teststatus wird aus der Werkzeugregistrierung nicht abgeleitet. Abnahme bleibt wegen quarantined=true und nicht verfügbarem graceful Restart offen.
- Details: builds/main-full192-controlled-restart-blocked-20261030T1709Z.json.

## Phase AQ — positiver Transport-Preferences-Proxytest und neuer Full192-Kandidat — 2026-11-03

### Änderungen

- `extension/src/test/java/de/jextcy/bitwigmcp/TransportPreferencesPositiveSafetyTest.java` ergänzt einen positiven API-25-Proxyfall für `TransportPreferences.Operation`: ein `metronomeEnabled`-Setter, echte synthetische Observer-Callbacks, zwei spätere stabile Getterpässe, `verifiedStages=1` und ein einzelnes zurückgekehrtes Setter-Receipt. Kein Netzwerk-/Bitwig-Host.
- `scripts/build-full191-main.ps1` führt den neuen Java-Testentrypoint aus.
- `test/full192-api-tool-dispatch.test.mjs` ergänzt MCP-SDK-Fälle für `bitwig_api_set_value` (beobachteter Read → genau ein Set mit Context/CAS → Receiptweitergabe) und `bitwig_api_invoke` (UNKNOWN bleibt UNKNOWN; Safety sperrt den Folgeaufruf vor dem zweiten Bridge-Dispatch).

### Verifikation

- Geänderte API-Dispatchdatei: 15/15 PASS.
- `npm.cmd run build:full191`: PASS; Integrationssmoke 192 Definitionen, 93/93 gepinnte Namen, 138 lokale Importmodule, 0 Bridge-Aufrufe und `bitwigConnected=false`.
- Kern-Handlerbatch: 162/162 PASS. Java-API-25-Entry-Points: 16/16 PASS, darunter `TransportPreferencesPositiveSafetyTest`. Java→Node Scope-Receipt-Vertrag: 5/5 PASS.
- `test/full192-tool-inventory.test.mjs`: 466 Tests, 465 PASS, 0 FAIL, 1 optionaler Parser-SKIP; SDK-Aufruf und instrumentierter Handler für alle 192 Tools. Alle Aussagen bleiben Offline-Belege.
- Neuer Kandidat `a00ef1a923431d3dc293f8fe76d7a411a9abd7043a1f46e321ba9d213409e870`; Buildreport `builds/main-full191-a00ef1a923431d3dc293f8fe76d7a411a9abd7043a1f46e321ba9d213409e870-389078ffdb4047b1aa45d9756cbe7f3b/build-report.json`; Archiv-SHA-256 `483422a9df6c3ac5cc6ad282ac56073990737e20222b6406acc06095be14d248`; Source-Manifest-SHA-256 `81b93790356a245a12b0603ac88643707cfda393ae559437829310410538e0fb`. 192 Tooldefinitionen, 117 Produktionsquellen, 31 Java-Testquellen / 16 Entrypoints, 303 Produktionsklassen, 0 Klassenabweichungen; Archivmetadaten stimmen exakt.
- `logs/audit.jsonl` blieb 973422 Byte / SHA-256 `52600008BE4BA7E8BA6CE0C5F8263404833F19D40ECFF4415E77FBB406A60FD1`. Die vollständige Node-Suite wurde nach den zwei neuen API-SDK-Tests nicht erneut ausgeführt; letzter kompletter Lauf davor: 64 Dateien, 1.134 Tests, 1.132 PASS, 0 FAIL, 2 SKIP.

### Grenze und nächster Schritt

Die API-Bridge und der Preference-API-Test nutzen synthetische Fixtures. Sie belegen keinen realen Setter, Bitwig-Zustand, Audio oder Persistenz. Der Kandidat ist nicht installiert, Bitwig wurde nicht gestartet und `nnativeAcceptancePassed=false`; `CURRENT_RELEASE.json` verweist weiter auf `c3b996…` / 93 Tools. Alle 192 nativen Statuswerte bleiben `NOT_TESTED`.

Der erste Buildversuch `ab29a62ea7c14ac168e5bcd7a42b4b5ddc63a9b2c27edad87272eed811c82f9b` endete an einer fehlerhaften Testassertion, die den Kurzalias statt des echten Observerpfads `transport.isMetronomeEnabled` zählte. Nach Korrektur bestand Build `a00ef1a9…`. Der unvollständige Ordner `builds/main-full191-ab29a62ea7c14ac168e5bcd7a42b4b5ddc63a9b2c27edad87272eed811c82f9b-5e817cf83672469db33c72ce6bbce3c1` ist nur ein fehlgeschlagener Zwischenstand und enthält keinen erfolgreichen Buildreport oder Releasekandidaten; nicht installieren. Er wurde zur Erhaltung der bestehenden Arbeit nicht gelöscht.

Die Nutzerentscheidung „Lock beibehalten“ bleibt maßgeblich. Seq. 52 wurde nicht gelesen oder verändert; kein Graceful-Stop, Serverstart/-stopp, Admission, Ledger-, Lifecycle-, Installations- oder nativer MCP/Bitwig-Aufruf erfolgte. Native Phase B/D und das Gesamtziel bleiben offen.

## Phase AR — positiver Cue-Structure-Delete-Proxytest und Full192-Kandidat — 2026-11-03

### Ziel und Änderungen

Das Ziel bleibt, den MCP-Server für 192 Tools fertigzustellen und zu testen. Diese Fortsetzung blieb offline, weil der Nutzer Seq. 52 gesperrt halten möchte. In dieser Phase kamen eine Java-Test-Fixture und deren Buildregistrierung hinzu; Produktionslogik wurde nicht geändert.

- extension/src/test/java/de/jextcy/bitwigmcp/CueStructurePositiveSafetyTest.java prüft die reale CueStructure.Operation mit synthetischen API-25-Proxies: genau ein CueMarker.deleteObject() auf Index 0, zwei spätere stabile Markerfenster-Samples, richtige Zielzeile entfernt, Survivorname/-position erhalten, Revisionsfortschritt und ein ehrliches Receipt. Das Receipt weist Markeridentität, Persistenz und Atomizität als nicht bestätigt aus und verspricht keinen automatischen Rollback.
- Die Fixture gibt API-25-kompatible Typen für Transport-Flags und Scrollposition zurück und registriert den RangedValue-Observer des synthetischen Tempo-Parameters. Ein Diagnoseschritt wurde entfernt, weil operation.result() vor Abschluss selbst done=true setzt.
- scripts/build-full191-main.ps1 führt die Klasse als 17. Java-Entrypoint aus. Ein positiver Fall bestätigt nur den synthetischen Proxyablauf, keine echte Bitwig-Wirkung.

### Verifikation

- npm.cmd run build:full191: PASS; Build-ID e11167915c5bcc5b839f6e867368cef20d51b27eb2d0624f6ad580d49cdc86f2; 192 Tooldefinitionen, 117 Java-Produktionsquellen, 32 Java-Testquellen / 17 Entrypoints, 303 Produktionsklassen, 0 Klassenmismatches; Archivmetadaten stimmen exakt zur Quelle.
- Integrationssmoke: 192 integrierte Definitionen, 93/93 gepinnte Namen, 138 lokale Module, 0 Bridge-Aufrufe, bitwigConnected=false.
- Kern-Handler: 162/162. Java-Entrypoints: 17/17, darunter CueStructurePositiveSafetyTest und TransportPreferencesPositiveSafetyTest. Java→Node-Scope-Receiptvertrag: 5/5.
- node --test --test-reporter=spec --test-concurrency=1 test/full192-api-tool-dispatch.test.mjs test/full192-tool-inventory.test.mjs: 481 Tests, 480 PASS, 0 FAIL, 1 optionaler Audio-Parser-SKIP; alle 192 MCP-SDK-Namen und Handler aufgerufen.
- Produktives logs/audit.jsonl: 973422 Byte, SHA-256 52600008BE4BA7E8BA6CE0C5F8263404833F19D40ECFF4415E77FBB406A60FD1 unverändert vor/nach Build und gezielten Tooltests. Ziellog: builds/main-full191-e11167915c5bcc5b839f6e867368cef20d51b27eb2d0624f6ad580d49cdc86f2-bf536122d2214a32b55a4ecb720060b7/full192-api-and-inventory-20261103-phaseAR.tap.log.
- Vollständige 64-Datei-Node-Suite nach den neuen API-Tests nicht erneut ausgeführt. Letzter vollständiger Baseline-Lauf davor: 1.134 Tests, 1.132 PASS, 0 FAIL, 2 SKIP. Die aktuelle Kombination führt die beiden geänderten/entscheidenden Dateien vollständig aus.

### Buildfehler und Korrekturen

- Kandidat afa0f1cb95258fdbe5fc8db45b4a096eb73a782a439ad6c0d4eb6cf69119908a brach ab, weil die Test-Fixture den SettableRangedValue-Tempo-Observer nicht als RangedValue behandelte.
- Kandidat 5ae37e31f26fe4af783f849f9aa15b5dd877207e6d69ba07d6ce54860e401071 brach vor dem Marker-Delete ab: API-25-Transport-Flags und Scrollposition nutzten falsche Proxy-Rückgabetypen. Danach wurde ein Diagnosereceipt nur im Fehlerzweig ausgewertet, weil ein vorzeitiger result()-Abruf den noch laufenden Testvorgang abschloss.
- Beide Zwischenordner und Logs blieben erhalten; sie wurden nicht installiert oder gelöscht.

### Verifiziert und nicht verifiziert

Verifiziert sind Source-/Archivabgleich, alle 192 SDK-Aufrufrouten mit synthetischen/Offline-Adaptern, die ausgewählten Handler- und Java-Regressionen sowie unveränderte Auditlog-Bytes. Nicht verifiziert sind nativer Extensionstart, Bitwig-Verbindung, reale Bitwig-Zustandsänderungen, Audio, Speichern/Neuladen oder Native Acceptance. Der Kandidat ist nicht installiert; docs/CURRENT_RELEASE.json bleibt beim alten Pin c3b996… / 93 Tools.

### Offen und nächster Schritt

Alle 192 nativen Statuswerte sind NOT_TESTED. GLOBAL_UNKNOWN Seq. 52 bleibt nach der Nutzerentscheidung gesperrt und wurde in Phase AR weder gelesen noch verändert. Kein Lifecycleaufruf, keine neue Admission, kein Ledgerzugriff, keine Installation und kein nativer MCP-/Bitwig-Aufruf erfolgte. Daher bleiben Native Phase B/D und das Gesamtziel offen. Weiterarbeit in der gesperrten Lage: Offline-Audit und Testlücken der noch nicht positiv auf Java-API-Ebene abgedeckten Workflows fortsetzen; native Abnahme erst nach zulässiger separater Entsperrung.
