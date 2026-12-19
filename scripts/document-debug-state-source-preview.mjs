import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const proofPath=join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_VERIFICATION.json'),proof=await json(proofPath);
assert.equal(proof.status,'DEBUG_STATE_SOURCE_PREVIEW_LOCAL_HTTP_SCOPE_PASS');assert.equal(proof.nodeTests,11);assert.equal(proof.nativeVerified,false);assert.equal(proof.fullGoalComplete,false);assert.equal(proof.bridgeMocked,true);
for(const e of proof.sources)assert.equal(sha(await readFile(join(root,e.path))),e.sha256);
for(const e of proof.protectedFiles)assert.equal(sha(await readFile(e.path)),e.sha256);
assert.equal(sha(await readFile(proof.testLog.path)),proof.testLog.sha256);
const timestamp=new Date().toISOString();
const handover=join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_HANDOVER.md'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Debug State Source Preview.md';
const note=`# Project
Bitwig API MCP – strukturierte Debug-Diagnose als isolierte HTTP-Sourcevorschau.

# Date
${timestamp}; Europe/Berlin.

# Goal
Vollständiger Neubauauftrag bleibt offen:51Abschnitte/729Punkte. Abschnitte4/36/45/47 verlangen ehrlichen Debug-/Cache-/Queue-/Versionsumfang.

# Starting State
Aktiv/installiert4a1265; eigener PID55220 unverändert, StartUTC2026-10-05T23:07:08.8947680Z. Geprüfter kumulativer79be29-Kandidat wartet auf ausdrückliche Freigabe zum Speichern/selbst Schließen von Bitwig und Austausch dieses eigenen HTTP-Prozesses. Aktuelle native Instanz beim Readback:${proof.afterHealth.extensionInstanceId}. Kein alter Musik-/Snapshotbeleg wird dadurch neu aktuell.

# Work Performed
Build-MCP-Apps-Skill, bestehende Backend-Architektur und SPEC vor Implementierung berücksichtigt. createDebugDiagnostics liest ausschließlich bestehende Metadaten. Allowlist begrenzt State/Event-/Inventurfehlerfelder, keine Payloads/Header/Session-IDs. Cache und Feed mit tatsächlichen Zählern; Serienqueue/Bridge-Responses/nativeQueue getrennt, keine erfundene Gesamtsumme. Debug-GET mit no-store. Neuinstanz/Disconnect invalidieren alte Ereignismetadaten. Vorschau aus unverändertem79be29 mit eigenem Sourcehash ${proof.previewBuildId}; eigener Startschutz verweigert echte Bridge vor TCP-/HTTP-Start. Keine Produktionseinbindung.

# Changed Files
SPEC.md (vorher docs/debug-state-spec-before.md gesichert); drafts/debug-state/debug-state.mjs; scripts/prepare-debug-state-preview.mjs; scripts/verify-debug-state-source-preview.mjs; test/debug-state-draft.test.mjs; test/debug-state-http-preview.test.mjs; separater Vorschauordner ${proof.previewDirectory}; Prüfbeleg/Log/Übergabe. Keine Änderung aktiver oder geprüfter Kandidatenquelle/Java/Archive/Manifeste.

# Tools Used
PowerShell, Node, SDK1.32, echtes lokales HTTP/StreamableHTTP, SHA256; simulierte native Brücke mit echtem Service/Projektor/Feed. Kein bezahlter Dienst, Tunnel oder Sicherheitssetting.

# Commands
    node --test test/debug-state-draft.test.mjs test/debug-state-http-preview.test.mjs
Vorbereitungs-/Verifikationsskripte sind beleggebundene Einmalläufe. Vor erneutem Lauf neue Ausgabe wählen bzw. bestehende Belege sichern; keine historischen Dateien blind überschreiben.

# Tests Performed
7Unit+4HTTP-Integrationstests bestanden;38Module Syntax geprüft. Tatsächlicher Cache/Inventurfehlerstatus, Queue während laufender Serialoperation,0 zusätzliche native Debug-Aufrufe, erlaubte Ereignismetadata ohne Payload, Disconnect/Neuinstanz, offlineNulls, echter Host/Origin/Token-Schutz, tatsächliche72Tools-/2Resources-/Schemas-/Capabilities-Parität und eigene SDK-SessionDELETEs. Eigene Ports nach Schließen neu gebunden; Debug-/Feed-Listener entfernt. Bestehender Raw-SSE-Listener bleibt an Test-EventEmitter (vorhandenes Serververhalten).

# Verified Working
Nur dieser lokale Source-/HTTP-Umfang. ${proof.protectedFiles.length} aktive/Kandidaten-/Installationsdateien vor/nachher hashgleich, beide vollständigen Releasequellprüfungen bestanden; tatsächlicher Health-Build/Instanz/Verbindung/Queue vor/nachher identisch.72Schemas/90Kandidatenbeispiele erhalten. Kein DAW-Write.

# Not Verified
Native Installation/Abnahme dieser Debug-Erweiterung, ausgewähltesDevice und Cachefrische bleiben unbestätigt. Keine vollständige Projekt-/Routing-/Plugininventur, Audio- oder volle Abschnittsabnahme. nativeVerified=false und fullGoalComplete=false.

# Problems
Ausstehende Installationsfreigabe für79be29; kein automatischer Wechsel. lastInventoryAt bezeichnet im bestehenden Feed Versuch oder Erfolg, deshalb letzte erfolgreiche Zeit=null. ALL_CHANNELS.itemCount kann Master enthalten und wird nicht als reguläre Trackzahl umgedeutet.

# Failed Attempts
Erster Integrationslauf9/11: Fixture prüfte Serialpending vor abschließender finally-Microtask; NodeFetch setzte den fremden Host nicht wie verlangt. Fixture wartet tatsächliches Queue-Ende ab und verwendet echten node:http-Hostheader. Keine Produktionsänderung zur Anpassung an fehlerhafte Tests. Zwei zusätzliche native Device-Ereignistypen anhand Javaquelle in feste Allowlist aufgenommen; frühere vorbereitete Vorschauauswahl gesichert.

# Technical Discoveries
TCP/HTTP-Verbindung und letzte Inventurzeit beweisen keine Instanzbindung/Aktualität des gesamten Cache. Gebundener interner Device-Cursor ist keine echte UI-Auswahl. Unterstützte SDK-Protokolle sind keine Aushandlung einer Debug-GET-Sitzung; negotiatedProtocolVersion=null. Getter-Diagnose löst keinen Refresh aus.

# Limitations
Bridge/nativeController sind hier simuliert. Stateframe-Felder bleiben streng validiert; fehlende Zähler null. Native State und Cache bleiben unterschiedliche Evidenzumfänge. Vorhandener Raw-SSE-Testlistener ist separat von den zwei entfernten Diagnose-/Feedlisteners.

# TODO
Später kleinste Produktionsintegration der geprüften Module, no-store-Route und close-Hooks in einen neuen Kandidaten. Vorschau-Bridge-Sperre ausschließlich als Testschutz behandeln. Dann vollständige lokale Checks und echte Bitwig-Readbacks nach freigegebenem Wechsel. Gesamtauftrag und native79be29-Abnahme bleiben offen.

# Recommended Next Steps
Ausstehende explizite79be29-Installationsfreigabe behandeln; keinen aktiven55220 beenden und keine Bitwig-Arbeit schließen. Währenddessen unabhängige offene Anforderungen weiter bearbeiten. Neue native IDs frisch lesen, alte geschlossene Journale nicht wiederverwenden.
`;
const artifacts=[];for(const path of [handover,vault]){await writeFile(path,note,{flag:'wx'});const b=await readFile(path);assert.equal(b.toString('utf8'),note);artifacts.push({path,sha256:sha(b),bytes:b.length});}
const record={timestamp,status:'DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION_READBACK_PASS',proofPath,proofSha256:sha(await readFile(proofPath)),writerSha256:sha(await readFile(join(root,'scripts/document-debug-state-source-preview.mjs'))),artifacts,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/DEBUG_STATE_SOURCE_PREVIEW_DOCUMENTATION.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:record.status,documents:artifacts.length,nativeVerified:false}));
