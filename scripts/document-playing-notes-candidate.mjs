import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),assert=(v,m)=>{if(!v)throw Error(m);};
const b=await json('docs/PLAYING_NOTES_CANDIDATE_BUILD_VERIFICATION.json'),p=await json('docs/PLAYING_NOTES_CANDIDATE_PARITY_VERIFICATION.json'),f=await json('docs/PLAYING_NOTES_CANDIDATE_FINAL_STATE_VERIFICATION.json'),baseline=await json('docs/PLAYING_NOTES_BASELINE_REPRODUCTION.json'),live=await json('docs/PLAYING_NOTES_CURRENT_RUNTIME_READ_PROBE.json');
assert(b.status==='PLAYING_NOTES_CANDIDATE_BUILD_PASS'&&p.status==='PLAYING_NOTES_CANDIDATE_PARITY_PASS'&&f.status==='PLAYING_NOTES_CANDIDATE_STAGED_FINAL_PASS'&&p.buildId===b.buildId&&f.candidateBuildId===b.buildId,'Nachweise nicht zugeordnet');
assert(baseline.status==='LOCAL_PLAYING_NOTE_OBSERVER_GAP_REPRODUCED'&&live.status==='LIVE_PLAYING_NOTE_OBSERVER_GAP_REPRODUCED'&&live.mutatingRequestsIssued===0&&live.scopeUnchanged,'Reproduktion fehlt');
for(const[file,hash]of [[b.archive,b.archiveSha256],[b.testLog,b.testLogSha256],[b.javaFixtureFile,b.javaFixtureSha256]])assert(sha(await readFile(file))===hash,'Beleg verändert');
const api=await readFile(join(root,'docs/PLAYING_NOTES_API_SIGNATURES.txt'),'utf8');for(const sig of ['PlayingNoteArrayValue extends','ObjectArrayValue extends','java.lang.Object[] get()','int pitch()','int velocity()','valueChanged(java.lang.Object)'])assert(api.includes(sig),'Öffentliche Signatur fehlt');
const now=new Date().toISOString(),text=`# Bitwig API MCP – beobachtete spielende Noten

## Projekt, Datum und Ziel

${now}. Projekt: C:/Users/JeXTCy-Razer/source/bitwig-api-mcp. Vollständiger übernommener Auftrag: 51 Abschnitte und 729 extrahierte Punkte; Gesamtziel ACTIVE, nicht abgeschlossen. Dieser Teil ergänzt insbesondere Beobachtungen (4), Tracks (9), Noten (20), MIDI (28) und Events (29).

Gemeinsamer Kandidat: ${b.directory}. Build ${b.buildId}, Basis ${b.baseBuildId}. Originalprojekt Documents/ChatGPT/Bitwig-MCP-Server unangetastet. Keine Installation, keine Änderung am laufenden 91e6-Server, keine Bitwig-Mutation oder Sicherheitsänderung in diesem Arbeitsschritt.

## Ausgangszustand und Reproduktion

Alte Produktionsklassen der Basis f06b mit tatsächlichen öffentlichen Interface-Mocks kompiliert: playingNotes registriert und markInterested einmal ausgeführt, aber ObjectValueChangedCallback nicht registriert; Revision 0 und OBSERVATION_NOT_READY. Datierter Nachweis: PLAYING_NOTES_BASELINE_REPRODUCTION.json. Das ist ein lokaler Produktionscode-Nachweis mit Mocks, keine DAW-Ausführung.

Zusätzlich tatsächliche alte Runtime 91e6 am ${live.timestamp}: tracks.0.playingNotes vorhanden und öffentlicher Getter durch inspect bestätigt; echter SDK-MCP-Read scheitert mit OBSERVATION_NOT_READY. Projekt, Root, Transport und Track-ID vor/nach gleich. Keine Mutationsanfrage und kein neuer Kandidat beteiligt. PLAYING_NOTES_CURRENT_RUNTIME_READ_PROBE.json.

## Arbeit und geänderte Dateien

Neu: PlayingNotes.java, PlayingNotesTest.java, test/playing-notes-projector.test.mjs und test/playing-notes-http.test.mjs. Angepasst: Graph.java, RuntimeCapabilities.java, NativeEvents.java, src/semantic-events/projector.mjs, test/semantic-projector.test.mjs und build.ps1. 138 Dateien der Basis identisch, sechs angepasst und vier neu. Alle 69 Tool-Schemas und Beschreibungen sowie sämtliche 77 Beispielbodies unverändert. Dependencies und Lockdatei unverändert; veröffentlichte Parentquelle und zwölf ältere Kandidatenarchive separat unverändert geprüft.

Graph registriert den öffentlichen ObjectValueChangedCallback für PlayingNoteArrayValue, erhöht die beobachtete Revision und liest ausschließlich den tatsächlichen öffentlichen Object[]-Getter. Jedes Element muss PlayingNote sein. Materialisiert werden nur pitch() und velocity(); Reihenfolge und doppelte Tonhöhen bleiben erhalten. Kein setter, kein MIDI-Senden, keine Factory, keine Auswahländerung und kein Playback.

PlayingNotes bindet den registrierten Wert an den nächsten tatsächlichen Channel-Owner, dessen beobachtete channelId und exists, Root, Revisionen und Graph.context. Nach allen Gettern müssen Referenzen und Bindungen noch gleich sein; bei Wechsel oder Callback während des Reads STALE_TARGET. Unbeobachteter, fehlender, falscher oder verwaister Inhalt wird abgewiesen. scopeVerified=true bezeichnet diese geprüft beobachtete Bindung; atomic=false bleibt ausdrücklich erhalten.

NativeEvents nimmt registrierte PlayingNoteArrayValue-Pfade mit Suffix .playingNotes in Resync-Werte auf. Kein starres Trackfenster als vollständiges globales Inventar ausgegeben. EventProjector akzeptiert nur passende öffentliche Beobachtungen mit verifizierter Scope, Channel-ID, Kontext und den genauen Flags. Neue semantische Meldung track.playing_notes_changed enthält previous/actual und deren Revision. Erste Beobachtung ist Baseline ohne Änderungsmeldung; Projektwechsel setzt sie zurück. Revisionen werden je Alias geprüft, Trackwechsel verwechselt keine Owner. Cache und Ausgabe kopieren jede pitch/velocity-Paarliste unabhängig.

## Öffentliche API und Grenzen

Installiertes Bitwig 6.1/API25-JAR und lokales Javadoc geprüft. Channel.playingNotes liefert PlayingNoteArrayValue; ObjectArrayValue erweitert Value/Supplier und stellt Object[] get bereit; ObjectValueChangedCallback.valueChanged(Object) ist der tatsächliche Callback. PlayingNote bietet nur int pitch und int velocity. Anfangs vermutete Typen Note und PlayingNoteArrayValueChangedCallback existieren dort nicht; vor Implementierung mit den tatsächlichen Signaturen korrigiert.

Javadoc PlayingNote definiert hier keine MIDI-Wertebereiche oder Einheit. Deshalb unveränderte native Int32-Werte und im Node-Projektor Int32-Validierung; keine erfundene 0..127-Garantie oder Skalierung. Kein Kanal, Note-UUID, Start, Dauer oder MPE-Inhalt erfunden. pitchVelocityOnly=true, noteIdentityVerified=false, clipContentVerified=false. Arrayzustände können zusammengefasste Beobachtungen sein; keine vollständige Note-on/off-Kantenfolge. Spielen ist kein gespeicherter Clipinhalt und kein hörbarer Qualitätsnachweis.

## Werkzeuge und wichtige Befehle

Windows PowerShell, vorhandenes Node und offizielles MCP-SDK, JDK21, Gson, tatsächlicher installierter Bitwig-JAR und lokale API-Dokumentation. Build-MCP-Apps-Skill bereits angewandt. Keine neue Abhängigkeit oder Systeminstallation.

\`\`\`powershell
& '${b.directory}\\build.ps1'
& 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-playing-notes-candidate.ps1'
node 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-playing-notes-parity.mjs'
\`\`\`

Diese Befehle bauen und prüfen lokal, installieren nicht. Vorbereitung wurde bereits ausgeführt; prepare-playing-notes-candidate.mjs erzeugt bei erneutem Lauf einen neuen Ordner. Nicht unkontrolliert wiederholen. Schlussleser require frischen eigenen Prozessnachweis und führen nur vorhandene alte read-Tools aus. Historische Fehlerprobes sind datierte Belege, keine neue Abnahme.

## Tests und verifiziert

Vollbuild Exit0, ${b.nodeTests} Node-Tests und ${b.javaTestClasses.length} explizit ausgeführte Java-Testklassen. ${b.playingNotesJavaChecks} neue Java-Prüfungen: Observer/Interested/Revision, leere und doppelte Tonhöhen, Callback und Resync, readonly Capability, Kopierunabhängigkeit, public query/isNotePlaying, verspätete Erstbeobachtung, null/falsche Elemente, Getterfehler sowie Root-/Owner-/Revision-/Knotenwechsel während des Reads. Alle bisherigen MethodArguments-, Automation-, Increment-, Preflight-, SceneName-, LaterReadback- und CommandEvidence-Prüfungen erhalten.

Vier tatsächliche Java-Read-Receipts (leer, doppelte Tonhöhe, unready, stale) über acht echte lokale SDK-HTTP-Aufrufe mit Service-/Bridge-Mocks, stateful und stateless. Fehlerreceipt bleibt vollständig unter error.result; Adapter bewahrt top-level Code/Message und konservative UNKNOWN-Ausführungsinformation. Vier tatsächliche Java-ScopedEvents-Payloads über Node und einen echten lokalen SSE-Stream ergeben drei Änderungen mit 2/1/0 Noten. Das ist Java-Mock → Node → Loopback HTTP/SSE, keine Kandidat-NativeTCP-/Bitwig-Abnahme. Projektortests prüfen Typen, Scope, IDs, Kopien, Aliasrevisionen, Projektwechsel und native Int32-Grenzen.

Archiv ${b.archiveBytes} Byte, SHA256 ${b.archiveSha256}; Service, Build-ID und Ausschluss von Bitwig-/Testklassen unabhängig geprüft. SourceHash ${b.sourceFilesPlusLock} inklusive Lock und ${b.syntaxModules} Syntaxmodule passen zum Build. Buildlog SHA256 ${b.testLogSha256}; Javafixture SHA256 ${b.javaFixtureSha256}. Separate Paritätsprüfung PASS.

Aktuelle echte 16 SDK-Reads ${f.timestamp}: HTTP/Native weiterhin 91e6, eigener PID ${f.ownHttpPid} über CIM/Startzeit/Exe/Command/127.0.0.1:8875 bestätigt; Exec90423 lebt. New 1, Root ${f.verifiedReadValues['project.getRootTrackGroup.channelId']}, Transport gestoppt, acht Tracks und acht Scenes, Viewport 0, Tempo 140 BPM. Erste Tracklautstärke 0.5407418735600996, Parameter exists=true/hasAutomation=false; vier Transportflags false. Root an beiden Read-Enden gleich. Keine Restaurierung einer älteren 4-Track-/Tempo-Baseline; Ursache historischer Änderungen UNKNOWN. Prozessnachweis ist datiert und keine langfristige Daemon-Garantie.

## Fehlversuche und technische Entdeckungen

Erster Vollbuild: Java25 PASS und Node256/258 PASS. Zwei neue HTTP-Tests erwarteten fälschlich native solution auf der äußeren Fehlerantwort. Bestehender ReadService legt komplette native Antwort unter DomainError.details.result und Adapter error.result ab. Tests korrigiert: vollständige native Antwort dort strikt vergleichen, äußeren Code/Message sowie konservative UNKNOWN/no-autoretry-Darstellung separat prüfen. Produktionsadapter unverändert. Erster Fehlerlog erhalten; abschließender Vollbuild 258/258 PASS.

Vor dem Build musste der neue Event-Test seine Notenbaseline vor den bestehenden root-b-Wechsel setzen: danach wäre ein legitimes project.changed entstanden. Tatsächlicher Kandidat korrekt gebaut. Vorbereitungsskript anschließend an genau diese Reihenfolge angepasst, ohne Kandidat neu zu erzeugen oder zu verändern; alte 14 Eventfälle bleiben bestehen, Gesamttest deckt jetzt 15 ab.

## Nicht verifiziert und verbleibende Probleme

Neuer Kandidat nicht installiert oder in Bitwig geladen. Tatsächlicher neuer Callback, native PlayingNote-Elemente, Notenänderungen durch MIDI/Playback und semantische SSE-Meldungen am echten Host noch nicht bestätigt. Kein hörbarer Test, keine Clipidentität, keine vollständige Notenkantenfolge. Alte 91e6-Observerlücke bleibt live bestehen. Historische DryRun-Abnahme 8/11 INCOMPLETE und Scene-Auswahl []→[7] weiterhin getrennte Liveprobleme; alte Root-Recoveryskripte nicht wiederholen.

Voller Auftrag einschließlich EQ/Compressor/Clips/Routing/Hardware/Audio-/Langzeit- und API-Abdeckung bleibt offen. Alle 51 Abschnitte und 729 Punkte bleiben im Abschlussaudit erhalten; unbewiesen heißt nicht fehlend oder öffentlich verboten.

## Dokumentation und Second Brain

Diese separate Übergabe, SPEC, CURRENT_STATUS und FULL_GOAL_AUDIT aktualisiert. Root HANDOVER.md und eingefrorenes Vier-Dateien-Kopierpaket 3c36 unverändert; dessen vier Quellen/Ziele erneut gehasht. Vorheriger geschützter Vaultzugriff RX/EBADF, keine Schreibumgehung, Rechte- oder Defenderänderung. Wissenskopie nur lokal unter docs/second-brain-export-playing-notes/Bitwig API MCP Playing Notes.md vorbereitet; Hash identisch zur Projektübergabe. Tatsächliche Obsidian-Übernahme nicht verifiziert. Vorhandene manuelle Paketfrage nicht dupliziert und Paket nicht stillschweigend auf 8a25 geändert.

## TODO und nächster sinnvoller Schritt

Bereits angefragtes exakt eingefrorenes 3c36-Paket unabhängig rücklesen. Neuester gemeinsamer Kandidat 8a25 benötigt eigenen eindeutigen Installationsschritt und anschließenden HTTP-/Native-/Root-Abgleich. Vor jeder Lifecycleaktion tatsächlichen eigenen Prozess und Installationshash erneut prüfen. Danach neue Observer mit eigenen autorisierten temporären Kick/Bass-Tracks, frischer Baseline und IDs abnehmen und ausschließlich eigenes Testmaterial entfernen. Root-/Ownerwechsel auch am echten Host prüfen; keinen Erfolg aus einer bloßen MCP-Antwort ableiten. Weitere öffentliche Bindungs-, Query-Evidence- und Nullable-Lücken separat bearbeiten. Gesamtgoal ACTIVE.
`;
await writeFile(join(root,'docs/PLAYING_NOTES_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/PLAYING_NOTES_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/PLAYING_NOTES_API_SIGNATURES.txt'),api);
const staged=join(root,'docs/second-brain-export-playing-notes');await mkdir(staged,{recursive:true});const target=join(staged,'Bitwig API MCP Playing Notes.md');await writeFile(target,text);assert(sha(await readFile(target))===sha(text),'Wissenskopie abweichend');
const marker='<!-- playing-notes-candidate:start -->',end='<!-- playing-notes-candidate:end -->',note=`${marker}\nStand ${now}: jüngster gemeinsamer Kandidat ${b.buildId}; 258 Node-Tests / 19 Java-Klassen / 25 neue PlayingNotes-Prüfungen PASS. Öffentlicher Callback und pitch/velocity-Reads mit beobachteter Channel-/Root-Bindung; track.playing_notes_changed mit kopierten Baseline-/Deltaarrays. Keine Notenidentität oder Clipinhalte behauptet. 69 Schemas/Beschreibungen und 77 Beispiele unverändert, SourceHash101/Syntax84/Archiv/Parität PASS. Lokale Java-/HTTP-/SSE-Mocks sind keine Bitwig-Abnahme. Echte alte91e6-Observerlücke datiert reproduziert; Kandidat nicht installiert/livegeprüft. Aktuelle 16 SDK-Reads bestätigen New1/stopped/8Tracks/140BPM. Vier-Dateien-Paket3c36 unverändert, SecondBrain nur lokal vorbereitet. Details docs/PLAYING_NOTES_CANDIDATE_HANDOVER.md. Gesamtauftrag51Abschnitte/729Punkte ACTIVE.\n${end}`;
for(const file of ['SPEC.md','docs/CURRENT_STATUS.md']){let t=await readFile(join(root,file),'utf8');if(t.includes(marker)){const a=t.indexOf(marker),z=t.indexOf(end,a);assert(z>=0,'Offener Marker');t=t.slice(0,a)+note+t.slice(z+end.length);}else t+='\n\n'+note+'\n';await writeFile(join(root,file),t);}
const report={timestamp:now,status:'PLAYING_NOTES_CANDIDATE_DOCUMENTATION_STAGED_PASS',buildId:b.buildId,projectHandover:'docs/PLAYING_NOTES_CANDIDATE_HANDOVER.md',stagedSecondBrain:target,stagedSha256:sha(text),publicSignatureSha256:sha(api),baselineReproductionSha256:sha(await readFile(join(root,'docs/PLAYING_NOTES_BASELINE_REPRODUCTION.json'))),liveReadProbeSha256:sha(await readFile(join(root,'docs/PLAYING_NOTES_CURRENT_RUNTIME_READ_PROBE.json'))),vaultWriteVerified:false,frozenPackageChanged:false,candidateInstalled:false,liveCandidateVerified:false,goalComplete:false};await writeFile(join(root,'docs/PLAYING_NOTES_CANDIDATE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
