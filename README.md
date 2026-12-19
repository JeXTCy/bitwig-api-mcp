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
## Vorheriger Offline-Stand — Phase CU — 2026-11-03

Build-ID 3bcc134426c9ab345a6de2fbcaa48cbde2c67711bb4a3c8dc105ed25cb209f9b — MAIN_API25_OFFLINE_BUILD_AND_CLASS_VERIFICATION_PASS_NATIVE_ACCEPTANCE_PENDING.
Build-Report: `builds/main-full191-3bcc134426c9ab345a6de2fbcaa48cbde2c67711bb4a3c8dc105ed25cb209f9b-49b6805e45ad482f8a11ad40270ecae1/build-report.json`
Build-Log: `builds/main-full191-3bcc134426c9ab345a6de2fbcaa48cbde2c67711bb4a3c8dc105ed25cb209f9b-49b6805e45ad482f8a11ad40270ecae1/build.log`

Source Identity v3: 530 Dateien.
Build-Manifest-SHA-256 8956f11f0afeaa0bd6cf34deea7027ef456559b8a2725b76446fd715d64c1e66.
Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9.
Archiv-SHA-256 9c7eb5db5fc63191a487179c6d014fc602a081306a60e0b0f3b906365abc301d; sourceUnchangedDuringBuild=true.

Full192 615/615; Kern-Handler 169/169; 192 Tooldefinitionen / 192 Matrixzeilen; 68 Java-Testquellen / 53 Entrypoints; 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions. Evidence-Map: 65 API25_PROXY, 172 NODE_HANDLER und 75 MCP_DISPATCH (überlappend).

CreateSceneApi25ProxyTest: PASS, 105 Checks. LauncherDefaultsApi25ProxyTest: PASS, 82 Checks. Synthetische Proxybelege; keine native Abnahme.

Keine Breitsuite wurde erneut gegen CU ausgeführt. Der letzte dokumentierte Lauf bleibt Phase CS: 182 Dateien, 1.430/1.430 bestanden, 0 Fehler / 0 Skip; Log: `builds/phase-cs-broad-node-suite-efb391ca.log`.

Native Acceptance bleibt offen: installed=false, bitwigStarted=false, nativeAcceptancePassed=false; native Matrix 192/192 NOT_TESTED, 0 NATIVE_PASS.

Seq. 52 bleibt gesperrt. Wegen des vorherigen CONTROL_FAILED/ENOENT und der fehlenden PID erfolgten weder Stop noch Ledgerzugriff, Installation, Admission oder native Aufrufe.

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

PunchRecordingRegionSafetyTest prüft Extension.execute mit zwei gestaffelten Setzern (arrangerLoopStart und punchIn) und je zwei späteren synthetischen Getterframes. Das ist ein begrenzter synthetischer API-25-Setzbeleg; native bitwig_configure_punch_recording_region bleibt NOT_TESTED. Aufnahme, Audio und Persistenz wurden nicht verifiziert.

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

Build 004415b72ca94b72a01b8c94982e56acf2b899a6049ce4761a3ce54332a58f66. Source Identity v3: 525 Dateien; Node-Source-SHA-256 dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9; Build-Manifest-SHA-256 9fef5b71491612b0298ad6e23fd24177c0d28023e0776996044b8450a561f1dd; sourceUnchangedDuringBuild=true. Archiv-SHA-256 44af329c8bd01610ab5e1b7e36684a3df43a40c45b02bc804c0ed9e63db83bad, unabhängig bestätigt.

npm.cmd run build:full191: Full192 614/614, Kern-Handler 169/169; 192 Tooldefinitionen; 117 Java-Produktionsquellen, 63 Java-Testquellen / 48 Entrypoints; 303 Produktionsklassen / 0 Mismatches. Evidence-Map: 52 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; Kategorien überlappen.

Neue Offline-Readpfade: Arranger-Loopzustand via Extension.execute; fünf Recording-Settings via Extension.execute ohne Setter; gebundener CursorTrack.crossFadeMode via Extension.execute über fünf synthetische Captures. Keine native Bitwig-Wirkung, Audio oder Persistenz daraus abgeleitet.

Kandidat nicht installiert, Bitwig nicht gestartet; nnativeAcceptancePassed=false und alle 192 nativen Toolstatuswerte NOT_TESTED. GLOBAL_UNKNOWN Seq. 52 bleibt auf Nutzerwunsch gesperrt; kein Ledger-, Lifecycle-, Admission-, produktiver MCP-Host- oder Bitwig-Aufruf. Gesamtziel und native Acceptance bleiben offen.

## Vorheriger Offline-Stand — Phase CM — 2026-11-03

Build `4cdc52cdcb1b7ebaa08637a031df94f6f6c77cdfbe0bc86a09fed7b568fbcbcc`; Source Identity v3 umfasst 523 Dateien, Node-Source-SHA-256 `dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9`, Build-Manifest-SHA-256 `a0273e1e7dcde25f26f52b7cb9a60b365152f065e709c92b216928721cbc2980`; `sourceUnchangedDuringBuild=true`. Archiv-SHA-256 `9a1e72db260ed8d1039e3fc6c90eca4576c1167bda0f4b3b4bb00fe5ef0bf60c`, aus dem Build-Report und separat mit `Get-FileHash` bestätigt.

`npm.cmd run build:full191`: Full192 614/614, Kern-Handler 169/169; 192 Tooldefinitionen, 117 Java-Produktionsquellen, 61 Java-Testquellen / 46 Entrypoints, 303 Produktionsklassen / 0 Mismatches, Inspect 104 Assertions. Evidence-Map: 49 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; Kategorien überlappen.

Drei neue synthetische API-25-Proxys decken `bitwig_get_send_bank` (zweifacher Read eines begrenzten SendBank-Fensters), `bitwig_select_note` (ein gebundener `Clip.selectStepContents`-Aufruf und zwei spätere Zielnoten-Reads) sowie `bitwig_get_clip_playback_settings` (fünf öffentliche Inspector-Reads ohne Setter) ab. Das belegt keine native Bitwig-Wirkung.

Kandidat nicht installiert, Bitwig nicht gestartet; `nnativeAcceptancePassed=false`, alle 192 nativen Toolstatuswerte `NOT_TESTED`. `GLOBAL_UNKNOWN` Seq. 52 bleibt auf Nutzerwunsch gesperrt; kein Ledger-, Lifecycle-, Admission-, produktiver MCP-Host- oder Bitwig-Aufruf. Gesamtziel und native Acceptance bleiben offen.

## Vorheriger Offline-Stand — Phase CL — 2026-11-03

Build `881ed4183089e34a9dd96ec43e99cce88402677530a2a4ee1014767af2a778a1`; Source Identity v3: 520 Dateien, Manifest-SHA-256 `b1b44fd189c7cc9244cbf91d55c7446162081e56148e7b9aa551644ab2beab9a`, `sourceUnchangedDuringBuild=true`; Archiv-SHA-256 `0fcb357805ba78d88d75573e4a0abb623b51de457cb1ffde08a67bdbaccd971f` (unabhängig gegengeprüft).

192 eindeutige Tooldefinitionen. `npm.cmd run build:full191`: Full192 614/614, Kern-Handler 169/169; 117 Java-Produktionsquellen, 58 Testquellen / 43 Entrypoints, 303 Produktionsklassen / 0 Mismatches; Inspect 104 Assertions, Java→Node/MCP-Verträge je 5/5. Evidence-Map: 46 API25_PROXY-, 171 NODE_HANDLER- und 75 MCP_DISPATCH-Zuordnungen; Kategorien überlappen.

Neue Proxyprüfungen: `ActionsApi25ProxyTest` für `bitwig_list_actions` liest geordnete öffentliche Metadaten und ruft `Action.invoke()` nie auf. `ClipPlaybackSettingApi25ProxyTest` für `bitwig_set_clip_playback_setting` prüft genau einen Shuffle-Setter sowie zwei spätere synthetische Getter-Ticks und unveränderte übrige Settings/Projekt-/Track-/Slotbindungen. Beide bleiben synthetische API-Fixtures ohne native Abnahme.

Die breite Node-Suite lief über 181 explizit ausgewählte Dateien: 1.423 PASS, 0 FAIL, 1 optionaler Skip (Real-Parser-Smoke ohne Umgebungswerte). Danach bestand `full192-tool-inventory.test.mjs` mit den lokal installierten, SHA-geprüften FFmpeg-9.0-Parsern 608/608 ohne Skip; die Full192-Buildintegration bleibt 614/614.

Kandidat nicht installiert, Bitwig nicht gestartet; `nnativeAcceptancePassed=false`, alle 192 nativen Toolstatuswerte bleiben `NOT_TESTED`. `GLOBAL_UNKNOWN` Seq. 52 bleibt auf ausdrücklichen Nutzerwunsch gesperrt; kein Ledger-, Lifecycle-, Admission-, Installations-, produktiver MCP-Host- oder Bitwig-Aufruf. Gesamtziel und native Acceptance bleiben offen.

## Vorheriger Offline-Stand — Phase CK — 2026-11-03

Build `2e13298c524a2a77d96f83b24ce8d02c477f32703ef1d01415e271dc9b567b9d`; Source Identity v3: 518 Dateien, Manifest-SHA-256 `69313505c4a2b98a34ac1381d73983d203c9a2b0e7b50e5545a593e8cba7e5f5`; Archiv-SHA-256 `431e5503df2d10d7a2e5c134b84b5478a75bca405c93f50824eb02ea82650e49`.

Neue API-25-Proxys ergänzen `bitwig_set_parameter` und `bitwig_set_bound_parameter` (ein `Device.setDirectParameterValueNormalized`-Aufruf, zwei spätere synthetische Beobachtungsticks), `bitwig_cancel_browser` (ein `PopupBrowser.cancel()` und getrennte spätere `exists=false`-Beobachtung) sowie `bitwig_set_arranger_loop` (ein `SettableDoubleValue.set(double)` für den Loopstart; Dauer und Enabled-Sibling bleiben gleich). Die Evidence-Map ordnet 44 Tools API25_PROXY, 171 NODE_HANDLER und 75 MCP_DISPATCH zu; Kategorien überlappen.

`npm.cmd run build:full191`: Full192 614/614, Kern-Handler 169/169; 117 Produktionsquellen, 56 Java-Testquellen / 41 Entrypoints, 303 Produktionsklassen / 0 Abweichungen; Inspect 104 Assertions; beide Java→Node/MCP-Verträge 5/5. `sourceUnchangedDuringBuild=true`; Archivhash unabhängig bestätigt. Die separate breite Node-Suite wurde nicht erneut ausgeführt.

Alle 192 nativen Statuswerte bleiben `NOT_TESTED`; `nnativeAcceptancePassed=false`. Kandidat nicht installiert, Bitwig nicht gestartet. `GLOBAL_UNKNOWN` Seq. 52 bleibt auf Nutzerwunsch gesperrt; das Gesamtziel ist offen.

## Vorheriger Offline-Stand — Phase CI — 2026-11-03

Build `0cc0f5b2226b7654b16424113fb56b8d613b9131b08118501ec3adb4e0ab3962`; Source Identity v3 umfasst 512 Dateien, Manifest-SHA-256 `b4302d3a7c7559273b39d98df97ae00a091c60ec43212d0afd4f14ae8a33ca85`; Archiv-SHA-256 `dffe795a8ec69376bbd5a1c80896205c2d3718cceab8c8369521ef86f773bfcc`.

Vier neue API-25-Proxys decken `bitwig_edit_notes`, `bitwig_delete_notes`, beide Note-Input-Übersetzungstabellen und `bitwig_configure_send` bis zu den jeweils unterstützten öffentlichen API-Aufrufen ab. Zwei vorherige Phase-CI-Proxys ergänzen Preset-Kategorie und Cursor-Device-Browser. Sämtliche Belege sind synthetisch; Readback-Grenzen sowie fehlende native, MIDI-, Routing-, Persistenz- und Audioevidenz bleiben ausdrücklich markiert.

`npm.cmd run build:full191`: Full192 614/614, Kern-Handler 169/169; 117 Java-Produktionsquellen, 50 Testquellen / 35 Entry-Points, 303 Produktionsklassen / 0 Abweichungen; Inspect 104 Assertions; Java→Node/MCP-Verträge jeweils 5/5. Evidence-Map: 38 API25_PROXY, 171 NODE_HANDLER, 75 MCP_DISPATCH-Referenzen für 192 Tools (überlappende Kategorien).

Die separate breite Node-Suite aus Phase CI ergab 181 Dateien / 1.424 PASS, 0 FAIL/SKIP; Node-Produktionsquellhash bleibt im aktuellen Build identisch, die Suite wurde nicht erneut gestartet. Kandidat nicht installiert, Bitwig nicht gestartet, nnativeAcceptancePassed=false; alle 192 nativen Statuswerte `NOT_TESTED`. GLOBAL_UNKNOWN Seq. 52 bleibt gesperrt; das Gesamtziel ist offen.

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

Build `655ecde381ec9d49b9e0a4d37a14e3eba8770cd5f264560613efa40dedbb6d8b`; Source Identity v3: 502 Dateien, Manifest-SHA-256 `07eddc5a494118f524c1fc42810ed279c89d2cfc119da0020c9766128c6a32cc`, Source unverändert im Build. 192 Tooldefinitionen.

- `npm.cmd run build:full191`: PASS; Kern-Handler 169/169; Java→Node/MCP-Vertrag 5/5.
- Direktes Full192-Inventar: 608/608 PASS; breite Node-Suite: 181 Dateien / 1.424/1.424 PASS, 0 FAIL/0 SKIP. `debug-state-http-preview.test.mjs` ausgelassen.
- Fünf positive SDK-Getter und fünf API-25-Safetyproxys zusätzlich in der 192-Toolmap belegt; alle nativen Statuswerte `NOT_TESTED`.
- Build: 117 Java-Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Klassen / 0 Mismatches. Archiv SHA-256 `9a1654fc35e180801891114857f47de603282cdea9830576366d60f258de8376`.

Alles offline/synthetisch. `nnativeAcceptancePassed=false`; Kandidat nicht installiert; Bitwig nicht gestartet. Die lokale API 25 bietet keinen vollständigen Clipinhalt-/Key-Origin-Readback; entsprechende Tools bleiben fail-closed. Seq. 52 bleibt gesperrt. Gesamtziel offen; Details in HANDOVER.md und TEST_RESULTS.md.

## Vorheriger Offline-Stand — Phase CE — 2026-11-03

Build `fd263df1c8c80efd59484dfc2030e3dfc3d4bc4b6bc2fce124ce3db9f8d928a4`; Source Identity v3: 502 Dateien, Manifest-SHA-256 `8830c2b47ecd36600472a9ceb68a45c9e4fd243a85d1d99ae17ea7e882011e78`, Source unverändert während des Builds. 192 Tooldefinitionen.

- `npm.cmd run build:full191`: PASS; Kern-Handler 169/169; Java→Node/MCP-Vertrag 5/5.
- Direktes Full192-Inventar: 608/608 PASS; breite Node-Suite: 181 Dateien / 1.424/1.424 PASS, 0 FAIL/0 SKIP. `debug-state-http-preview.test.mjs` ausgelassen.
- Neu: synthetischer registrierter SDK-Query-Receipt für `bitwig_api_query`, sowie Map-Zuordnungen für API-25-Metronom-/Workspaceproxys und vorhandene Gettertests für Recordingstatus/-vorgaben und Taktart.
- Build: 117 Java-Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Klassen, 0 Mismatches. Archiv SHA-256 `5b0f89872a0b046b2c9088a4bd36b0ea0620d0f88408381b8af81533f320b662`.

Alles offline/synthetisch. `nnativeAcceptancePassed=false`; Kandidat nicht installiert; Bitwig nicht gestartet; alle nativen Statuswerte `NOT_TESTED`. Seq. 52 bleibt gesperrt. Gesamtziel offen; Details in HANDOVER.md und TEST_RESULTS.md.

## Vorheriger Offline-Stand — Phase CD — 2026-11-03

Offline-Kandidat `c4a6edf75d88b628c10e033d211450dcf32ca057b46f8ffb39f51691915b3b44`; Source Identity v3 bindet 501 Dateien, Manifest-SHA-256 `01f062506e48023bded6f3783d0d635514e4304df9976616bf99896efc24a887e`, `sourceUnchangedDuringBuild=true`. 192 Tools. Buildintegration/npm 613/613 PASS; direktes Inventar 607/607; breite Node-Suite 180 Dateien / 1.422/1.422; 0 Fehler/Skips.

Neu: registrierter MCP-SDK-Set/Get-Test für `bitwig_apply_groove_profile`/`bitwig_get_groove_profile` sowie API-25-Zuordnung des vorhandenen `TransportAutomationPositiveSafetyTest` zu `bitwig_transport_automation`.

API-25-Build: 117 Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Klassen / 0 Mismatches. Archiv-SHA-256 `3b529bcf40330db826bc03c283725bd7f8bbe16cd3e6fb7330e18b2b769e8f9c`. Kandidat nicht installiert; Bitwig nicht gestartet; native Acceptance false; alle 192 nativen Statuswerte `NOT_TESTED`.

Read-only-Target enthält Build `8e1363d…`/SHA `591e2c02…`, während `CURRENT_RELEASE.json` Build `c3b996…`/SHA `4366004e…` beschreibt; auch seine erwarteten Vorher-/Fallback-Hashes weichen ab. Seq. 52 bleibt gesperrt; keine Ledger-, Lifecycle-, Admission-, produktiven MCP- oder Bitwig-Aktion. Gesamtziel offen.

## Vorheriger Offline-Stand — Phase BY: Full192 und Chain-Selector — 2026-11-03

Build 23fc509ba64117eca0de3aa0395ddf3210229169dd3a4b3353766cddca5e3329 besteht mit 192 Tooldefinitionen, 117 Java-Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Produktionsklassen und 0 Mismatches. Source Identity v3 bindet 495 Dateien. Der Archiv-SHA-256 dfa147b1e5bc69dfae3e04a221c0b5aa6aae9c2628c053bdc4d9cb2224cc2c41 stimmt unabhängig mit dem Buildreport überein.

Full192/HTTP/Identity: 608/608 PASS; direktes Inventar: 602/602; breite Node-Suite: 176 Dateien / 1.412/1.412 PASS. Der neue Chain-Selector-Pfad ist synthetisch; native Java-Observer- und Bitwig-Wirkung bleiben ungeprüft. Der Kandidat ist nicht installiert, native Acceptance bleibt aus und Seq. 52 bleibt gesperrt. Details: HANDOVER.md und TEST_RESULTS.md.

## Vorheriger Offline-Stand — Phase BX: Full192 und Transport-Marker-Test — 2026-11-03

Build 05a51670f919ee04c331617292b3ee9f2ac5b2911d45e654ff6b81150ebc4137 besteht mit 192 Tooldefinitionen, 117 Java-Produktionsquellen, 41 Testquellen / 26 Entry-Points, 303 Produktionsklassen und 0 Mismatches. Source Identity v3 bindet 495 Dateien; unabhängige Verifikation und Archiv-SHA-256 e2f963ee77dc7ed4569f58a2a103cf53c5e6339b9c16ac409c3e7d334062fbad stimmen.

Full192/HTTP/Identity: 607/607 PASS; direktes Inventar: 601/601; breite Node-Suite: 175 Dateien / 1.410/1.410 PASS. Der neue Transport-Marker-Test ist synthetisch und belegt keine native Aufnahme oder Arrangerposition. Native Acceptance bleibt aus; der Kandidat ist nicht installiert. Seq. 52 bleibt gesperrt. Details: HANDOVER.md und TEST_RESULTS.md.

## Vorheriger Offline-Stand — Phase BW: Full192 und synthetische Readbacks — 2026-11-03

Build `e76e0615bec2676daa8556bb98883627c6fb086af7dc75fab1087b27cd489146`: 192 Tools, 117 Java-Produktionsquellen, 41 Java-Testquellen / 26 Entrypoints, 303 Produktionsklassen und 0 Klassenmismatches. Source-Identity v3 bindet 495 Dateien; unabhängige Verifikation und Archiv-SHA-256 `b6fe637fc7699eb7b40963656a709fe552a07e291f5c76a9bc307f9a6e53d1cd` stimmen.

`npm test` Full192/HTTP/Identity 606/606; direktes Inventar 600/600; Kern-Handler 169/169; Java→Node/MCP-Verträge 5/5 + 5/5. Die breite Node-Suite besteht mit 1.408/1.408 über 174 Dateien. Neu ergänzte synthetische Pfade prüfen Browser-Wildcard, Scene-Farbe, normalisiertes Tempo, Browser-Ergebnisfenster-Scroll, Clip-Löschen und direkte Transportposition mit getrennten Gettern. Der freie Arranger-Start (z. B. Takt 65) bleibt unbelegt. Das ist kein nativer Bitwig-Nachweis.

Der Kandidat ist nicht installiert, Bitwig nicht gestartet, `nnativeAcceptancePassed=false`. `GLOBAL_UNKNOWN` Seq. 52 bleibt gemäß Nutzerentscheidung gesperrt und ungeprüft; keine Lifecycle-, Ledger-, Admission- oder native Aktion fand statt. Details siehe [HANDOVER.md](HANDOVER.md).

## Vorheriger Offline-Stand — Phase BP: positive API-25-Proxypfade — 2026-11-03

Offline-Build `d1309a812754ab3a30d8f3230d235b91257c9b349c1a671ae381b729b9ee5531`: 192 eindeutige Tooldefinitionen, 117 Java-Produktionsquellen, 37 Java-Testquellen / 22 Entrypoints, 303 Produktionsklassen, 0 Klassenmismatches. `sourceUnchangedDuringBuild=true`; Source-Identity und Archivmetadaten stimmen. Archiv-SHA-256 `beaba74723542636da0f12eb35ab9272e6a63900f90ead4c4c0b882a62872d09` wurde unabhängig bestätigt.

`npm test` bestand **582/582 PASS**, 0 Fehler/Skip, mit direktem lokalen ffprobe-/ffmpeg-Smoke. Breite Node-Suite: **156 Dateien, 1.361/1.361 PASS**, 0 Fehler/Skip; `debug-state-http-preview.test.mjs` ausgeschlossen. Kern-Handler 169/169; Java→Node/MCP-Receiptvertrag 5/5. Sieben zusätzliche positive API-25-Proxy-Toolpfade sind im Full192-Map und Buildrunner erfasst: Groove-Read/Apply, Device-Layer-Eintritt, Parent-Navigation, Container-State/Window und Sibling-Chain-Read.

Die Java-Tests belegen nur synthetische Proxy- und Observerpfade, keine native Bitwig-Wirkung oder Geräteidentität. Buildlog: `builds/main-full191-d1309a812754ab3a30d8f3230d235b91257c9b349c1a671ae381b729b9ee5531-f4621c3a462b408f8f5daac150ac227f/build.log`; Full192-Log: `logs/full192-offline-phaseBP-final.tap.log`; Vollsuite: `logs/full-node-suite-20261103-phaseBP.tap.log`. Kandidat nicht installiert, Bitwig nicht gestartet, `nnativeAcceptancePassed=false`. `GLOBAL_UNKNOWN` Seq. 52 / Writer-Lock bleibt auf Nutzerentscheidung gehalten; keine Ledger-, Lifecycle-, Admission-, Installations- oder native MCP-/Bitwig-Aktion.

## Vorheriger Stand — Phase AT: Full192 und positive SDK-Pfade — 2026-11-03

API-25-Offline-Build: `89a4263394797c7cac719ca82fe1eef1057edbdbee82bb0aba288a4250a98856`; 192 eindeutige Tooldefinitionen, 117 Java-Produktionsquellen, 35 Testquellen / 20 Entrypoints, 303 Produktionsklassen, 0 Klassenmismatches. Archiv-SHA-256: `bd8fc6f5946067532164d9a31ae0ed47e25449d5c8b80e5d5238f34b72c84c0d`; Source-Identity und Archivhash stimmen.

`npm test` prüft die gemappte Offline-Abdeckung aller 192 Toolhandler-/SDK-Aufrufe, den lokalen Streamable-HTTP-Katalog und Source-Identity-Regressionsfälle: **582/582 PASS**, 0 FAIL, 0 SKIP. Der optionale Audio-Parser-Smoke lief mit direkten regulären lokalen ffprobe-/ffmpeg-Binärdateien. Breite Node-Suite: 156 Testdateien / **1.361/1.361 PASS**, 0 FAIL/SKIP; `debug-state-http-preview.test.mjs` ausgeschlossen. `test:handlers:core`: 169/169; 20 Java-API-25-Entrypoints und Java→Node/MCP-Receiptvertrag 5/5 bestanden.

Positive Offline-SDK-Belege: `bitwig_batch` reproduziert und verhindert den doppelten Argument-Dereferenzierungsfehler; `bitwig_build_production` führt fünf registrierte Teilschritte mit separatem Scene-/Track-Readback aus; `bitwig_import_launcher_file` bindet eine temporäre SMF0-Datei an SHA-256 und prüft zwei getrennte Slotinventuren; `bitwig_transaction` verwendet das echte Prozessspeicherjournal für einen synthetischen Setter und zwei Commit-Readbacks. Diese Tests belegen keine native Bitwig-Wirkung, Audioausgabe oder dauerhafte Transaktionspersistenz.

Der Kandidat bleibt nicht installiert und nativ nicht abgenommen (`installed=false`, `bitwigStarted=false`, `nnativeAcceptancePassed=false`). Seq. 52 / Writer-Lock bleibt gemäß Nutzerentscheidung gehalten. Es gab keine Ledger-, Lifecycle-, Admission-, Installations- oder native MCP-/Bitwig-Aktion. Buildlog: `builds/main-full191-89a4263394797c7cac719ca82fe1eef1057edbdbee82bb0aba288a4250a98856-a13d7273438e436d989b099bbcdfc678/build.log`; Node-Vollsuitenlog: `logs/full-node-suite-20261103-phaseAS.log`.

## Historischer Offline-Stand — Phase AI — 2026-11-03

Aktueller Offline-Kandidat `0a3cea7485d6c1c74d7a42445458521224a87342df43fe4a7b2f068f1088ab8f`; Node-Source-SHA `dc14f06585facae6b4d34aed2cdd7aa5838ec2a9cc225b9a61e2b44f84ae92d9`; Archiv-SHA `e822fd9b8ce0854cf10f50f6e5f150693c42fd7b41e57395074052989e25be56`. Source identity verified; 192 Tooldefinitionen, 303 Klassen, 0 Mismatches. Der Kandidat ist nicht installiert oder nativ abgenommen.

Das Full192-Laufzeitinventar zählt mindestens einen MCP-SDK-Client.callTool-Aufruf und einen instrumentierten Handleraufruf je registriertem Toolnamen: 192/192. Der gezielte Inventarlauf bestand mit 463 PASS, 0 FAIL und 1 SKIP; die vollständige Offline-Node-Suite mit 1.132 PASS, 0 FAIL und 2 SKIP über 64 Dateien. Positive synthetische SDK-Prüfungen umfassen bitwig_configure_send, bitwig_select_device_route und bitwig_api_inspect, Dry-runs von bitwig_select_note und bitwig_configure_note_input_mpe sowie semantische schreibgeschützte Antwortverträge für bitwig_get_arranger_loop, bitwig_get_performance_mix, bitwig_get_master_recording_state, bitwig_get_track_meters, bitwig_get_metronome_settings, bitwig_get_recording_settings, bitwig_get_ranged_value und bitwig_get_parameter_automation. Der groupTracks-Orchestrator besteht mit synthetischen In-Memory-Adaptern; die Verfügbarkeit der Gruppen-Action im Host bleibt unbekannt.

Die aktuelle Java-Inspect-Receipt-Regression kompilierte 118 Java-Einheiten und bestand mit 104 Assertions; der Java→Node→MCP-Vertrag bestand. Das war ein source-only Offline-Check mit `nativeVerified=false`, `ledgerTouched=false` und `serverStarted=false`. `GLOBAL_UNKNOWN` Seq. 52 und der Lock bleiben gemäß Nutzerentscheidung erhalten. `CURRENT_RELEASE.json` zeigt weiterhin auf `c3b996…` / 93 Tools; keine native Abnahme.

## Vorheriger Offline-Stand — Phase Y — 2026-11-03

Offline-Build `91119a32ee3d6d88d6c8f1f100506cd56a43314a483e0160d0283a5de3dd484b`; Archiv-SHA `521ba12dfbc71e46eb01a625b5328fd1166c87765aaa903a8761e3dbf64084ea`. Full192-Inventar mit Audio-Parser-Smoke: **327 PASS, 0 Skip**, 192/192 Handler; Coverage-Map 79 DISPATCH / 113 HANDLER; vollständige Node-Suite Exitcode 0.

Phase Y deckt Audio-MCP/HTTP mit lokalen gehashten FFmpeg-Paketbinaries, unklaren `tap_tempo`-Receipt ohne Retry, mehrdeutige MIDI-Notenpaare vor Servicezugriff und `increment_value` mit durchgereichtem Context/CAS im `createService`-Dry-run ab. Ein Windows-WinGet-Link wurde erwartungsgemäß als Symlink verweigert; direkte Paketdateien bestanden. Es gab keine Produktionsänderung, keine Installation und keinen nativen Bitwig-Test. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorheriger Offline-Stand — Phase X — 2026-11-03

API-25-Kandidat `91119a32ee3d6d88d6c8f1f100506cd56a43314a483e0160d0283a5de3dd484b`; Archiv-SHA `521ba12dfbc71e46eb01a625b5328fd1166c87765aaa903a8761e3dbf64084ea`. Der Offline-Build kompiliert 192 Tooldefinitionen, 117 Produktions- und 23 Java-Testquellen sowie 303 Produktionsklassen ohne Abweichung. Full192-Inventar: 323 bestanden, 1 optionaler Skip, 192/192 Handler; vollständige Node-Suite Exitcode 0.

Phase X ergänzt synthetische API-25-Proxytests, die Clip-Playback- und Loop-/Punch-Setter bei aktivem Transport vor Mutation blockieren. Kandidat nicht installiert, Bitwig nicht gestartet, native Acceptance false. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt.

## Vorheriger Offline-Stand — Phase W — 2026-11-03

API-25-Kandidat `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd`; Archiv-SHA `31509bd88a3cbacd75e8b09ca1c7194c693174c9ee232aab21c5285061dbff19`. Full192-Inventar `323 PASS`, 1 optionaler Skip, 192/192 Handler; vollständige Node-Suite Exitcode 0. Die neuen Tests sichern Automation-Readback-Fail-Closed, Cue-Delete-Dry-run und Clip-Setting-Vorwertprüfung ab.

Kandidat nicht installiert und nicht nativ abgenommen. `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt; keine native MCP-/Bitwig-, Ledger-, Lifecycle-, Admission- oder Installationsaktion.

## Vorheriger Offline-Stand — Phase V — 2026-11-03

API-25-Kandidat `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd`; Node-SHA `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`; Archiv-SHA `a127b3b05581139e4f73206a390d0f21d112d06a908ccbb4d180762407d6eba1`. Build-/Archivprüfung bestanden; Kandidat nicht installiert, native Acceptance false.

Phase V testet drei Fail-Closed-Grenzen: unbestätigtes `api_invoke`, unvollständige Recording-Vorwerte und ungelöste Parameterziele ohne Setterzugriff. Full192-Inventar `320 PASS`, ein optionaler Skip, 192/192 Handler; vollständige Node-Suite Exitcode 0. Die Belege sind offline.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt. Keine native, Ledger-, Lifecycle-, Admission- oder Installationsaktion. Siehe [Handover](HANDOVER.md), [Testnachweise](TEST_RESULTS.md) und [Full192-Coverage](docs/FULL192_TOOL_COVERAGE_20261102.md).

## Vorheriger Offline-Stand — Phase U — 2026-11-03

Aktueller API-25-Kandidat: Build `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd`, Node-SHA `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`, Archiv-SHA `662ca226ea8f78d591405b95421424605f8c61e9e5d0c38ae6d6a2014a688847`. Build-/Archivprüfung bestanden; nicht installiert und nicht nativ abgenommen.

Phase U ergänzt Browser-Paging ab globalem Offset 33, `launcherWrite` für Transportautomation und `AMBIGUOUS_PARAMETER` für mehrdeutige Parameterzuordnung. Full192-Inventar: 317 PASS, 1 optionaler Skip, 192/192 Handler; vollständige Node-Suite Exitcode 0. Offline-Tests bestätigen keine Bitwig-Wirkung.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt gesperrt. Keine native, Ledger-, Lifecycle-, Admission- oder Installationsaktion. Details in [Handover](HANDOVER.md), [Testnachweisen](TEST_RESULTS.md) und [Coverage](docs/FULL192_TOOL_COVERAGE_20261102.md).

## Vorheriger Offline-Stand — Phase T — 2026-11-03

Der API-25-Kandidat ist Build `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd` (Node-SHA-256 `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`; Archiv-SHA-256 `624058720e504aa1f6b02bb0c04b405cbf89a3534bbbb78e1e95c38a68db67ad`). Build-/Archivprüfung bestanden; nicht installiert, `nnativeAcceptancePassed=false`.

Phase T ergänzt einen `quantizeClip`-Dry-run-Test, den SysEx-Schema-Stopp vor Dispatch und einen stale-track-ID-Abbruch ohne Snapshot oder Retry. Das Full192-Inventar besteht mit 314 Fällen plus einem optionalen Skip und 192/192 Handleraufrufen; die vollständige Node-Suite endete mit Exitcode 0. Keine native Bitwig-Wirkung ist damit bestätigt.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst und gesperrt. Keine native, Ledger-, Lifecycle-, Admission- oder Installationsaktion. Details in [Handover](HANDOVER.md) und [Testnachweisen](TEST_RESULTS.md).

## Vorheriger Offline-Stand — Phase S — 2026-11-03

Der API-25-Kandidat trägt Build-ID `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd` (Node-SHA-256 `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`; aktueller Archiv-SHA-256 `74ef99ab0e537b7629a2d9b71be0cdee0bf0a5b344866349eb5c56f266120875`). Build/Archivprüfung bestanden; Kandidat nicht installiert, `nnativeAcceptancePassed=false`.

Phase S schließt Offline-Testlücken bei Gerätecontainer-Scroll, Cue-Marker-Launch, Pluginpfad-Sicherheit und Note-Input-Schemabereichen. Full192-Inventar: 311 PASS, 1 optional übersprungen, 192/192 Handler; vollständige Node-Suite Exitcode 0. Diese Tests prüfen Handler-/Schema-/Guardverhalten mit lokalen Fixtures und synthetischen Services; Bitwig-Wirkung bleibt unbestätigt.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst und gesperrt. Keine native, Ledger-, Lifecycle-, Admission- oder Installationsaktion. Siehe [Handover](HANDOVER.md), [Testnachweise](TEST_RESULTS.md) und [Full192-Coverage](docs/FULL192_TOOL_COVERAGE_20261102.md).

## Vorheriger Offline-Stand — Phase R — 2026-11-03

Der API-25-Kandidat ist Build `6bf47ade5a05d77a125727e5531f79f8995ebb321762bc6a870378b807e624bd` (Node-SHA-256 `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`; Archiv-SHA-256 `fea2ae65cb54edd05ae84fc743570fb8902b9a1f8b67ec3ce5151ca7a80b1cb6`). Build- und Archivprüfung bestanden; Kandidat nicht installiert, `nnativeAcceptancePassed=false`.

Phase R ergänzt synthetische MIDI-Format-2-/SMPTE-Prüfungen sowie Java-Regressionen für fail-closed Parameterautomation und Transportkontrolle. Das Full192-Inventar besteht mit `307 PASS`, 1 optionalem Skip und 192/192 aufgerufenen Handlern; die vollständige Node-Suite endete mit Exitcode 0. Diese Offline-/Proxytests beweisen keine native Bitwig-Wirkung.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst und gesperrt. Es gab keine native MCP-/Bitwig-, Ledger-, Lifecycle-, Admission- oder Installationsaktion. Siehe [Handover](HANDOVER.md), [Testnachweise](TEST_RESULTS.md) und [Full192-Coverage](docs/FULL192_TOOL_COVERAGE_20261102.md).

## Vorheriger Offline-Stand — Phase Q — 2026-11-03

Der zuletzt gebaute API-25-Kandidat ist Build `83c8592b9baf8dbfa01be9bba7a0bc6681dc046bf90bddd6309a66d0ae2a8af7` (Node-SHA-256 `0e8da2da793837d46cafda893c952c16a50816d8ca1aa19b8d4fbb56904833d8`; Archiv-SHA-256 `eab70a5c05aadacb837526b38277a992436dec45f72f70d2547953b00a6e3624`). Build- und Archivprüfung bestanden; er ist nicht installiert, `nnativeAcceptancePassed=false`.

Neu hinzugekommen ist ein registrierter Handler-Test für `bitwig_get_browser_result_window` mit `scope: 'results'`; die bestehende Variante `session` bleibt ebenfalls geprüft. Die Browser-Datei besteht `21/21`; das Full192-Inventar besteht aktuell `304` Fälle bei 1 optionalem Skip und ruft alle 192 Handler auf. Die vollständige Node-Suite endete mit Exitcode 0. Source identity blieb Build `83c8592b…`.

Im vorherigen Offline-Abschnitt prüft `GraphTest.rangedGetterLaterTickReadback` den Java-Pfad von `bitwig_get_ranged_value` mit synthetischen öffentlichen `RangedValue`-Gettern auf zwei getrennten späteren Ticks. Initialsample zählt nicht, doppelte Ticks werden ignoriert und Observerrevisionen werden nicht erfunden. Der API-25-Offlinesbuild bestand. Keine Produktionsquelle geändert. Diese Tests belegen keinen realen Bitwig-Zustand.

`NATIVE_PASS=0`; `GLOBAL_UNKNOWN` Seq. 52 bleibt ungelöst und gesperrt. Es gab in Phase P keine native MCP-/Bitwig-Aktion sowie keine Ledger-/Lifecycle-, Admission-, Installations- oder Freigabeaktion. Siehe [Handover](HANDOVER.md), [Testnachweise](TEST_RESULTS.md), [Full192-Coverage](docs/FULL192_TOOL_COVERAGE_20261102.md), [Audiokonfiguration](docs/AUDIO_LOCAL_CONFIGURATION.md) und [Gerätedatei-Konfiguration](docs/DEVICE_FILE_CONFIGURATION.md).

## Historischer Zwischenstand — Phase A — 2026-11-02

Der fehlende `inspect(application)`-Receipt ist mit einem eng begrenzten Java-Fix behoben und durch 82 Offline-Assertions sowie einen vollständigen API-25-Build geprüft. Kandidat: Build `79e43365708edc5d21ecad71019322d8071b10c8c1c3514af7eff7b5ca8c2f72`; das Archiv wurde nicht installiert. Die installierte Extension bleibt Build `8e1363d5…`.

Der permanente `GLOBAL_UNKNOWN` auf Ledger-Sequenz 52 bleibt bestehen. Es gab keine nativen Aufrufe oder neue Admission. Ledger und Writer-Lock waren exklusiv gesperrt; ihre Bytegleichheit wurde in dieser Phase nicht erneut geprüft. Siehe [Phase-A-Handover](HANDOVER.md), [Testnachweise](TEST_RESULTS.md) und [Voll192-Recovery-Handover](docs/FULL192_RECOVERY_HANDOVER_20261102.md).

Die lokalen Audiowerkzeuge haben jetzt optionale CLI-Pfade `BITWIG_MCP_AUDIO_LIBRARY_METADATA_FILE` und `BITWIG_MCP_AUDIO_ANALYSIS_BACKEND_FILE`. Der MCP-HTTP-Suchpfad und die Suche/Inspect/Analyse-Funktionspfade wurden offline geprüft; ein optionaler MCP/HTTP-Positivtest bestand zusätzlich für alle drei Audio-Tools mit echten lokalen Parsern. Ohne Betreiberkonfiguration bleiben die vorhandenen Defaultdateien maßgeblich. [Konfigurationsanleitung und Grenzen](docs/AUDIO_LOCAL_CONFIGURATION.md).

## Arranger-/MIDI-Routenprüfung — 2026-11-02

Der Offline-Audit fand keinen direkten MCP/API-25-Pfad für absolute Arranger-Clip-Platzierung. Launcher-Notenfunktionen sind relativ. Manuelles Drag-and-drop, Launcher-Aufnahme und eine separate DAWproject-Dateiroute sind mögliche Ergänzungen, aber in dieser Phase nicht ausgeführt oder vollständig nativ zurückgelesen. Details: [Capability-Matrix](CAPABILITY_MATRIX.md) und [API-Grenzen](BITWIG_API_LIMITATIONS.md). Native Arbeit bleibt wegen GLOBAL_UNKNOWN Seq. 52 gesperrt.

## Recovery-/Native-Checkpoint vor Phase A — 2026-11-02 18:22 CET

**Gesamtziel weiterhin aktiv und unvollständig.** Der originale Full192-Hauptserver und die installierte Extension verwenden Build `8e1363d5127f770a850ee6c5377c6dc1da2c0917dbcadd47926fd3fa767e17a6`, API 25 / Bitwig 6.1. Source-Seal und 192 eindeutige Runtime-Tools sind bestätigt. Legacy- und v2-Writer-Recovery erhalten das ursprüngliche Ledger; Start/Stop/Restart haben einen kontrollierten lokalen IPC-Weg.

Die korrigierte Live-Scope-Probe, einmalige TEST-Admission und Trackinventur bestanden. Der folgende einzelne Create-Track-Versuch erzeugte wegen des fehlenden Inspect-Ausführungsreceipts einen **permanenten GLOBAL_UNKNOWN bei Ledger Sequence 52**. Keine weiteren nativen MCP-Aufrufe, Retries, Rollbacks, neue Admission oder Resets. Die ursprünglichen 859 Ledgerbytes und der Marker bleiben unverändert; der UNKNOWN ist append-only erhalten. Keine zusätzliche Spur beobachtet, kein bestätigter Instrumenten-/MIDI-/Parameter-/Persistenz-/Playback-Erfolg.

Ausführliche Übergabe: [FULL192_RECOVERY_HANDOVER_20261102.md](docs/FULL192_RECOVERY_HANDOVER_20261102.md). Vollständiger Anforderungsabgleich: [FULL192_REQUIREMENTS_AUDIT_20261102.md](docs/FULL192_REQUIREMENTS_AUDIT_20261102.md). Eine Änderung der permanenten UNKNOWN-Semantik ist [nur als Entscheidungsvorlage](docs/FULL192_UNKNOWN_REVIEW_PROPOSAL_20261102.md) beschrieben und nicht freigegeben oder implementiert.
Normaler Betrieb im Repository mit PowerShell:

```powershell
npm.cmd start
npm.cmd run server:status
npm.cmd run server:stop
npm.cmd run server:restart
```

Die Steuerung verwendet lokale Named Pipes, PID/Build/Instanzbindung und Drain; kein Force-Kill und kein HTTP-Shutdownbypass. Ein vorhandener Lock bleibt beim normalen Start fail-closed. Unterstützte explizite Reconciliation nur nach Owner-/OS-/Ledgerprüfung und gesicherter Evidence:

```powershell
node scripts/reconcile-native-scope-writer-lock.mjs --evidence-directory builds/full192-native-continuation-20261102
```

Das ist ausschließlich Lock-Recovery für das originale Ledger. Es entfernt keinen UNKNOWN und gibt keine nativen Aktionen frei. Bei aktivem Writer oder unklarem Befund abbrechen; nicht blind wiederholen. Aufgrund des aktuellen GLOBAL_UNKNOWN bleiben native Aktionen trotz gesundem HTTP-/Buildstatus gesperrt.
# Bitwig API MCP

## Aktueller Laufzeit- und Toolkatalog — 2026-10-30 15:22 CET

- Laufender Hauptserver: Node PID 383232 auf 8875, gestartet über `npm start` mit `src/server.mjs`; BitwigStudioApp PID 375996 auf 8876. Bitwig 6.1/API 25 verbunden, Transport aus.
- Buildmatch ist true für b17e `b17e7ddc1893febe96ac727351458f78b10b90bb7b6d69897411b778a23b9f9f` (Parent c3e76). Archiv SHA-256 `8e7fe62839c3e3e14a6bf02e2a69d97962a65f480c770431c1b2927e7556f5e0`.
- Direkter MCP-SDK-Katalog: 192 eindeutige Runtime-Tools inklusive `bitwig_set_absolute_midi_note`. Der Connector-Katalog bleibt eine separate Zählung.
- Vor dem Workflow war die Quarantäne aus. Polysynth-Gerätebaum/Parameterwerte, ein neuer leerer 16-Beat-Clip in Scene 0, vollständige Slot-Inventur und gebundener Clipcursor wurden gelesen.
- Blockiert: Raster-`scrollToKey(42)` war bekannt ausgeführt, aber der get-notes-Aufruf lieferte `VERIFICATION_UNAVAILABLE`; anschließend `quarantined=true`, ein geblockter Scope. Kein Note-/Parameterwrite; keine weiteren Handler nach Quarantäne.
- Keine Hochstufung der 192 Tools zur nativen Abnahme. Detaillierter Readback: `builds/main-full192-b17e-live-readback-blocked-20261030T1422Z.json`.

## Aktueller Laufzeit-Gate — 2026-10-30 02:55 UTC

- Die freigegebene c3e76/API-25-Extension ist installiert und Bitwig PID 299432 lädt das isolierte TEST-Projekt. Projekt-SHA-256: `f8cfaf7e948addcc5581c5636c098487b25b0250281d233864cd8166b2db089f`.
- Der Root-Startstand passt zu c3e76 (Build-ID `c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce`, `src/server.mjs` SHA-256 `7b81ee1d8acb80dff9be463416e5e57a51eabcb9c5763200b8255db9b9b2991b`). Node PID 257876 liefert weiterhin Build 61a6 und Quellhash `89f3552f5ad9cbbe825ead9acd6e4eea54820e56d4a6255ff6d2a9578d3fb2f2`; `buildMatches=false`.
- Health: Bitwig verbunden, Projekt korrekt, 0 pending, aber Quarantäne aktiv mit einem blockierten Scope und automatischer Recovery aus. Kein nativer Handler ist zulässig.
- Der direkte SDK-Read-only-Katalog (`initialize`/`tools/list`) enthält im alten Host 191 Tools; `bitwig_set_absolute_midi_note` fehlt. Die aktuelle Connector-Metadatenliste hat 189 Einträge, c3e76-Source 192. Kein `tools/call`/Bridge-RPC wurde gesendet. c3e76 bleibt nativ 192/192 `NOT_TESTED`.
- Der Nutzer startet den Node-Host selbst über den Besitzerweg. Danach Buildmatch, Quarantäne, Projekt und Katalog erneut passiv prüfen, bevor der begrenzte TEST fortgesetzt wird. UNKNOWN-Journal nicht zurücksetzen oder wiederverwenden.
- [Maschinenreadback](builds/main-full191-c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce-ae2bde3d15b648399807f2e329510505/native-preflight-readback-20261030T0252Z.json).
- Der Read-only-Referenzabgleich fand nur für `fabb/WigAI` eine vorhandene MIT-Lizenzdatei; bei Full und den übrigen Forks fehlen verlässliche Lizenzdateien. Kein fremder Code wurde übernommen. [Details und geprüfte Commits](references/REFERENCE_AUDIT_2026-10-30.md).
- API-25-Audit: Track, bekanntes Gerät, 16-Beat-Launcherclip, MIDI, Parameter und Playback sind unterstützt. Eine globale Tonartmethode und MCP/API-Projekt-Save/Open sind nicht belegt; [Ablauf und Grenzen](TEST_BATCH_PLAN.md), [API-Belege](BITWIG_API_LIMITATIONS.md).
- Offline-Save/Reopen-Vergleich für den Full191-Musikworkflow ergänzt: vergleicht vollständige gelieferte Track-, Device-/Parameter-, Clip- und Noten-Snapshots. 34/34 gezielte Tests PASS; die Funktion behauptet ausdrücklich keine nativen Reads, Save-/Reopen-Ausführung oder Persistenz. [Modul](scripts/saved-music-workflow-comparison-20261030.mjs), [Tests](checks/saved-music-workflow-comparison-20261030.test.mjs).

## Historischer Readback — 2026-10-29 23:22 UTC

- Frischer Health-/Version-Readback und MCP-SDK-Test gegen `127.0.0.1:8875`: `initialize`/`tools/list` PASS, 191 eindeutige Laufzeittools; kein `tools/call`, nativer Handler oder Bridge-RPC. Laufzeit/Extension bleiben Build 61a6/API 25, Bitwig 6.1, buildgleich; TEST-Projekt gestoppt, 0 pending, Quarantäne aktiv (1 Scope, automatische Erholung aus).
- Der Nutzer genehmigte ausschließlich Neustart von Node PID 257876 und Test. Neustart nicht ausgeführt: aktueller Checkout-/Archivkandidat cd8f (192 Tools) weicht von installierter Extension 61a6/SHA `f3490b9cc95375c72586f4acd10aef823a8a47c28097618da9c10088a1cb3014` ab. Das gepinnte Startmanifest zeigt außerdem auf c3b996/SHA `4366004ec03f17938fdfdebcacc74fa87826505e85bdb52db682f064b3b9428a`; ein passender 61a6-Serverstartstand ist nicht verifiziert. Ein Restart aus dem Checkout würde mismatchen und die aktive prozesslokale Quarantäne verlieren.
- TEST-Projektdatei unverändert: 50.330 Bytes / SHA-256 `be966ab49940daed15326188cb3270005f7d3dfa108d737111c2221190438a39`. Der quarantänisierte UNKNOWN-Scope und sein Journal blieben unangetastet. [Neuer Neustart-Gate-Bericht](builds/main-full191-cd8f2b8573d5571b5440b7f3bf1ad97d4d21f581a6e1e94fe117ed9e683f0402-4d906414d24c498189d82b0c77df9203/node-restart-gate-readback-20261029T2322Z.json), SHA-256 `3aa1ba6480aa31903d60b3eba46a5c9caedc9efdfe3625225f17ba88fb1f6770`.
- Die installierte 61a6-Evidenz bleibt 20 `READBACK_PASS` / 2 `PARTIAL_PASS` / 169 `NOT_TESTED`; der uninstallierte cd8f-Kandidat hat 192/192 `NOT_TESTED` und `nnativeAcceptancePassed=false`. [Statusmatrix](builds/full191-tool-status-matrix-20261029.json), SHA-256 `faaa72876ce9428f129755446ef9847038badfcd9e2b92311aa014f06000651c`.

## Neuester Offline-Buildstand — 2026-10-29 23:15 UTC

- API-25-Offlinesbuild `cd8f2b8573d5571b5440b7f3bf1ad97d4d21f581a6e1e94fe117ed9e683f0402` besteht Kompilierung, Klassenvergleich und Offlineprüfungen. Der Quellkatalog enthält 192 Tools; Integration erhielt alle 93 gepinnten Namen und löste 133 lokale Module auf. Core-Handler: 133/133 PASS; Java `GraphTest`, `NotesTest` und `NetworkEventEnvelopeTest` bestanden. Klassenmismatches: 0.
- Archiv-SHA-256: `79badd3a1ee9300a011e0445263958a89ad5e138f74f29505dc59eb49cd19ed4`. Es ist nicht installiert/gestartet; für den Kandidaten sind 192/192 Tools nativ `NOT_TESTED`, `nnativeAcceptancePassed=false`. [Buildreport](builds/main-full191-cd8f2b8573d5571b5440b7f3bf1ad97d4d21f581a6e1e94fe117ed9e683f0402-4d906414d24c498189d82b0c77df9203/build-report.json).
- Der additive `bitwig_set_absolute_midi_note`-Pfad verwendet die dokumentierte `Clip.scrollToKey(key)`-Zuordnung zu `y=0`; der Readback prüft jetzt auch `channel/x/y`. `bitwig_set_notes.pitch` behält die relative Rasterzeilen-Semantik. API 25 hat keinen unabhängigen absoluten Pitch-Getter; unabhängiger Cursor, Persistenz und Audio bleiben false. [Installierte Bitwig-API-Javadoc](</C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/Clip.html:536>).
- Live-SDK-Test auf der bestehenden Verbindung: `initialize` und `tools/list` PASS, 191 eindeutige Laufzeit-Tools. Das neue absolute MIDI-Tool fehlt im geladenen Katalog, weil dort weiter Build 61a6 läuft. Kein `tools/call`, nativer Handler oder Bridge-RPC.
- Node 257876 / Bitwig 232920 laufen weiterhin mit Build 61a6; installierte Extension SHA-256 `f3490b9cc95375c72586f4acd10aef823a8a47c28097618da9c10088a1cb3014`. Der aktuelle Quell-/Archivkandidat cd8f stimmt nicht damit überein. PID 257876 wurde nicht neu gestartet; ein Neustart aus dem aktuellen Checkout würde den mismatched Build laden und die aktive Prozessquarantäne zurücksetzen. Quarantäne: ein Scope, automatische Erholung aus.
- Installierter Build 61a6 behält 20 `READBACK_PASS`, 2 `PARTIAL_PASS`, 169 `NOT_TESTED`. Diese Werte gelten nicht für cd8f. Projektdatei weiterhin 50.330 Bytes / SHA-256 `be966ab49940daed15326188cb3270005f7d3dfa108d737111c2221190438a39`. [Live-Gate-Readback](builds/main-full191-cd8f2b8573d5571b5440b7f3bf1ad97d4d21f581a6e1e94fe117ed9e683f0402-4d906414d24c498189d82b0c77df9203/live-gate-readback-20261029T2315Z.json), SHA-256 `225b2c08339ed9563f5b50a2e510f4a8db18036cc9dd31c7d010960c4101340d`. [Statusmatrix](builds/full191-tool-status-matrix-20261029.json), SHA-256 `dbada36d1e635a1a8a87f88f87d7492fede87ea655892ce56c361180d1702691`.

## Vorheriger Laufzeit- und Offline-Teststand — 2026-10-29 22:31 UTC

- Passiver Readback um 22:31Z: installierter/geladener Build 61a6d839…932814, API 25, Bitwig 6.1, Node 257876 auf 8875, Bitwig 232920 auf 8876. TEST-Projekt geladen, Transport gestoppt, 0 pending; Buildmatch. [Readback](builds/main-full191-runtime-passive-readback-20261029T2231Z.json).
- Die Prozessquarantäne bleibt aktiv (ein Scope, automatische Erholung aus). Der frühere exakte Node-Stopp wurde von der Laufzeit blockiert. Installiert ist 61a6 / Archiv-SHA f3490b9…a1cb3014; der gepinnte Startpfad erwartet c3b996… / Archiv-SHA 436600…, und der aktuelle Quellbuild ist a4fe35d3…. Es gibt keinen verifizierten passenden Startpfad für den installierten 61a6-Serverstand; in diesem Check erfolgten nur GET-Readbacks.
- Neue Full191/API-25-Kandidat-ID a4fe35d35e431e81eafa7c63982808e7d758e4766bb3e05bd146facaaf4555ec, Parent 764ed…, Archiv-SHA-256 4ce32f4138e46322d2a26b973ba44f82031dde7b4a6be98a007286b5a29729c9. Zwei Builds mit SOURCE_DATE_EPOCH 1793311200 erzeugten dieselbe ID und denselben Archivhash. Nicht installiert; 191/191 native NOT_TESTED.
- Der Batch-Executor und der neue Offline-Regressionscheck nutzen denselben Resolver und dieselbe strikte Schema-Prüfung nach `$ref`-Auflösung. Synthetische Receipts validieren die 12 Schritte des Produktionsplans und lehnen einen ungültigen referenzierten Scene-Index ab. Das ist OFFLINE_PASS; der HTTP-Dry-Run meldet weiter `dependentSchemasVerified=false`, `executed=false` und `verified=false`. Core 132/132, HTTP 19/19, Integration 191 Tools / 93 gepinnte Namen / 133 Module / 0 Bridgecalls.
- Native Evidenz 20 READBACK_PASS / 2 PARTIAL_PASS / 169 NOT_TESTED gehört ausschließlich zum installierten Build 61a6; `nnativeAcceptancePassed=false`. Der historische UNKNOWN-Scope und seine Belege bleiben unverändert. [Statusmatrix](builds/full191-tool-status-matrix-20261029.json), SHA-256 3A43F79F71990939BE32CE98AC7929E05564B52FAAF69B947C0A9D7631DE68B3.

## Vorheriger Full191-Stand — 2026-10-29 21:34 UTC

- Frischer passiver Runtime-Readback um 21:34Z bestätigt weiterhin installierten/geladenen Build 61a6 (Node 257876, Bitwig 232920), API 25, TEST-Projekt gestoppt, 0 pending; Quarantäne aktiv. [Bericht](builds/main-full191-runtime-passive-readback-20261029T213421Z.json).



- Neuer API-25-Offlinesbuild: Build/nativeExtensionBuildId `764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4`, Parent `61a6d839…`, Archiv-SHA-256 `66339821b82f70aaa3ebdc7e788fec73d7edcd3e2dccaae0fd2fa422667e0b80`. Bericht: [Buildreport](builds/main-full191-764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4-7c85c2e9b0fb410ba6026d338f1ceceb/build-report.json); Archiv: [Bitwig-API-MCP.bwextension](builds/main-full191-764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4-7c85c2e9b0fb410ba6026d338f1ceceb/dist/Bitwig-API-MCP.bwextension).
- Reproduzierbarkeit bestätigt: zwei Full191-Builds mit identischem `SOURCE_DATE_EPOCH` erzeugten dieselbe Build-ID und bytegleichen Archivhash `66339821…e0b80`; `build-info.json` blieb beim Wiederholungsbuild bytegleich.
- Post-build adapter regression: `bitwig_set_parameter` omits its optional `transactionId`; targeted test 3/3 PASS and current `test:handlers:core` 132/132 PASS. It proves one handler entry, no bridge calls or scope reads in the harness, and no quarantine. This is offline adapter evidence, not a Bitwig parameter readback. Test-only change; no native counts changed. [Report](builds/full191-offline-parameter-no-transaction-20261029T213009Z.json).
- Prüfung: `npm run build:full191` PASS; 191 Tools, 93/93 gepinnte Namen, 133 Importmodule, 0 Bridge-Aufrufe, Core-Handler 131/131, 116 Java-Produktionsquellen, 18 Testquellen, 300 Produktionsklassen, 0 Klassenmismatches gegen das geprüfte API-25-Template.
- Kandidat ist nicht installiert und nicht gestartet; `nnativeAcceptancePassed=false`, für diesen Kandidaten 191/191 nativ `NOT_TESTED`. Der build-info-Stand im Checkout ist jetzt `764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4`.
- Passiver Runtime-Readback um 21:17Z bestätigt weiterhin den separaten installierten Build `61a6d839…`, Archivhash `f3490b9c…a1cb3014`, API 25, Bitwig 6.1, Buildmatch, Projekt `MCP TEST Full191 Music Workflow`, Transport aus, 0 pending; Node 257876 und Bitwig 232920. Quarantäne bleibt aktiv: 1 blockierter Scope, automatische Erholung aus.
- Der Neustart von Node 257876 war freigegeben, aber `Stop-Process` wurde vor Ausführung mit `blocked by policy` abgewiesen. Keine alternative Prozesssteuerung und keine nativen Handler. Ein Neustart aus dem nun geänderten Checkout würde Build 764ed mit der noch installierten 61a6-Extension mischen; dafür ist zuerst eine hashgenaue, erlaubte Installation/Ladefolge nötig.
- Die native Matrix des installierten 61a6-Kandidaten bleibt 20 `READBACK_PASS`, 2 `PARTIAL_PASS`, 169 `NOT_TESTED`; das rohe Parameter-Receipt bleibt `EXECUTION_STATUS_UNKNOWN`. Projektdatei unverändert: 50.330 Bytes, SHA `be966ab4…0438a39`; Teständerungen im Prozess bleiben ungespeichert.
- Sicherungen: [build-info vor dem Build](builds/build-info.pre-full191-20261029T211531Z.json), [Matrix vor Aktualisierung](builds/full191-tool-status-matrix-20261029.pre-764ed-offline-build-20261029T211746Z.bak.json), [passiver Runtime-Readback](builds/main-full191-764ed7842245b48a680345de81315a3517261732ae7d1f8c64d6c496470a2ad4-7c85c2e9b0fb410ba6026d338f1ceceb/runtime-passive-readback-20261029T211746Z.json).
## Historischer Stand — 2026-10-29 16:17 UTC

Der aktuelle Quellkandidat bleibt Full191/API 25, Build-ID 1dc78c4b536f87431ec47a5a0d919d94e12f81a09e3f75d236b879c33c4fcc7d, Archiv-SHA-256 7a0995a9976f9a526979e36cf2bb3c7c982e196e43db397ebb7aafba487432ce. Das laufende Extension-Ziel hat weiterhin SHA b0d2f7…6774b; /version meldet geladenes c2aa, Bitwig 6.1/API 25 und buildMatches=true. Der direkte MCP-SDK-Katalogreadback ergab 191 Tools und die Workflow-Handler. Dies ist keine native Funktionsabnahme.

Im Bitwig-Fenster ist das isolierte TEST-Projekt mit 150 BPM, 4/4, Fis-Moll und TEST Forest Synth sichtbar. Das Projektarchiv auf Disk ist 50.065 Bytes, SHA-256 550FFB56FD4094756BEE9AC80A2688938B7181D138F4BE368A2C800B04D26C96. Reopen, Geräte-/Noteninhalte und Persistenz nach erneutem Öffnen bleiben ungeprüft. Polysynth.bwdevice wurde lokal identifiziert und offline stabil gehasht, aber nicht geladen.

Ein UNKNOWN-Scope bleibt quarantänisiert. Der letzte direkte Nutzerhinweis galt dem schon installierten Hash b0d2f7… und dem nicht mehr laufenden PID 194816. Der aktuelle Kandidat 1dc78c und die gegenwärtigen PIDs 124824/172872 wurden nicht installiert oder neu gestartet. Details und nächster nativer Ablauf: [aktueller Full191-Checkpoint](docs/MAIN_FULL191_MUSIC_WORKFLOW_CHECKPOINT_20261029.md).

Die Statusmatrix trennt drei Scopes: historischen Build bc7889, aktuell installierten c2aa und den neuesten uninstallierten Kandidaten 1dc78c. Nur für 1dc78c gilt aktuell 191/191 NOT_TESTED; ältere PASS- und BLOCKED-Werte werden nicht auf ihn übertragen.

## Aktueller Status — 2026-10-29 16:01 UTC: Full191/API-25 Build 1dc78c offline verifiziert

- Neuester integrierter Kandidat: Build-ID und `nativeExtensionBuildId` `1dc78c4b536f87431ec47a5a0d919d94e12f81a09e3f75d236b879c33c4fcc7d`, API 25, Archiv-SHA-256 `7a0995a9976f9a526979e36cf2bb3c7c982e196e43db397ebb7aafba487432ce`. [Buildreport](builds/main-full191-1dc78c4b536f87431ec47a5a0d919d94e12f81a09e3f75d236b879c33c4fcc7d-422cd088998e41ac9c59e799b3f4641e/build-report.json).
- `npm run build:full191` PASS: 191 Toolverträge, 93/93 gepinnte Namen, 133 Module, 116 Java-Produktionsquellen, 17 Java-Testquellen, 300 Klassen, 0 Mismatches. Core 126/126, MIDI-Planer 7/7, Scene-Playback/Stop je 8/8; Integration PASS ohne Bridge-Aufrufe. Java-`GraphTest` PASS.
- `SelectionScopesTest` führt die kontrollierte dynamische Editor-Observer-Exception nun bis `SelectionWindow.result()` und prüft den echten `GUARD_READ_UNKNOWN`-Receipt einschließlich Unknown-Flags, Stage/Cause-Allowlist, Retry-Latch sowie Ausschluss privaten Exceptiontexts und Stackdaten. Das ist Offline-/Proxy-Evidenz; die konkrete native Bitwig-Ursache bleibt offen.
- Buildreport: `installed=false`, `bitwigStarted=false`, `nnativeAcceptancePassed=false`; Kandidat nativ 191/191 `NOT_TESTED`.
- Read-only `/health` und `/version` um 16:01:08 UTC: Node PID 124824 und geladene Extension melden Build `c2aa48f8…`, API 25, Bitwig 6.1, `bitwigConnected=true`, `buildMatches=true`; TEST-Projekt geladen, Transport gestoppt, 0 pending Commands. Ein Scope bleibt quarantänisiert, automatische Erholung ist aus. Kandidat `1dc78c…` ist nicht geladen. GET-Routen lesen Cache; kein Bridge-RPC wurde gesendet.
- Installiert bleibt Archiv-SHA `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b`; aktuelle Prozesse Node 124824 und Bitwig 172872. Die letzte direkte Freigabe bezog sich nur auf den b0d2-Hash und beendeten PID 194816. Sie deckt SHA `7a0995…7432ce` und aktuelle Prozesse nicht ab. Vor hashgesicherter Sicherung/Austausch sowie beiden Reloads ist eine aktualisierte direkte Freigabe erforderlich. Der alte UNKNOWN-Scope bleibt unangetastet.

## Vorheriger Stand — 2026-10-29 14:33 UTC: GUARD-Receipt-Gate eng begrenzt; Build 7143 offline PASS

Der aktuelle Full191/API-25-Build lautet `7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb`, Archiv SHA-256 `3d81a1d583efa25aa64b46497af991bfea315b814e73651ee6c3aad383347781`. Er besteht `npm run build:full191`: 191 Tools, 93/93 gepinnte Namen, 133 Module, 0 Klassenmismatches und Java-Offlinesuiten. Zusätzlich: Core-Handler 43/43, Trackgruppen 9/9 und Integration PASS mit null Bridge-Aufrufen.

Die Selection-Diagnose hängt den allowlistierten Exceptiontyp nur an das **erste tatsächliche** `GUARD_READ_UNKNOWN` bei aktivem `ifMissing`-Callback-Refresh. Spätere Ablehnungen durch ein bereits aktives Latch erhalten diesen Typ nicht als Ursache des aktuellen Fehlers. Keine Exceptionnachricht oder Stackdaten. API-25-Javadoc belegt keine Observer-Init-only-Sperre und garantiert keinen initialen Callback; die konkrete Bitwig-Ursache ist offen.

Build 7143 ist nicht installiert und nativ 191/191 `NOT_TESTED`. Installiert bleibt c2aa SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b`, Runtime PID 124824, Bitwig 6.1/API 25, `buildMatches=true`, aber `quarantined=true` mit einem blockierten Scope. Das isolierte TEST-Projekt blieb unverändert; nach dem bisherigen `GUARD_READ_UNKNOWN` wurde kein weiterer nativer Handler gesendet. Der vorherige 1426-Kandidat (`7043dc…`) wurde durch die engere Receipt-Gate-Korrektur ersetzt.

Belege: [Buildreport](builds/main-full191-7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb-612cd8d693604c83a5c0dddce6859bf9/build-report.json), [Vorinstallationsreadback](builds/main-full191-preinstall-7143e171ad23ac42afbe85a002614fe1afbe020abb5f3e9e556d18e1c50cdaeb-20261029T143352961Z.json), [Toolmatrix](builds/full191-tool-status-matrix-20261029.json).

Nächster nativer Schritt nur nach direkter Freigabe für genau Archiv-SHA `3d81a1d5…347781`: Extension-Ziel hashgesichert austauschen, frischen Bitwig-/Host-Lifecycle aufbauen und genau einen Auswahlread prüfen. Bei erneutem UNKNOWN sofort stoppen.

## Vorheriger Stand — 2026-10-29 14:30 UTC: Build 1426, seitdem superseded

Der neueste Full191/API-25-Quellbuild hat die ID `1426a67efe740e3732bf832fe2a5e77abaa53bf38274cbde8e9b6bccdbab3d56`; `nativeExtensionBuildId` stimmt überein, der gepackte Extension-SHA-256 ist `7043dc39ce137c5628cf104f1a17e3ceea63e71b120f2d613de4249a714c4b05`. Der Offlinebuild bestand mit 191 MCP-Tools, 93/93 erhaltenen gepinnten Namen, 133 lokalen Modulen und ohne Klassenmismatch. `npm run test:handlers:core` bestand 43/43; `npm run check:integration` bestand mit null Bridge-Aufrufen; der Trackgruppen-Regressionstest bestand 9/9.

Die Java-Auswahlcallback-Diagnose erfasst jetzt bei einem aktiven `ifMissing`-Unknown-Scope nur den begrenzten Exception-Klassentyp aus einer festen Allowlist und gibt ihn im Native-Receipt unter `error.causeType` zurück. Exceptiontext und Stack bleiben ausgeschlossen. Der API-25-Javadoc belegt keine init-only-Sperre für den Editor-Selection-Observer und garantiert keinen initialen Callback; die konkrete Bitwig-Ursache ist weiterhin nicht bewiesen. Der gezielte Offline-Test läuft in `GraphTest` mit.

Der installierte Stand bleibt c2aa (`C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension`, SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b`); Port 8875 gehört PID 124824. `/version` und `/health` bestätigen API 25, Bitwig 6.1 und `buildMatches=true`, aber der native Scope ist quarantänisiert (`blockedScopeCount=1`). Das isolierte TEST-Projekt blieb bytegleich; nach `GUARD_READ_UNKNOWN` wurde kein weiterer nativer Handler gesendet. Build 1426 ist nicht installiert und hat 191/191 native Status `NOT_TESTED`.

Der neu geklonte WigAI-Full-Stand ist Commit `6e55575bf8284ba62f45ba9e3eb113444c46333c`. Das Root-README behauptet MIT, aber eine LICENSE-Datei fehlt und GitHub meldet keine erkannte Repository-Lizenz; es wurde kein Code übernommen. Details: [Vergleich und Lizenzbefund](docs/MAIN_PROJECT_WIGAI_FULL_COMPARISON_20261029.md), [Buildreport](builds/main-full191-1426a67efe740e3732bf832fe2a5e77abaa53bf38274cbde8e9b6bccdbab3d56-bf64f25220b14211968dcdd273acb019/build-report.json), [Installations-Vorreadback](builds/main-full191-preinstall-1426a67efe740e3732bf832fe2a5e77abaa53bf38274cbde8e9b6bccdbab3d56-20261029T143032549Z.json), [191er Runtime-Matrix](builds/full191-tool-status-matrix-20261029.json).

Der nächste Live-Schritt benötigt eine direkte Freigabe für genau den aktuellen Archivhash `7043dc39…c4b05`, weil frühere Freigaben andere Archivbytes betrafen. Nach einem freigegebenen Austausch sind ein frischer Bitwig-/Host-Lifecycle und eine einzelne Auswahlread-Diagnose im isolierten TEST-Projekt vorgesehen; bei erneutem `UNKNOWN` endet der native Lauf sofort.

## Vorheriger Laufzeitstand — 2026-10-29 14:08 UTC: Kandidat aktiv; Auswahlread blockiert

Das genehmigte API-25-Archiv `c2aa48f8…` mit SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b` ist installiert. Der frisch gestartete Host PID 124824 ist mit der geladenen Extension build-ID-gebunden (`buildMatches=true`, API 25, Bitwig 6.1). Im bestehenden isolierten TEST-Projekt waren Workspace-, Projektmix- und vollständige Tracklisten-Reads erfolgreich. Der einmalige Selection-Read scheiterte mit `GUARD_READ_UNKNOWN` während der Editor-Observer-Registrierung; der aktuelle Bridge-Scope ist quarantänisiert. Es wurden keine Tracks/Clips geändert, keine Dateien gespeichert und keine weiteren nativen Handler nach dem Fehler gesendet. `nnativeAcceptancePassed=false`; Status je Werkzeug: [191er Runtime-Matrix](builds/full191-tool-status-matrix-20261029.json), [Maschinenreadback](builds/main-full191-runtime-readback-20261029-1408.json).

Nächster sinnvoller Entwicklungsschritt: den Observer-Registrierungsfehler offline anhand der vorhandenen öffentlichen API- und Audit-Evidenz eingrenzen; für einen neuen Build/Installationslauf ist ein neuer Build-ID-/Hash-Abgleich erforderlich.

Ein neuer Offline-Diagnosekandidat `d271fd6e…` (API 25, Archiv SHA-256 `9ca29cec4a6633ef8640d7a60d4c917b2d94f8fa785c10cbc567ef87e80a81ff`) erweitert das redigierte Selection-Audit um einen eng allowlist-geprüften Exception-Klassennamen. 4/4 Audit-Tests, 43/43 Core-Handler, 19/19 Live-Read-Gate und der Full191-Offlinebuild bestanden. Der Kandidat ist **nicht installiert** und stellt keine bestätigte Reparatur dar; der native Zustand bleibt Build `c2aa48f8…` mit Selection-Guard-Unknown.

## Vorheriger Status — 2026-10-29: Kandidat installiert; Host-Neustart blockiert

Der bisherige native Musikworkflow bleibt für Build bc7889e6… durch Save/Reopen und unabhängige Reads belegt. Ein späterer bitwig_get_track_selection-Read endete um 11:43 UTC mit GUARD_READ_UNKNOWN; die aktuelle Bridge wurde quarantänisiert und nicht erneut verwendet. Ein Offline-Audit fand 92 Bridge-dispatchte Toolzeilen zwischen den zwei bekannten Auswahlfehlern, aber keine Projekt-/Root-IDs in diesen Auditzeilen. Deshalb ist deren Zuordnung zum TEST-Scope nicht vollständig belegt.

Für künftige Diagnosen ist eine redigierte Observer-Registrierungsphase im Code ergänzt. Der neue API-25-Kandidat c2aa48f8… besteht den vollständigen Wiederholungsbuild, die 191-Tool-Integration, den Build-Core-Lauf mit 40/40 Handler-Tests, Java-Tests und Archivabgleich; nachträgliche Core-Läufe bestanden mit 42/42. Ein Runtime-MCP-Handshake auf PID 194816 lieferte 191 eindeutige Toolnamen via `initialize`/`tools/list`. Der erneute Katalogabgleich bestätigte identische 191 Namen zwischen Laufzeit und integriertem Quellbuild sowie 93/93 Namen des gepinnten Releases; es wurden keine `tools/call`-Handler oder Bridge-Aufrufe ausgelöst. Das ist kein Bitwig-Aktionsnachweis. Nach direkter Freigabe wurde das API-25-Kandidatenarchiv mit SHA-256 `b0d2f7b3681b3c8fce3b7c7de40b134df1b1c8174e4046172da707376cd6774b` am Extension-Ziel installiert; die alte Datei ist in `builds/native-install-backup-full191-20261029-pre-exact-c2aa48f8-b0d2f7b3/` mit geprüftem Hash `702ac392…25bb` gesichert. Bitwig meldet Extension-Build c2aa48f8…, während Node-Host PID 194816 noch bc7889e6… meldet (`buildMatches=false`, quarantänisierter Scope). Der Nutzer gab den Neustart von PID 194816 frei; die automatische Befehlsprüfung blockierte den Prozessstopp vor Ausführung. Seit dem Austausch wurde kein nativer Tool-Handler aufgerufen. [Diagnosebericht](docs/MAIN_FULL191_SELECTION_CALLBACK_DIAGNOSTIC_20261029.md), [Buildreport](builds/main-full191-c2aa48f8cebc61534fefc3881b9f2d6ec8ef16ae8506c8914347467f85152bcd-c2759ef0129e495a90d6b6dbcff8ccaa/build-report.json), [Checkpoint](docs/MAIN_FULL191_MUSIC_WORKFLOW_CHECKPOINT_20261029.md), [Toolmatrix](builds/full191-tool-status-matrix-20261029.json).
Read-only Referenzmatrix zu API-, Funktions- und Lizenzbefunden: [Hauptprojekt-/WigAI-Full-Vergleich](docs/MAIN_PROJECT_WIGAI_FULL_COMPARISON_20261029.md).

## Vorheriger, nun historischer Stand — 2026-10-28 22:00 UTC

Der integrierte **191er-MCP-Server ist der Root-Einstieg** (`src/server.mjs`); alle 93 gepinnten Namen bleiben erhalten. Der reproduzierbare API-25-Build hat die ID `bc7889e6a48c7d4874279c9fd99ce29a7d2113b10ff856f06a33ad8f329b2e5b`, `nativeExtensionBuildId` stimmt überein, das Archiv hat SHA-256 `702ac39235652351dd667723124cbab13de31b3e2e4b3343d7ec3ac924ef25bb`. Offlineprüfung: 33/33 gezielte Node-Tests und zwölf API-25-Java-Offlinesuites bestanden; zwei Builds waren bytegleich. Der gepinnte 93er-Release bleibt als getrennter Fallback. [Reproduzierbarkeit](builds/main-full191-reproducibility-20261028.json).

**Repräsentative native Abnahme bestanden:** Das vorhandene Extension-Ziel wurde nach dem Build-ID-/API-25-Gate und mit zwei hashgeprüften Sicherungskopien ersetzt. Bitwig Studio 6.1 meldete `bitwigConnected=true`, `buildMatches=true`, API 25 und 191 Tools. Controller-Eintrag `JeXTCy Bitwig API MCP` war bereits vorhanden und blieb ohne Duplikat erhalten. Im neuen, isolierten TEST-Projekt wurde genau ein Effect-Track angelegt; ein separater `bitwig_list_tracks`-Readback und die Bitwig-Oberfläche bestätigten ihn. Alle drei vorherigen Track-IDs und Arm-Zustände blieben erhalten.

Gespeichertes TEST-Projekt: `C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Projects\MCP TEST Full191 API25 20261028\MCP TEST Full191 API25 20261028.bwproject`, SHA-256 `89445a9d3b26538ecc9e69d24ab302d1fc1b3a0f5c11f4e29473071ac6a32084`. Keine Wiederherstellung oder Mutation des älteren Projekts; keine Audiobewertung oder Reopen-Inhaltsprüfung. Die native Prüfung deckte **einen Schreib-Workflow**, nicht alle 191 Tools ab; Vollabnahme bleibt offen. Details: [Native Abnahme](docs/MAIN_FULL191_NATIVE_REPRESENTATIVE_ACCEPTANCE_20261028.md), [Maschinenbeleg](builds/main-full191-native-acceptance-20261028.json), [Build-Handover](docs/MAIN_FULL191_BUILD_HANDOVER_20261028.md).

Der folgende frühere Diagnoseblock gehört zu älteren Builds und ist historische Evidenz. Ein früherer Build-ID-/API-25-Lauf bestand; Bitwig Studio 6.1 lud die Extension und der Root-Server meldete damals `bitwigConnected=true`/`buildMatches=true` mit 191 Tools. Ein späterer `bitwig_get_track_selection`-Read stoppte mit `GUARD_READ_UNKNOWN`; es wurde kein Track angelegt. Der unveränderte Root-Quellhash ist `129a868a…`, aber der eingebettete Extension-Manifestwert `nativeExtensionBuildId=8fe31198…` weicht vom damaligen Root-Buildwert `d9f5de36…` ab. Außerdem enthielt das alte Archiv Selection-Callback-Klassen, die im damaligen Workspace-Extension-Quellbaum fehlten. Diese älteren, scopespezifischen Reads und Scene-Tests übertragen sich nicht auf den aktuellen Build. Die darunterstehenden datierten Einträge sind frühere Teststände.

<!-- chat-template-preflight-20261021:start -->
**Aktuell (21.10.2026):** Chattemplate-/Modellmetadaten ausschließlich lesend untersucht; keine neue Inferenz. Lokales Ollama-Binary meldet 0.40.6/Commit2476d5e. Mit ausgewählten Original-API-Typen ausgeführter Go-Strukturvergleich: **alle 191 Namen/Beschreibungen erhalten, alle 191 Schemas betroffen, 2.135 Angaben entfernt**. **14/14 Offlineprüfungen PASS**; Schlüsselreihenfolge und tatsächlich gerenderter Prompt bleiben unbestätigt. `_debug_render_only` wurde nicht aufgerufen: Der gepinnte Handler lädt zuvor einen Runner. Qwen3.5-/Gemma4-Renderer und Aufmerksamkeitslayouts unterscheiden sich; reine F16-K/V-Rechnungen sind kein Laufzeit-/GPU-Nachweis. **4.494 bisherige Schutzdateien und alle Holds unverändert**, neue28Dateibindungen nachgelesen. Beide CPU-Versuche bleiben HELD; keine neue Laufberechtigung, Installation, Konfigurationsänderung, Bitwig-/Hostaktion oder Bereinigung. [Aktuelle Übergabe, Quellen und Belege](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/chat-template-preflight-20261021/HANDOVER.md). Nächster Schritt: gepinnten Qwen3.5-Renderer und vollständige Tool-/Nachrichtenumwandlung offline prüfen; normale Modell-Toolwahl und neuer nativer Einstieg bleiben offen.
<!-- chat-template-preflight-20261021:end -->


<!-- normal-client-token-count-20261021:start -->
**Neu (21.10.2026):** Tatsächlicher OpenCode-Request mit vorhandenem Qwen3-Tokenizer gezählt:95754 BPE-Tokens für exakten355277-Byte-JSON-Body,95084 für352686-Byte-Tool-JSON. Ganze lokale Modelldatei perHash geprüft; keine Inferenz oder Installation. Das Ollama-Chattemplate ist ausdrücklich nicht gemessen. **33/33 neue Tests PASS** plus echte CLI-Verweigerung ohne neue Entscheidung;4310 alte Quellen/163 Schutzdateien und Extensionarchive unverändert. Neuer konkreter CPU-Kapazitätsreview4472Dateien/Hash1ff705a9 vorbereitet: eigener131072-Alias, ein roher Prefill, maximal1Ausgabetoken/15-Minuten-Timeout, geschätzt18GiB F16-KV plusGewichte/Overhead. Noch keine Aliasänderung/Inferenz; neue Entscheidung für persistente Modellkonfiguration und Speicherlast erforderlich. [Übergabe, Messung und konkreter Review](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/normal-client-token-count-20261021/HANDOVER.md).
<!-- normal-client-token-count-20261021:end -->


<!-- normal-client-wire-probe-20261021:start -->
**Neu (21.10.2026):** Tatsächliches OpenCode1.18.32 erreicht isolierte MCP-Discovery und sendet genau eine vollständige Anbieteranfrage mit191 Tools/allen exakten Beschreibungen. Tatsächlich355276 UTF-8-Bytes;352686 Bytes Tools.36 Schemas exakt,155 ergänzen ausschließlich Wurzel-additionalProperties=false; keine andere Schemadifferenz. Anbieter antwortet bewusst400: OpenCode-Exit1,0 Toolaufrufe/Inferenz/Bitwig. Kein Erfolg einer Modelloperation behauptet. **14/14 neue Offlineprüfungen PASS,0 FAIL,Exit0**;4310 alte Quellen/163 Schutzdateien und Kontextguard-/Extensionbelege unverändert. [Aktuelle Übergabe und tatsächlicher Wirebeleg](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/normal-client-wire-probe-20261021/HANDOVER.md). Tokenumfang/Promptfit und native Abnahme bleiben offen; nächster Schritt ist eine konkrete lokale Kontext-/Modellprüfung ohne DAW.
<!-- normal-client-wire-probe-20261021:end -->


<!-- normal-client-capacity-20261021:start -->
**Neu (21.10.2026):** Kontextvoraussetzung des normalen191er-Modellclients konkret geprüft. Beide vorhandenen TEST-Aliase melden explizit16384 num_ctx trotz Architekturgrenze262144; drei weitere lokale Modelle liefern keinen expliziten num_ctx-Nachweis. Kein Modell geladen. Neuer separater Guard verweigert die angeforderten65536 bereits vor Modellprozess/Scratch; tatsächliche lokale Metadatenablehnung gespeichert. **28/28 Regressionstests PASS,0 FAIL,Exit0**. Nur lesende lokale Metadatenrequests, keine Inferenz, Modell-/Konfigurationsänderung oder Nativeaktion. Vorherige4310 Quellen/163 Schutzdateien und d9f5-/8fe-/b7ff-Archive unverändert. Promptfit/Tokenzahl und echte OpenCode-Verarbeitung bleiben unbestätigt. [Aktuelle Übergabe und Belege](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/normal-client-capacity-20261021/HANDOVER.md). Nächster Schritt: konkrete lokale Kontextkonfiguration und vollständige191er-Verarbeitung getrennt ohne Bitwig prüfen, dann den nativen Einstieg fertigstellen.
<!-- normal-client-capacity-20261021:end -->


<!-- opencode-normal-client-20261021:start -->
**Neu, ausschließlich offline (21.10.2026):** Durchgängiger Harness mit frischer eigener Normal-Projektpolicy,25-Read-G0, einem normalen191er-Client und acht Toolaufrufen (vier Mutationen/vier Notenreads),123 unabhängigen Mock-Reads und tatsächlich dauerhaft gespeicherten Journals. **39/39 PASS,0 FAIL,Exit0**,4310 Quellen/163 Schutzdateien unverändert; installierte d9f5-/8fe-/b7ff-Archive geprüft. Neue eigene80.413-Byte-TEST-Datei vorbereitet, nicht geöffnet. Keine aktuellen Host-/Native-/Provideraktionen, Installation oder globale Konfigurationsänderung. Noch kein nativer CLI-/Prozessübergang, keine native Freigabe oder tatsächliche OpenCode-Inferenz. Vollständiger Katalog363751 UTF-8-Bytes; reale Modellkapazität ungemessen. [Aktuelle Übergabe und Belege](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-normal-client-runtime-20261021/HANDOVER.md). Nächster Schritt: eigenständigen abgesicherten Einstieg und konkrete Übergangsprüfung fertigstellen; abgeschlossenen Host50056 nicht kontaktieren.
<!-- opencode-normal-client-20261021:end -->


<!-- opencode-host-binding-20261021:start -->
**Neu, ausschließlich offline (21.10.2026):** Vollständiger191er-Kontextadapter mit tatsächlichen Service-, Freigabe-, Scope-, Datei-/Prozess- und Receiptprüfern verbunden. **36/36 neue Prüfungen bestanden,0 FAIL,Exit0**: vier genaue Stufen,123 unabhängige Mock-Reads,32 konkrete Dateibindungsprüfungen mit ausdrücklich simuliertem OS. Separat begrenztes Journal mit vollständiger Präfixprüfung korrigiert; Modellantwortgrenze unverändert. Vorheriger55er-Beleg samt acht Quellen unverändert; ebenso4252 alte Quellen,143 Schutzdateien,15 fertige native Belege und d9f5-/8fe-/b7ff-Archive. Kein aktueller Hostkontakt, Native-/Providerrequest, Installation oder Konfigurationswechsel. Noch kein neuer nativer Einstieg oder allgemeine191er-Abnahme. [Aktuelle Übergabe und Nachweise](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-host-binding-20261021/HANDOVER.md). Nächster Schritt: vollständigen neuen Harness mit frischem G0, eigenem Adapterjournal und begrenzten Modellreads ausschließlich offline vorbereiten.
<!-- opencode-host-binding-20261021:end -->


<!-- opencode-context-adapter-20261021:start -->
**Neu, ausschließlich offline (21.10.2026):** Wiederverwendbarer Kontextadapter für einen normalen MCP-Client mit allen191 unveränderten Toolverträgen: **55/55 PASS,0 FAIL,Exit0**, echter HTTP-/Serviceworkflow mit123 unabhängigen Mock-Reads. Frische Scopebindung, ausdrückliche Aktionszulassung, Ergebnisprüfung und dauerhaftes Journal bleiben obligatorisch; kurze Kontextverweise erteilen keine Schreibrechte.4252 alte Quellen/143 historische Schutzdateien/15 fertige native Belegdateien sowie d9f5-/8fe-/b7ff-Archive unverändert. Keine Provider-/Nativeaufrufe, globale Konfigurationsänderung, Installation oder Hostaktion. Neuer Adapter noch nicht nativ oder mit tatsächlicher OpenCode-Inferenz abgenommen; kein weiterer RPC an den abgeschlossenen Host50056. Nächster Schritt: getrennten Hostentwurf ausschließlich offline mit echten Lifecycle-/Receiptguards integrieren. [Offline-Übergabe und Nachweise](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/opencode-context-adapter-20261021/HANDOVER.md). Der zuvor bestätigte native Viernotentest bleibt eigenständige Evidenz.
<!-- opencode-context-adapter-20261021:end -->


<!-- four-note-manual-transition-20261021:start -->
**Aktueller Stand21.10.2026:** Die freigegebene Viernotengruppe b469c427 ist **nativ unabhängig bestanden**: Launcherclip Szene0/4Beats, vier Noten60/64/67/72, ersteVelocity0.5 und Dauer0.125Beats. Tatsächliches lokales OpenCode/Ollama über kontrolliertes Einmal-Kontextgateway, vier abgeschlossene Toolstufen und123öffentliche Nachleseantworten zusätzlich gegen native Receipts nachgeprüft. 1.497Receipts/263Phasen, terminalended/BoundaryDONE; vorher185/185OfflinePASS. Host44464 kontrolliert beendet, Host50056 nach OS-Befund vorhanden, Bitwig40260 unverändert.4252Quellen/143historischeSchutzdateien und d9f5-/8fe-/b7ffArchive erhalten; allevierTEST-Tabs offen. Entscheidungverbraucht, geschlosseneJournalsinks: keinenweiterenRPCzumabgeschlossenenHost. KeinSave/Playback/Install/Neustart/Cleanup. Klang/Persistenz/MCPSave/Reopen/Arranger/191erGesamtabnahme und universelleModellkompatibilität offen. [Nativer Ergebnisbericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/OPENCODE_FOUR_NOTE_POST_NATIVE_20261021.md). ÄltereStatusblöcke sindhistorisch.
<!-- four-note-manual-transition-20261021:end -->


<!-- four-note-runtime-20261021:start -->
**Aktueller Offline-Stand 21.10.2026:** Vollständige begrenzte Viernoten-Runtime mit tatsächlichen MCP-Servicehandlern, Rohreceiptvergleich, G0, Einmal-Modellrunner und geschlossenem Installationspfad vorbereitet. Neuer nicht installierter Kandidat d9f5de36 schließt zusätzlich die reproduzierte Pressure-Toleranzlücke vor jedem Setter. Runtime14cbe650 bindet403 Quellen und34 Schutzdateien. Aktuelle tatsächliche Testbelege siehe Übergabe; keine native Freigabe, Installation oder neue Bitwig-Gruppe. Installiert bleibt8fe; alte Holds/Journale unverändert. [Aktuelle Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/launcher-four-note-runtime-20261021/HANDOVER.md) · [Konkreter Übergangsplan](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/launcher-four-note-runtime-20261021/execution/NATIVE_REVIEW.md).
<!-- four-note-runtime-20261021:end -->


<!-- note-call-evidence-20261021:start -->
**Offline-Fortsetzung 21.10.2026:** Fehlende Einzelaufrufbelege im installierten Notenpfad reproduziert und in einem getrennten, nicht installierten Prüfarchiv ef79c647 korrigiert. Echte Java-Einstiegstests und verpackte Klassen geprüft; Node vergleicht genaue Setterzahlen4/1/1 und weist unvollständige Belege ab. 191Toolverträge unverändert. Installiert bleibt8fe; keine neue native Gruppe. Vollständige Viernoten-Runtime und gesonderte Übergangsentscheidung fehlen. [Aktuelle Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/note-call-evidence-20261021/HANDOVER.md).
<!-- note-call-evidence-20261021:end -->

<!-- launcher-four-note-review-20261021:start -->
**Offline-Fortsetzung 21.10.2026:** Launcher-/Viernoten-Prüfer und konkreter neuer Gruppenplan vorbereitet: 96/96 Tests, vollständige Rasterdoppelreads und Erhalt aller Nichtzielfelder/Nachbarn. 318 vorherige Quellbindungen und 34 Schutzdateien einschließlich des abgeschlossenen Polysynth-Laufs unverändert. Null neue native Requests, keine Host-/UI-/Installationsaktionen. Ausführbare neue Runtime und direkte Gruppenfreigabe fehlen weiterhin. [Aktuelle Offline-Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/launcher-four-note-review-20261021/HANDOVER.md).
<!-- launcher-four-note-review-20261021:end -->

<!-- polysynth-execution-20261021:start -->
**Stand 21.10.2026, Polysynth nativ unabhängig bestätigt:** Neue direkte Freigabe für cea4775c ausgeführt. Eigener TEST separat gesichert/geöffnet, Host 77600, frisches 25-Read-G0. Vorhandenes lokales OpenCode/Ollama führte genau einen Insert auf OPENCODE MCP TEST aus; acht unabhängige Nachzustandsreads bestätigen Polysynth und unveränderte acht Trackzeilen. Modellwiederholung vor Upstream blockiert. 411 native Receipts, null Create/Set/Focus; 318 Quellbindungen und 21 Schutzdateien unverändert. Gruppe beendet, Host besteht; kein Save nach Insert, kein Klang-/Persistenznachweis. Historische Holds bleiben gesperrt. Nächster Schritt: Launcher/Viernoten ausschließlich offline vorbereiten. [Aktuelle native Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/OPENCODE_POLYSYNTH_WITNESS_NATIVE_20261021.md).
<!-- polysynth-execution-20261021:end -->


<!-- opencode-current-20261020:start -->
**Stand 20.10.2026, neuer nativer OpenCode-Create unabhängig bestätigt:** Direkte Freigabe für Runtime19b54097 ausgeführt. Eigenen gehaltenen TEST separat gesichert, neue eigene TEST-Datei geöffnet, neuer HostPID73088 und25Read-G0 bestanden. Genau eine Instrumentenspur OPENCODE MCP TEST durch vorhandenes lokales Ollama/OpenCode erzeugt; vier frische MCP-Reads und UI bestätigen ID87494ea6-da51-4023-a05a-f7b0233586ef. Modellwiederholung vor Upstream blockiert.145Bridge-Receipts, genau1Create/1Namenssetzung, keine anderen Writes.184Quellbindungen und12Schutzdateien unverändert; Extension8fe und b7ff-Fallback erhalten. Gruppe beendet, Host bleibt ohne Cleanup bestehen. Kein Save nach Create, kein Polysynth/MIDI-/Audio-/Persistenznachweis; Gesamtziel offen. [Nativer Bericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/OPENCODE_STRUCTURE_SETTLE_NATIVE_20261020.md).
<!-- opencode-current-20261020:end -->

<!-- polysynth-core-20261020:start -->
**Offline-Fortsetzung20.10.2026:** Erste getrenntePolysynth-Runtime-Komponenten implementiert;98TestsPASS/0FAIL,191Verträge unverändert,228Dateibindungen. Kein nativerInsert-Einstieg; --start verweigert POLYSYNTH_RUNTIME_INCOMPLETE_NO_START.0neueBitwig-Aufträge/Hoständerungen. [AktuelleRuntime-Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/polysynth-insert-review-20261020/runtime/CORE_REVIEW.md).
<!-- polysynth-core-20261020:end -->

**Offline-Fortsetzung20.10.,20:16UTC:** Polysynth-Insert-Hold anhand524alter Receipts eingegrenzt; reiner Nachzustands-/Einmal-Vorschlagsprüfer mit49PASS/0FAIL vorbereitet,0neue native Requests. Der neue Insert-Harness ist noch nicht implementiert und nicht freigegeben. [Nächster Prüfplan](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/drafts/polysynth-insert-review-20261020/NATIVE_REVIEW_PLAN.md).

Ziel ist ein stabiler, musikalisch nutzbarer Server mit191 sinnvollen Tools. Priorität bis25.10.2026: Tracks, MIDI-Clips und Noten direkt in Bitwig erzeugen/bearbeiten, Arrangerplatzierung, Abschnittsmarker und überprüfbares Projektspeichern. MIDI-/DAWproject-Dateien bleiben ergänzende Tests.

## Aktueller Stand

Stand 19.10.2026: **echte native Teilabnahme auf cc53b7**. G0 wurde mit 25 tatsächlichen Aufträgen bestanden. In genau einer eigenen TEST-Kopie wurden eine Instrumentenspur, ein MIDI-Launcherclip, zwei Noten, eine reine Velocity-Änderung, Polysynth und vier benannte Songmarker direkt per MCP bestätigt. 16 semantische Tool-Schreibaufträge; unabhängige Doppelreadbacks, keine persönlichen Projektaktionen. Die Audioengine dieser TEST-Kopie blieb inaktiv.

Eigener Save über Bitwigs UI ist mit zweimal `project.isModified=false`, unveränderten Noten/Markern und stabil geänderter Datei bestätigt. Das ist **kein MCP-Save-Nachweis**. Reopen wurde über den exakten Dateidialog beobachtet; die vollständige native Inhaltsprüfung stoppte beim neuen Nur-Lese-Host mit UNKNOWN. Aktueller Host PID47188 und dieser Bereich bleiben gehalten; keine weiteren nativen RPCs oder Cleanup-Aktionen nach dem UNKNOWN. V2 ist offline korrigiert und getestet, nicht geladen.

Aktuelle Matrix: **19 PASS_PARTIAL, 172 NOT_TESTED, 0 FULL**, 1228 finite Varianten. Capability-Metadaten zählen nur als Runtime-Teilnachweis (`verified=false` auf Toolebene). Der bestätigte Reopen-Adapterfehler ist separat ausgewiesen und macht frühere erfolgreiche Clip-Leser nicht rückwirkend ungetestet. Beatgenaue Arranger-Platzierung, vollständiger Reopen, MCP-Save, Audio und die historische Nachbardauerursache bleiben offen. Gesamtziel nicht abgeschlossen.

Maßgeblich: [nativer Ergebnisbericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.md), [aktueller Checkpoint](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json), [aktuelle native Matrix](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/CC53B7_CURRENT_NATIVE_TOOL_MATRIX_20261019.json). Kandidat/Extension cc53b7 und Archiv SHA256 `2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b` bleiben unverändert. Der vorherige Produktlauf mit 3952/3952 Tests wurde nicht wiederholt; kein neuer Vollbuild oder Bitwig-Neustart.

„New 1“ und persönliche Projekte bleiben vollständig geschützt. Sichtbar waren nur zwei eigene TEST-Tabs. Die installierte Computer-Use-Skillroute über `@oai/sky` war tatsächlich verfügbar; frühere pauschale UI-Blockermeldungen sind dadurch überholt und bleiben ausschließlich historische Belege.


## Einstieg

- [Fortsetzung und Sicherheitsgrenzen](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/HANDOVER.md)
- [Prioritäten](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/ROADMAP.md)
- [Nachweisstand](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/TEST_RESULTS.md)
- [Funktionen und Grenzen](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/CAPABILITY_MATRIX.md)
- [191 aktuelle Toolverträge](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/MCP_TOOL_INVENTORY.md)
- [API-/Produktgrenzen](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/BITWIG_API_LIMITATIONS.md)

## Start und Installation

Der aktive Entwicklungs-/Integrationsserver ist der 191er-Root-Entrypoint:

```powershell
npm ci --no-audit --no-fund
npm run check:integration
npm start
```

Bitwig lädt `C:\Users\JeXTCy-Razer\Documents\Bitwig Studio\Extensions\Bitwig-API-MCP.bwextension` über den Controller-Eintrag „JeXTCy Bitwig API MCP“. Dieser Eintrag wurde direkt autorisiert hinzugefügt und bleibt bestehen. Die MCP-HTTP-Schnittstelle liegt lokal auf Port 8875, die native Extension-Bridge auf 8876. Nach einem Start ist `/health`, `/version` und ein Projekt-Readback erforderlich; eine erfolgreiche Server-Discovery allein belegt keine Bitwig-Aktion.

`install-current-release.ps1`, `start-current-release.ps1` und `npm run *:pinned-release` bleiben für den gepinnten 93er-Release und starten nicht den Root-191er-Entrypoint.
## Historie und Pflege

[Vollständige vorherige Fassungen und Hashes](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/DOCUMENTATION_HISTORY_INDEX_20261019.md). Frühere Fachbelege bleiben unverändert in docs/ und eingefrorenen builds/. Aktive Dateien nach ihrem Zweck aktualisieren; keine neuen vollständigen Statuschroniken an alle Dateien anhängen. Neue Ergebnisse im Checkpoint und einem passenden Fachbeleg erfassen, dann nur betroffene aktuelle Zusammenfassungen ändern.


## OpenCode-Routerregression

Mit `npm run test:opencode-router` werden der 191er Wirekatalog, Source-/Release-Abgleich, vier Routerwerkzeuge, Scope-/Admission-Sperren, No-Retry, fsync-Journal, OpenCode-Konfiguration und der echte Full191-Service mit inertem Bridge geprüft. Der Satz ist offline/mock und ersetzt keine Bitwig-Abnahme.


## Aktuelle native Abnahme — 2026-10-29 18:51 UTC

Der installierte Full191/API-25-Build 1334 ist mit Bitwig Studio 6.1 verbunden. In der begrenzten Abnahme im isolierten Projekt MCP TEST Full191 Music Workflow wurde ein vorhandener Launcher-Clip gestartet, vier scopegebundene Meter-Callbacks wurden gelesen und Clip sowie globaler Transport anschließend gestoppt. Der unabhängige Bitwig-Readback bestätigt den gestoppten Zustand. Das ist ein Teilnachweis; die Meterwerte sind nicht dB-kalibriert und belegen kein hörbares Audio.

Die Gesamtannahme bleibt offen: 8 READBACK_PASS, 4 PARTIAL_PASS, 1 BLOCKED, 178 NOT_TESTED von 191 registrierten Tools. Die frühere Auswahlread-GUARD_READ_UNKNOWN bleibt separat dokumentiert und nicht wiederholt. Der TEST-Projektinhalt wurde in dieser Fortsetzung nicht gespeichert. Vollständiger Beleg: builds/main-full191-1334a12f69fb04c4f894199cab127e25e9253e7a339f404caff233eaf83b7b15-d1d74104d8bc436686dda7a9aaf04997/native-acceptance-meter-20261029.json.




