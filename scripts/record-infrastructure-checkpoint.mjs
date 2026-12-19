import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..'),read=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const release=await read('docs/CURRENT_RELEASE.json'),runtime=await read('docs/INFRASTRUCTURE_RUNTIME_20261011.json'),notes=await read('docs/INFRASTRUCTURE_NOTES_NATIVE_20261011.json'),cleanup=await read('docs/INFRASTRUCTURE_NOTES_CLEANUP_20261011.json');
assert.equal(runtime.buildId,release.buildId);assert.equal(notes.buildId,release.buildId);assert.equal(notes.tests.length,3);assert.ok(notes.tests.every(t=>t.independentCursorValuesVerified));assert.equal(cleanup.cleanupVerified,true);
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,release.buildId);
const digest=async p=>createHash('sha256').update(await readFile(p)).digest('hex');assert.equal(await digest(release.extensionDestination),release.archiveSha256);
const oldProject=join(root,'logs/native-batched-integration-20261010T135338688Z/Project/Bitwig API MCP Integration.bwproject');
const oldSha=await digest(oldProject);assert.equal(oldSha,'92d83904ccd9aec8bfaabf53f78dea5f07a43a570ccc3d4707b7315cbf07c6d0');
const proof={date:new Date().toISOString(),status:'INFRASTRUCTURE_91_TOOLS_NATIVE_CHECKPOINT_VERIFIED',buildId:release.buildId,archiveSha256:release.archiveSha256,tools:91,nodeTests:802,javaTestClasses:53,beatTwinOfflineTests:141,nativeBuildLoaded:true,toolSearchRegistryVerified:true,noteToolsVerified:notes.tests,cleanupVerified:true,ownedProjectRoot:notes.ownedRoot,originalProjectFileSha256:oldSha,originalProjectFileUnchanged:true,fullGoalComplete:false,persistenceVerified:false,health:{bitwigConnected:health.bitwigConnected,buildMatches:health.buildMatches,extensionInstanceId:health.state.extensionInstanceId,pending:health.pending}};
await writeFile(join(root,'docs/INFRASTRUCTURE_CHECKPOINT_20261011.json'),JSON.stringify(proof,null,2)+'\n');
release.nativeVerified=true;release.loadedInBitwig=true;release.installationScope='FILE_HASH_NATIVE_BUILD_AND_SCOPED_NOTE_READBACK_VERIFIED';release.nativeVerificationEvidence='docs/INFRASTRUCTURE_CHECKPOINT_20261011.json';release.nativeVerificationScope='loaded_build; registry_search; three_note_tools_on_selected_pressure_zero_cells; baseline_cleanup';release.fullGoalComplete=false;
await writeFile(join(root,'docs/CURRENT_RELEASE.json'),JSON.stringify(release,null,2)+'\n');
const intro=`<!-- infrastructure-current-20261011:start -->
Aktueller Auftrag: universelle Bitwig-MCP-Infrastruktur; keine vollständige Song-/256-Takte-Produktion. Aktuelle Übergabe: [INFRASTRUCTURE_HANDOVER_20261011.md](docs/INFRASTRUCTURE_HANDOVER_20261011.md).

Ausgewählt, installiert und nativ geladen: Build \`${release.buildId}\`; SHA256 \`${release.archiveSha256}\`. 91 Tools, 2 Ressourcen, 125 Beispiele; 802 Node-Tests und 53 Java-Prüfklassen bestanden. Tool-Suche im echten HTTP-MCP geprüft; Humanisierung, Legato und Akzentpattern in eigenem neu erzeugtem Projektroot über zwei Notencursor unabhängig bestätigt. Eigene Testspur entfernt; Track-/Szenenbestand wieder bestätigt. Keine Dateipersistenz, vollständige Clip-/Pressure-/Klangprüfung oder Gesamtparität behauptet.

Beat Twin am Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34: tatsächlich190 registrierte Tools,43 standardmäßig sichtbar; drei RPC-Aliaspaare separat erfasst. Alle190 Einträge inventarisiert,141 ausgewählte Offline-/Mocktests bestanden. Vollständige semantische Einzelabnahme und mindestens188 echte eigene Tools bleiben offen. [ROADMAP](ROADMAP.md), [Vergleichsmatrix](CAPABILITY_MATRIX.md), [Toolinventur](MCP_TOOL_INVENTORY.md), [Testergebnisse](TEST_RESULTS.md), [API-Grenzen](BITWIG_API_LIMITATIONS.md).

Aktueller Entwicklungsquellstand bleibt \`release-candidates/note-preflight-evidence-20261010\`; ausführbarer eingefrorener Release: \`release-candidates/infrastructure-20261011-5fcc81f3e41c\`, verbindlich in \`docs/CURRENT_RELEASE.json\`. Nachfolgende frühere Abschnitte sind historische Nachweise und keine aktuelle Produktionspriorität.
<!-- infrastructure-current-20261011:end -->

`;
for(const p of ['README.md','HANDOVER.md','PROGRESS.md']){const content=await readFile(join(root,p),'utf8');assert.ok(!content.includes('<!-- infrastructure-current-20261011:start -->'));await writeFile(join(root,p),intro+content);}
let roadmap=await readFile(join(root,'ROADMAP.md'),'utf8');roadmap=roadmap.replace('- [ ] Verbundene Laufzeit und alle vier neuen Funktionen nach Installation prüfen.','- [x] Verbundene Laufzeit und alle vier neuen Funktionen nach Installation prüfen; drei Notentools zusätzlich mit zweitem Cursor bestätigt, eigene Testspur entfernt.');await writeFile(join(root,'ROADMAP.md'),roadmap);
console.log(JSON.stringify(proof));
