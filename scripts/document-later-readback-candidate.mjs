import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const build=await json(join(root,'docs/LATER_READBACK_CANDIDATE_BUILD_VERIFICATION.json')),prep=await json(join(root,'docs/LATER_READBACK_CANDIDATE_PREPARATION.json'));
if(build.status!=='LATER_READBACK_CANDIDATE_BUILD_PASS'||build.nodeTests!==227||build.javaTestClasses.length!==13||build.laterReadbackJavaChecks!==27||build.sourceFilesPlusLock!==89||build.candidateInstalled!==false||build.liveCandidateVerified!==false)throw Error('Readback-Buildnachweis passt nicht.');
const dir=build.directory,base=prep.baseDirectory;
for(const [p,h]of [[build.archive,build.archiveSha256],[build.testLog,build.testLogSha256],[build.javaFixtureFile,build.javaFixtureSha256]])if(sha(await readFile(p))!==h)throw Error('Archiv/Log/Fixture verändert.');
const changed=new Set(['extension/src/main/java/de/jextcy/bitwigmcp/Extension.java']),unchangedFiles=[],changedFiles=[];
async function walk(folder){for(const entry of await readdir(join(base,folder),{withFileTypes:true})){const p=folder+'/'+entry.name;if(entry.isDirectory())await walk(p);else{const raw=await readFile(join(dir,p));if(changed.has(p))changedFiles.push({path:p,sha256:sha(raw),kind:'adapted'});else{if(sha(raw)!==sha(await readFile(join(base,p))))throw Error('Basisdatei abweichend: '+p);unchangedFiles.push({path:p,sha256:sha(raw)});}}}}
for(const f of ['src','test','extension'])await walk(f);
for(const [from,to]of [['LaterReadback.java','extension/src/main/java/de/jextcy/bitwigmcp/LaterReadback.java'],['LaterReadbackTest.java','extension/src/test/java/de/jextcy/bitwigmcp/LaterReadbackTest.java']]){const raw=await readFile(join(dir,to));if(sha(raw)!==sha(await readFile(join(root,'drafts/later-readback',from))))throw Error('Draft-Parität falsch.');changedFiles.push({path:to,sha256:sha(raw),kind:'new'});}
changedFiles.push({path:'build.ps1',sha256:sha(await readFile(join(dir,'build.ps1'))),kind:'adapted'});
const {definitions}=await import(pathToFileURL(join(dir,'src/server.mjs'))),examples=[...(await readFile(join(dir,'docs/EXAMPLES.md'),'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));
if(definitions.length!==66||examples.length!==71)throw Error('Tool-/Beispielumfang falsch.');for(const e of examples){const d=definitions.find(d=>d.name===e.params.name);if(!d||!z.object(d.schema).safeParse(e.params.arguments).success)throw Error('Beispiel ungültig.');}
const original=await readFile('C:/Users/JeXTCy-Razer/.codex/attachments/9a841329-6a9e-4e11-bd08-cefce7c1ebf6/pasted-text-1.txt');if(sha(original)!==sha(await readFile(join(dir,'docs/ORIGINAL_TASK.txt'))))throw Error('Originalauftrag verändert.');
const report={timestamp:new Date().toISOString(),status:'LATER_READBACK_CANDIDATE_PARITY_PASS',buildId:build.buildId,baseBuildId:build.baseBuildId,unchangedFiles,changedFiles,originalAttachmentSha256:sha(original),tools:66,examples:71,examplesSchemaValidated:true,examplesLiveExecuted:false,candidateInstalled:false,liveCandidateVerified:false,goalComplete:false};
for(const p of [join(root,'docs/LATER_READBACK_CANDIDATE_PARITY_VERIFICATION.json'),join(dir,'docs/LATER_READBACK_CANDIDATE_PARITY_VERIFICATION.json')])await writeFile(p,JSON.stringify(report,null,2)+'\n');
const runtime=`Lesung ${build.timestamp}: HTTP ${build.httpBuildId}, Native ${build.nativeBuildId}; buildMatches=${build.buildMatches}, Projekt „${build.projectName}“, playing=${build.playing}, Pending native/HTTP=${build.nativePending}/${build.httpPending}.`;
const text=`# Zentraler Readback – gemeinsamer Kandidat

## Projekt / Datum / Ziel

Bitwig API MCP, ${report.timestamp}. Vollständiger Anhang51Abschnitte/729erfasste Punkte bleibt ACTIVE; Gesamtabschluss unbewiesen. Kandidat ${dir}; Build ${build.buildId}; Basis ${build.baseBuildId}.

## Ausgangszustand / Diagnose

Die zentralen Extension.set/invoke/setDirect-Receipts konnten bereits nach einem passenden späteren Wert Erfolg melden, ohne zwei getrennte Controller-Ticks zu verlangen. Der bestehende generische Kontext/Anker enthielt für viele Werte nur den Projektnamen, keinen ausdrücklichen Projekt-Root-/Revisionguard. Direkte Parametersetter hielten eine Mapreferenz, die nach Neubindung veraltet sein konnte. Generisches Invoke validierte tolerance teilweise erst nach API-Aufruf. Transport.restart besaß isPlaying als scheinbaren Zielnachweis, obwohl das nur Wiedergabe, keinen Neustart beweist.

## Umsetzung / Geänderte Dateien

LaterReadback erfasst vor Dispatch den tatsächlich gebundenen Root über project.getRootTrackGroup.channelId und dessen Observerrevision. Zwei passende Beobachtungen müssen in getrennten Pump-Ticks nach dem Ausgangstick erfolgen; gleicher Tick zählt nicht zweimal. Mismatch setzt die Folge auf0. Fristablauf nach0/1Pässen bleibt READBACK_MISMATCH/verified=false. Bekannte Ausführung bleibt erhalten. Root-ID-/Root-Revisions- oder beobachteter Targetscopeverlust wird als STALE_TARGET festgehalten, auch nach Rückkehr zum vorherigen Root. Ein nach dem zweiten Pass erneut falscher Wert bestätigt kein Ergebnis. Die vorhandenen4000ms-Fristen und Pending-Fehlerbehandlung bleiben erhalten.

Extension.set verwendet weiterhin tatsächliche öffentliche Value-Getter, bestehenden Kontext, Vorwert/CAS, passende neue Observerrevision sowie nötigen Displaynachweis. Extension.invoke behält die bestehende geprüfte Methoden-/Value-Beziehung und den bisherigen Targetanker, ergänzt zwei spätere Getterbeobachtungen und Rootguard. Toleranz/erwarteter Wert werden vor öffentlichem Aufruf konvertiert. Ohne vertrauenswürdige Beziehung bleibt der ausgeführte Aufruf unverifiziert. restart bleibt öffentlich ausführbar, aber isPlaying allein erzeugt keinen verified=true-Nachweis. Extension.setDirect verwendet zwei spätere Snapshots der vorhandenen öffentlichen Direct-Parameter-Observerwerte; diese sind keine erfundenen Direct-Parameter-Getter. Zusätzlich muss boundDirect weiterhin exakt dieselbe aktuell gebundene Mapreferenz enthalten. Kein Setter bei No-op; No-op benötigt dennoch zwei spätere Beobachtungen. DryRun unverändert ohne Setter/Pending.

Geändert: Extension.java, build.ps1; neu LaterReadback.java und LaterReadbackTest.java. Drafts liegen in drafts/later-readback. Übrige ${unchangedFiles.length}Basisdateien bytegleich, ${changedFiles.length}geändert/neu. Die übernommenen Dispatch-, Automations-, Capability-, Preset-, Browser-, Modulations-, Note-/Event-/Protokollfunktionen bleiben in diesem gemeinsamen Kandidaten enthalten.

## Werkzeuge / Befehle / Tests

PowerShell, Node, DragonwellJDK21, tatsächliches installiertes öffentliches BitwigAPI25-JAR, MCP SDK1.32.0. Vorbereitung: node scripts/prepare-later-readback-candidate.mjs. Build im Kandidaten: .\\build.ps1. Prüfung: .\\scripts\\verify-later-readback-candidate.ps1. Dokumentation: node scripts/document-later-readback-candidate.mjs.

Vollständiger Build exit0:227NodeTests,13Java-Testklassen,27neue LaterReadbackTest-Prüfungen, bisherige25CommandEvidence-Prüfungen und gesamte vorherige Regressionen PASS. Neue Tests führen echte Extension.execute/set/invoke/setDirect-Einstiegspunkte und deren Pendingcheck/Responsefunktionen aus; öffentliche Interface-Mocks statt Bitwig. Prüfen Dispatch-/gleicherTick, zwei spätere Ticks, Frist0/1Pass, Mismatch-Rücksetzung, No-op/DryRun, gleichnamiger Projektwechsel/Rückkehr/neue Rootrevision, fehlender Root vorSetter, echte Methoden-/Directsetterpfade, Toleranz vorMutation, restart-Verifikationsgrenze, veraltete Directmap, Displayrevision und Getterfehler mit bekanntem returned-Setter. Sechs dabei erzeugte native Ergebnisfixtures gespeichert; diese sechs neuen Fixtures wurden nicht separat durch HTTP oder einen echten Java-TCP-/Bitwig-Roundtrip abgenommen. Bestehende227NodeTests umfassen weiterhin vorhandene HTTP-MCP-Regressionen.

SourceHash89Dateien/Lock, Syntax74Module PASS;66Tools/71Beispiele aus tatsächlichen Definitionen erneut schema-geprüft, nicht live ausgeführt. Archiv ${build.archiveBytes}Byte, SHA256 ${build.archiveSha256}; öffentliche Extension-Service-/Build-/SDK-Einbettung geprüft; keine Bitwig-Implementierungs-/Testklassen. Originalauftrag SHA256 ${sha(original)} unverändert.

## Fehlgeschlagene Versuche

Buildversuch1: neuer Fixture ließ e.application ungebunden; Extension.execute wurde vor dem Setter abgefangen. Application-Mock mit demselben öffentlichen projectName-Value ergänzt. Versuch2: Getterfehlertest rief Pending noch im Dispatch-Tick auf, sodass korrekterweise noch kein Getter lief; Ergebnis war wartend/null. Test setzt jetzt den ersten späteren Pump-Tick, bevor er den Getterfehler erwartet. Produktionsguard und Assertions nicht abgeschwächt. logs/later-readback-candidate-build-attempt-1/2.log erhalten, abschließender kompletter Build separat PASS.

## Verifiziert / Nicht verifiziert / Grenzen

IMPLEMENTED/PACKAGED/LOCAL_TESTED und Sources/Archiv/Parität geprüft; nicht installiert, nicht live verifiziert. ${runtime} Veröffentlichte91e6-Source/Installation und Basis2a68 erhalten. Keine DAW-Mutation, kein Prozessneustart, keine Sicherheitsänderung.

Zwei spätere Beobachtungen und Rootguard beweisen nur die angegebene öffentliche Value-/Bindungsbeziehung. Sie beweisen nicht automatisch Geräteinhalt, kompletten Clip, Automation, sichtbare UI oder hörbares Audio. Bestehende vollständige Methodenbeziehungs-/Targetscope-/Display-/Readback-Matrix und sämtliche anderen spezialisierten Schreibpfade bleiben separat zu prüfen. Manche bestehende Kontexte enthalten Namen; Änderungen an solchen Metadaten können weiterhin konservativ unverifiziert bleiben. Keine nicht vorhandene stabile Device-/Clip-UUID oder vollständige moderne Pluginliste erfunden. Rootrevisionguard kann wiederholte Rootbeobachtung konservativ ablehnen. Audio/Last/Langzeit, originale Positions-/Scene-Auswahlbaseline, endgültige Abnahme des ganzen51Abschnitt-Auftrags offen.

## Probleme / TODO / Nächste Schritte

HTTP2d63/Native91e6 unterscheiden sich. Eigener Node262196-Neustart ausdrücklich autorisiert, automatische Prüfung wies Stop/Start mit blocked by policy ab; keine genauere Begründung, kein Neustart/Umgehen. Bereits angefragtes geschütztes manuelles91e6-Skript verlangt New1/stopped und konkrete Prozess-/Build-/Hash-/Pending-Guards. AktuellNew2; eigene Fixtures ausschließlichNew1. Diesen konkreten Guardpfad nicht durch neue Kandidateninstallation verändern. Nach Runtimeauflösung frischer Root-/Baselineabgleich und bestehende einmalige Scene-Fensterfixture, anschließend gezielte gemeinsame Kandidateninstallation und echte öffentliche Getter/Observer-Readbacks. Keine alte Mutation oder Recovery wiederholen. Gesamtziel ACTIVE.
`;
for(const p of [join(root,'docs/LATER_READBACK_CANDIDATE.md'),join(dir,'docs/LATER_READBACK_CANDIDATE.md'),join(dir,'HANDOVER.md')])await writeFile(p,text);
await writeFile(join(dir,'README.md'),'# Bitwig API MCP – zentraler Readback\n\nBuild '+build.buildId+':227NodeTests/13JavaKlassen/27neueChecks PASS. Nicht installiert/live verifiziert. Details HANDOVER.md. Originalauftrag bleibt vollständig verbindlich; andere kopierte Berichte sind datierte Basisstände.\n');
for(const file of ['HANDOVER.md','SPEC.md','docs/TEST_RESULTS.md']){let old=await readFile(join(root,file),'utf8');const start='<!-- later-readback-current:start -->',end='<!-- later-readback-current:end -->',a=old.indexOf(start);if(a>=0){const b=old.indexOf(end,a);if(b<0)throw Error('Readbackmarker beschädigt.');old=old.slice(0,a)+old.slice(b+end.length);}await writeFile(join(root,file),old.trimEnd()+'\n\n'+start+'\n'+text+'\n'+end+'\n');}
let handover=await readFile(join(root,'HANDOVER.md'),'utf8');const start='<!-- current-protocol-pointer:start -->',end='<!-- current-protocol-pointer:end -->',a=handover.indexOf(start),b=handover.indexOf(end,a);if(a<0||b<0)throw Error('Handoverpointer fehlt.');await writeFile(join(root,'HANDOVER.md'),handover.slice(0,a)+start+'\n'+runtime+' Neuester gemeinsamer Readback-Kandidat '+build.buildId.slice(0,12)+':227NodeTests/13JavaKlassen/27neueChecks. Details docs/LATER_READBACK_CANDIDATE.md.\n'+handover.slice(b));
const status='# Aktueller Prüfstand\n\n'+runtime+'\n\nGesamtauftrag51Abschnitte/729Punkte ACTIVE/offen. Neuester gemeinsamer Kandidat '+build.buildId+' unter '+dir+':227NodeTests/13JavaKlassen/27neueChecks,SourceHash89/Syntax74/Archiv/Parität PASS,66Tools/71Beispiele. Zentrale set/invoke/setDirect-Beobachtungen benötigen zwei getrennte spätere Controller-Ticks und stabilen Root/Revision-/Targetscope. Directmap muss aktuell gebunden bleiben; ungültige Invoke-Toleranz vorMutation; isPlaying bestätigt restart nicht. No-op ohneSetter, DryRun ohnePending. Echte Extension-/Pendingfunktionen mit Interface-Mocks geprüft; sechs nativeFixtures, kein neuerHTTP-/Bitwig-Roundtrip. Details [LATER_READBACK_CANDIDATE.md](LATER_READBACK_CANDIDATE.md).\n\nHTTP/Native unterscheiden sich; New2/stopped/Pending0. Geschützter manueller91e6-Neustart bereits angefragt, New1-Guard bleibt. Kandidat nicht in konkreten91e6-Pfad installieren. Keine DAW-/Prozess-/Sicherheitsänderung. Vollständige API-/Scope-/Readback-/Audio-/Last-/Langzeit-/Originalbaselineabnahme offen.\n';
for(const p of [join(root,'docs/CURRENT_STATUS.md'),join(dir,'docs/CURRENT_STATUS.md')])await writeFile(p,status);
console.log(JSON.stringify({status:report.status,buildId:build.buildId,unchanged:unchangedFiles.length,changed:changedFiles.length,tools:66,examples:71,installed:false,liveVerified:false}));
