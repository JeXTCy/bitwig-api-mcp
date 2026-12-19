import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'), sha=b=>createHash('sha256').update(b).digest('hex');
const parent=JSON.parse(await readFile(join(root,'docs/NATIVE_PRIMARY_COLOR_PROGRESS_20261014.json'),'utf8'));
const marker='selection-primary-readback-current-20261014';
const lead=`## Aktueller Auswahl-Reader-Meilenstein – 2026-10-14

Die Fortsetzung nach Kontingent-Reset wurde vollständig übernommen; Original20, Ergänzungen0–7 und Native-Priorität8 bleiben aktiv. Gegenüber dem Anhang ist die Reparatur jetzt implementiert, aber noch nicht vollständig gebaut oder nativ geladen. Installiert bleibt BBC bbc4293ab616375e857b6b18e0c0690dbd4d796b5dc6dabf66ea8caf98f927d8, Archiv e9e359e79d3376faa9317dcf48207d6c0c23939690e4605c4bd48ccc6b943d0c.

SelectionWindow erhält einen expliziten stableGetters-Modus ausschließlich für selectedTrack.exists/channelId. Echte positive Initialcallbacks, unveränderte Getter-/Callbackwerte und Receiver, Root-/ABA-Prüfungen und zwei spätere gleiche Frames sind erforderlich. Editor-/Mixerflags bleiben reine echte Callbackbelege. Der bisherige strenge Callbackmodus bleibt erhalten. Fehler benennen jetzt den konkreten Pfad und tatsächliche Epochen/Revisionen. Das alte native Receipt enthält diese Detailinformation nicht; seine genaue Fehlerstelle darf nicht rückwirkend behauptet werden.

Bekannte reine Readerfehler werden nur über vollständige eigene Bridge-Receipts als bekannte Sequenzfehler weitergegeben. Die äußere vollständige bekannte Lesesequenz kann executed=true tragen; das bedeutet keine Auswahlmutation. Fehlende/unvollständige Belege und echte Getter-Unknowns bleiben UNKNOWN. Historische Unknowns bleiben unverändert.

Gezielte Regression bestätigt: SelectionPrimaryReadbackTest 57 Prüfungen; SelectionWindowTest 400 Prüfungen/69 bisherige Receipts; MasterWindowTest 177 Prüfungen; 48 HTTP-/SDK-Tests (44 neue Fälle und vier bestehende). Dies sind Java-/Proxytests, keine nativen Erfolge. Vollständiger DEV-Build steht als nächstes an. Es gibt weiterhin 191 öffentliche Tools; keine öffentliche Toolvertragsänderung ist beabsichtigt.

Native Evidenz bleibt beim alten BBC-Durchlauf: 21 Aktionen/fünf Tools, vier Teil-PASS_NATIVE, ein UNKNOWN_PARTIAL_EFFECT, 186 NOT_TESTED. Exaktes Rot ist für diesen Teilumfang bestätigt; publicRgb255 bleibt offen. Keine neue Auswahlmutation, kein MIDI-Clip, kein Notenwrite, kein Instrument. NoteBinding select→show muss vor Notenwrites separat abgesichert werden.

Backup vor Änderungen: builds/selection-primary-baseline-bbc4293ab616-20261014 mit 3280 DEV-Dateien und elf Root-Markdown-Dateien. Haupt-TEST gespeichert: a531678b5d3054cdf37188b12622ef6ffafa49b7760a94c58a80eed4c82b0538 (29636 Bytes). Der eigene jüngste Startup-Tab New 1 muss vor Reload unter eindeutigem TEST-Namen gesichert werden. Geschützte Nutzerprojekte, Stable93, Frozen151 und Fremdextensions bleiben ausgeschlossen.

Resume-Next-Step: vollständigen DEV-Build mit Quelle-/Archiv-/SDK-Verifikation abschließen; danach eigenen Startup-Tab sichern, kontrolliert neue Extension laden und zuerst ausschließlich Auswahl lesen. Bei bekanntem weiterhin blockiertem Reader genaue Fehlerstelle dokumentieren und unabhängige sichere Gruppen prüfen; bei echtem Unknown sofort RPC-Stopp.

Second Brain: Vault bleibt nach dokumentierter automatischer Ablehnung blocked by policy read-only. Vier Markdown-Dateien lokal vorbereitet; secondBrainSynced=false. fullGoalComplete=false; nativeVerified=false für diese Reparatur.
`;
const block='<!-- '+marker+':start -->\n'+lead+'<!-- '+marker+':end -->\n\n';
const documents=[];
for(const d of parent.documents){let text=await readFile(d.path,'utf8');const end='<!-- '+marker+':end -->';if(text.startsWith('<!-- '+marker+':start -->'))text=text.slice(text.indexOf(end)+end.length).replace(/^\n\n/,'');else text=text.replaceAll(parent.marker,parent.marker.replace('-current-','-historical-'));await writeFile(d.path,block+text);documents.push({path:d.path,sha256:sha(await readFile(d.path))});}
const handover=join(root,'docs/SELECTION_PRIMARY_READBACK_HANDOVER_20261014.md');await writeFile(handover,lead);
const stagedFiles=[];for(const rel of ['06_Musik/Bitwig API MCP - Auswahlreader 2026-10-14.md','99_System/Changelog/2026-10-14 Bitwig Auswahlreader.md','99_System/Agent_Memory/Bitwig API MCP - Primargetter und Callbackflags.md','99_System/Agent_Status/AGENT_STATUS.md']){const path=join(root,'docs/second-brain-pending/selection-primary-20261014',rel);await mkdir(dirname(path),{recursive:true});await writeFile(path,lead);stagedFiles.push({path,sha256:sha(await readFile(path))});}
const attachment='C:/Users/JeXTCy-Razer/.codex/attachments/8a32458d-4039-4887-b689-e59c99d315bb/Eingefügter Text.txt';
const p={timestamp:new Date().toISOString(),status:'SELECTION_PRIMARY_IMPLEMENTED_TARGETED_PASS_FULL_BUILD_PENDING',marker,documents,stagedFiles,handover,attachment:{path:attachment,sha256:sha(await readFile(attachment)),fullyRead:true,sections:8},repairImplemented:true,targeted:{primaryJavaChecks:57,selectionJavaChecks:400,masterJavaChecks:177,httpSdkTests:48},fullBuildPassed:false,nativeVerified:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile(join(root,'docs/SELECTION_PRIMARY_READBACK_PROGRESS_20261014.json'),JSON.stringify(p,null,2)+'\n');console.log(JSON.stringify({status:p.status,documents:documents.length,pending:stagedFiles.length}));
