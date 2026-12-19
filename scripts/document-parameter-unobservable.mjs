import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/PARAMETER_UNOBSERVABLE_VERIFICATION.json'));
if(proof.status!=='PARAMETER_UNOBSERVABLE_LOCAL_PASS'||proof.javaChecks!==52||proof.sdkHttpReceiptRoundtrips!==42||proof.sdkHttpSchemaRejections!==6)throw Error('Beweisumfang falsch');
const api='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api/Parameter.html',raw=await readFile(api);
const signatures=execFileSync('C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/javap.exe',['-classpath','C:/Program Files/Bitwig Studio/bin/bitwig.jar','com.bitwig.extension.controller.api.Parameter'],{encoding:'utf8'});
for(const method of proof.methods)if(!signatures.includes(' '+method+'(')||!raw.toString().includes('id="'+method+'('))throw Error('Primärsignatur fehlt');
const primary={timestamp:new Date().toISOString(),status:'PARAMETER_PUBLIC_FEEDBACK_SCOPE_CHECKED',apiVersion:25,source:{path:api,sha256:sha(raw),bytes:raw.length},signatures,methods:proof.methods,feedbackGetterFoundOnPublicParameterInterface:false,interpretation:'touch signals automation recording; setIndication controls mapped visual indication; setLabel labels a mapped hardware parameter. Parameter.name and normalized value are not documented feedback for these flags/label. Absence statement covers this public interface only, not every host/UI mechanism.',liveVerified:false};
await writeFile(join(root,'docs/PARAMETER_UNOBSERVABLE_API_EVIDENCE.json'),JSON.stringify(primary,null,2)+'\n');
const text=`# Project
Bitwig API MCP – öffentlicher Parameteraufruf ohne passenden Rücklesegetter

# Date
${proof.timestamp}

# Goal
Vollständigen übernommenen Bitwig-Auftrag weiter bearbeiten und vorhandene generische Parameterfunktionen auf falsche Erfolgsbelege prüfen.

# Starting State
Kumulativer Kandidat ${proof.buildId}, 71 Tools, 86 schema-geprüfte Beispielaufrufe. Reset-Abschlussprüfung RESET_FINAL_LOCAL_READBACK_PASS. Bitwig und eigener HTTP-Server in POST_RESET_RUNTIME_INVENTORY.json abwesend; Ursache unbekannt. Neuer Kandidat nicht installiert. Bestehender Originalserver und eingefrorenes Vier-Dateien-Paket unverändert.

# Work Performed
Installierte API25-Javadoc und echtes öffentliches Parameter-Interface für touch(boolean), setIndication(boolean), setLabel(String) geprüft. Alle drei Funktionen sind schon über bitwig_api_invoke erreichbar; keine neue Tool- oder Produktionsimplementierung erforderlich. Tests verwenden die tatsächlich gepackte Extension.execute aus dem hashgeprüften Archiv. Öffentliche Interface-Mocks zählen Eintritt und Argumente. Passender normalisierter Volume-Wert ist ausdrücklich kein Beleg für Touch-, Indikations- oder Hardwarelabel-Zustand.

# Changed Files
Neue checks/ParameterUnobservableTest.java, scripts/check-parameter-unobservable.ps1, scripts/check-parameter-unobservable-http.mjs, scripts/document-parameter-unobservable.mjs; neue docs/PARAMETER_UNOBSERVABLE_* und logs/parameter-unobservable-check.log. Zuvor scripts/verify-reset-final.mjs und docs/RESET_FINAL_VERIFICATION.json ergänzt. Keine Produktionsdatei oder Archivänderung für diese zusätzliche Prüfung.

# Tools Used
Bereits angewendeter Bitwig Control Surface API Skill; installierte primäre API25-Javadoc/JAR; JDK21 javac/javap; PowerShell; Node; tatsächlicher MCP-SDK-HTTP-Transport mit Bridge-Mocks. Keine Subagenten oder Bitwig-Mutationen.

# Commands
Im Projektroot: .\\scripts\\check-parameter-unobservable.ps1 *> logs\\parameter-unobservable-check.log; node scripts/check-parameter-unobservable-http.mjs; node scripts/document-parameter-unobservable.mjs. Reset-Abschluss: node scripts/verify-reset-final.mjs. Die zusätzlichen Testlistener binden kurzzeitig an freie Loopbackports und werden geschlossen.

# Tests Performed
52 Java-Assertions, 21 native Receipts, 42 tatsächliche SDK-HTTP-Roundtrips in stateful und stateless, 6 zusätzliche HTTP-Schemaablehnungen vor Bridge-Dispatch. Pro Methode: passender unverbundener Value, fehlender Readback, DryRun, fehlende Bestätigung, falscher Argumenttyp, alter Kontext, Exception nach Methodeneintritt. Native Vorbedingungsprüfungen erfolgen im Java-Test; HTTP empfängt entsprechende vorgefertigte native Receipts mit gültigem Tool-Schema. Die native confirm=false-Fixture wird dabei mit confirm=true gesendet, damit die Receipt-Erhaltung unabhängig geprüft werden kann; daraus keinen echten durchgehenden HTTP→Java-Test ableiten.

# Verified Working
Vorhandener generischer API-Aufruf kehrt einmal zurück und meldet success=false/verified=false/COMMAND_EXECUTED ohne erfundenen Feedbackbeweis. DryRun und Vorbedingungsfehler führen keinen Methodenaufruf aus. Exception nach Eintritt bewahrt executed=null/EXECUTION_UNKNOWN. SDK-HTTP erhält diese Angaben. Archiv-SHA256 ${proof.archiveSha256} vor/nach Prüfung unverändert. Lokale Regressionen sind keine Bitwig-Abnahme.

# Not Verified
Tatsächlicher Touch-/Indikations-/Hardwarelabelzustand in Bitwig, Automationseffekt, UI und Klang. Reale vollständige EQ-/Compressor-/Clip-Abnahme, neuer Kandidatenstart und gesamter 51-Abschnitt-Auftrag bleiben offen.

# Problems
Keine erreichbare Bitwig-Runtime; bereits angefragte Projektwahl weiterhin offen. Regulärer PowerShell-Copy-Item für diese neue Obsidian-Notiz hat trotz vorheriger Schreibblockade funktioniert. Keine ACL-/Defenderänderung und kein alternativer Writer. Aktueller persistenter Zielhash und Kopierstatus stehen in PARAMETER_FEEDBACK_VAULT_READBACK.json; bestehendes eingefrorenes Vier-Dateien-Paket bleibt separat.

# Failed Attempts
Keine fehlgeschlagene neue Regression. Frühere Toolaufrufe antworteten minutenlang nicht; ursprüngliche Handles schließlich abgeschlossen, Ursache unbekannt. Kein Neustart oder erneute Mutation ausgelöst.

# Technical Discoveries
touch meldet Berührung für Automation Recording. setIndication steuert visuelle Mappingmarkierung. setLabel setzt Hardware-Mappinglabel und ist nicht Parameter.name(). Im geprüften öffentlichen Parameter-Interface kein jeweiliger Feedbackgetter. Das begrenzt die Verifikation, nicht die Existenz oder Ausführbarkeit der Methode. Ein allgemeines API-Verbot wurde nicht daraus abgeleitet.

# Limitations
Mock-Eintritt/Rückkehr bestätigt ausschließlich getesteten Java-Code. Kein tatsächlicher UI-Zustand, keine stabile Parameteridentität, kein Automation-/Klang-/Gesamtprojektbeweis. Aktueller generischer invoke schützt Kontext und explizite preconditions; eine allumfassende Touch-/Automation-Spezialsteuerung ist damit nicht implementiert.

# TODO
Nach geklärter Runtime frische Projekt-/Root-/Build-/Instanzbaseline lesen, kumulativen Kandidaten abgestimmt installieren und tatsächliche Readbacks durchführen. Touch-Tests können Automation schreiben und benötigen passenden klar begrenzten Fixture-Scope. Offene API- und Langzeitbereiche weiter separat bearbeiten.

# Recommended Next Steps
Offene Projektwahl beantworten und kompatible echte Runtime herstellen. Anschließend einmalige Live-Abnahme mit frischen Vorwerten, unabhängigem Readback und gezielter Restaurierung. Keinen alten Recovery-Aufruf wiederholen. Gesamtziel weiterhin nicht abgeschlossen.
`;
const exportDir=join(root,'docs/second-brain-export-parameter-feedback');await mkdir(exportDir,{recursive:true});
const paths=[join(root,'docs/PARAMETER_UNOBSERVABLE_HANDOVER.md'),join(exportDir,'Bitwig API MCP Parameter Feedback.md')];
for(const p of paths)await writeFile(p,text);
const vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Parameter Feedback.md';
const vaultHash=await readFile(vaultPath).then(sha).catch(e=>{if(e.code==='ENOENT'||e.code==='EACCES'||e.code==='EPERM')return null;throw e;});
const vaultWritten=vaultHash===sha(Buffer.from(text));
await writeFile(join(root,'docs/PARAMETER_UNOBSERVABLE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:vaultWritten?'PARAMETER_FEEDBACK_HANDOVER_VAULT_VERIFIED':'PARAMETER_FEEDBACK_HANDOVER_STAGED_NOT_APPLIED',buildId:proof.buildId,artifacts:paths.map(path=>({path,sha256:sha(Buffer.from(text))})),vaultWritten,vaultPath,vaultHash},null,2)+'\n');
console.log(vaultWritten?'PARAMETER_FEEDBACK_DOCUMENTATION_VAULT_VERIFIED':'PARAMETER_FEEDBACK_DOCUMENTATION_STAGED');
