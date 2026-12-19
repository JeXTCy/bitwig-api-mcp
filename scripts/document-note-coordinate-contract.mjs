import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const r=await json(join(root,'docs/NOTE_COORDINATE_CONTRACT_AUDIT.json'));assert.equal(r.officialDocumentationFiles.length,7);assert.equal(r.allDeclaredMethods.length,123);assert.equal(r.selectedContracts.length,8);assert.equal(r.nativeAbsoluteCoordinatesVerified,false);
const note=`# Project
Bitwig API MCP – öffentlicher Notenzeitvertrag

# Date
${r.timestamp}

# Goal
Offene absolute Clipposition aus Anhang20/48 klären, ohne lokale Rasterkoordinaten als globale Notenzeit auszugeben. Vollständigen51Abschnitt-Auftrag erhalten.

# Starting State
Aktiv4a1265 inNew1/dd3; jüngsteSnapshotteilabnahme30SDK-Reads plusseparaterConnectorread mit0Writes PASS. Kumulativerbed8/Matrixkandidat bereit, noch nichtinstalliert. Ausdrückliche55220/bed8-Wechselfreigabe fehlt weiterhin; vorherigePIDs-/Buildfreigaben nichtübertragen.

# Work Performed
Sieben installierte offizielle Javadocs einschließlich Cursor-/Pinnable-/ObjectProxy-Vererbung vollständig nach deklarierten Methodendetails erfasst:123Deklarationen und achtkonkreteVerträge. ExakteDateihashes imJSON, dreiCandidate-Quellhashes undAktiv-/Kandidatenarchivhash geprüft. Keine Produktionsquelle oder vorbereiteterKandidat verändert.

# Changed Files
SPEC.md mit gesicherterVorversion, scripts/audit-note-coordinate-contract.mjs, document-note-coordinate-contract.mjs, docs/NOTE_COORDINATE_CONTRACT_AUDIT.json und dieseÜbergabe. AktualisierteAuditverweise, lokaleDokumentation undSecondBrain. KeinExtension-/HTTPwechsel.

# Tools Used
InstallierteoffizielleDeveloperResources/API25, Node/SHA256, vorhandene gepinntebed8-Quellen. PrimärerOnline-Einstieg https://github.com/bitwig/bitwig-extensions#readme verweist auflokaleDeveloperResources; keineCommunityquellen alsVertragsbeweis.

# Commands
~~~powershell
node scripts/audit-note-coordinate-contract.mjs
~~~
Tatsächlichausgeführt. Berichtexklusivmitwx; abgeschlossenenLauf nichtblind überschreiben. ErneuteAnalyse nachVersionswechsel unterneuemBelegpfad.

# Tests Performed
Clip/CursorClip/PinnableCursorClip/PinnableCursor/Cursor/NoteStep/ObjectProxy:Methodendetails mitSummarynamen verglichen, siebenDokumentbytes gepinnt. scrollToStep/setStepSize/canScrollStepsBackwards/playingStep/getStep/x/y/duration einzeln erfasst. AktuelleKandidatenmetadata absoluteStepOffset=null,absoluteCoordinatesVerified=false,stepBeatsObserved=false nachgelesen. AktiveExtension undKandidatenarchivhash unverändert.

# Verified Working
VerfügbareöffentlicheNavigation undNoteStep-Zeitkoordinate sind dokumentiert. scrollToStep versprichtSichtbarkeit, nichteinen rücklesbaren numerischenRasteroffset. x beschreibtZeitposition einesSteps, definiertdortaberkeineGlobalkoordinaten-/Offsetumrechnung. Kein zugehörigerbenannterStepSizegetter inClip. Cursor-/Pininterfaces liefernhierkeinen bestätigten absolutenRasterursprung. DieserBefund bleibtVertragsanalyse,keinNative-Notenbeweis.

# Not Verified
AbsoluteClipzeit, tatsächlicheStepSize oderein alternativesvollständigbelegtesAPI-Verfahren, das absoluteNotenposition rekonstruierenkann. KeineAbleitung ganzerNotenzeitfunktion alsunsupported_by_bitwig_api ausfehlendembenanntemGetter. AuchcanScrollStepsBackwards=false belegtimvorliegendenDokutextkeinenbestimmtennumerischenOffset. Neuerbed8 weiterhinnichtnativgeprüft.

# Problems
Gesamtabnahme benötigt alsnächstenRuntime-Schritt genauvorbereitetenbed8 mitentsprechendemHTTP. FehlendeexpliziteFreigabe undgeöffnetesBitwig verhindern sicherenWechsel. LokaleQuellen-/Archiv-/Vertrags-/Snapshotvorbereitungistabgeschlossen; wiederholtehistorischeReads sindkeinErsatz fürneueBuild-/Instanzabnahme.

# Failed Attempts
ErsterJavadoclauf nahm fälschlichfürjedesInterfaceeigeneMethodendetailsan undwiesPinnableCursorClip ab. DasInterface erbtseineMethoden. NachvollständigerVererbungsinventur dürfenInterfaces ohneeigeneDeklarationen leerbleiben; sämtlicheMethodenreferenzen müssenweiterzuSummarynamenpassen. Danach123Deklarationen/siebenDocsPASS. KeinRuntimeeingriff beimFehler.

# Technical Discoveries
DokumentiertesSetter-/Navigationseffektziel istvon beobachtetemIstwert getrennt. Sichtbarkeit, PlayingStep undBoundaryflags liefernkeine dokumentierteabsoluteOffsetgleichung. NoteGridScopes behandelt deshalbangeforderteStepSize undunbekannten tatsächlichenOffset getrennt. DieseGrenze nicht durchoptimistischeNullannahmeüberschreiben.

# Limitations
StatischeAPI25-Vertragsanalyse, keineGültigkeitsgarantie fürkünftigeBitwigversionen. KeinBeweis, dassabsoluterStart durchandereöffentlicheAPI-Kombinationen unmöglichist. Alle übrigenzugänglichenNoten-/Expression-/Clipfunktionen bleibenihren vorhandenenImplementierungs-/Belegscopeszugeordnet.

# TODO
MenschlicheAntwort auf bereitsgestellte konkretebed8/55220-Frage abwarten;Arbeitgesichert/Bitwigselbstgeschlossen undWechselautorisiert bestätigenlassen. Plan neuprüfen, installieren/eigenenHTTP umstellen, tatsächlichenBuild/Instanz/Root nachlesen. Dann48-Musik-/Notenzeit-/Event-/Cache-/API-/Smoke-Abnahme fortsetzen; unbekannte absoluteNotenzeit nichtalsSuccessmelden. Keine bereitsgelöschtenFixtureIDs wiederverwenden.

# Recommended Next Steps
Kein weitererInstaller-/Server-/DAWeingriff ohneausstehendeAntwort. Zielnichtabgeschlossen. NachFreigabe anCUMULATIVE_PROMOTION_PLAN.json undaktuellerSnapshotübergabeanknüpfen; aktuellerbed8-Kandidatbleibtunverändert.
`;
const backup=join(root,'docs/note-coordinate-contract-backups',randomUUID());await mkdir(backup,{recursive:true});const before=join(backup,'HANDOVER-before.md');await copyFile(join(root,'HANDOVER.md'),before);
const artifacts=[];for(const p of [join(root,'docs/NOTE_COORDINATE_CONTRACT_HANDOVER.md'),join(root,'HANDOVER.md'),'C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Note Coordinate Contract.md']){await writeFile(p,note);assert.equal(sha(await readFile(p)),sha(note));artifacts.push({path:p,sha256:sha(note)});}
await writeFile(join(root,'docs/NOTE_COORDINATE_CONTRACT_DOCUMENTATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'NOTE_COORDINATE_CONTRACT_HANDOVER_VAULT_HASH_VERIFIED',artifacts,rootHandoverBackup:{path:before,sha256:sha(await readFile(before))},absoluteCoordinatesVerified:false,fullGoalComplete:false},null,2)+'\n');console.log(JSON.stringify({status:'NOTE_COORDINATE_CONTRACT_HANDOVER_VAULT_HASH_VERIFIED',copies:3}));
