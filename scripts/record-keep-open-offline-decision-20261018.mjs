import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const path='scripts/checkpoint-binding-cluster-ready-20261018.mjs';
let s=await readFile(path,'utf8');
for(const [before,after] of [
 ['Nutzerentscheidung abwarten, während unabhängige sichere Offlinearbeit möglich bleibt.','Nutzerentscheidung KEEP_OPEN_OFFLINE_ONLY erhalten: New1 offen lassen und ausschließlich offline weiterarbeiten. Kein Installationsversuch oder Neustart.'],
 ["status:'CANDIDATE_OFFLINE_VERIFIED_INSTALL_WAITING_PROTECTED_NEW1_DECISION'","status:'CANDIDATE_OFFLINE_VERIFIED_NEW1_KEEP_OPEN_OFFLINE_CONTINUATION'"],
 ["phase:'SAFE_INDEPENDENT_WORK_PENDING_PERSONAL_PROJECT_DECISION'","phase:'OWNED_HOST_FILE_GROUP_OFFLINE_ONLY'"],
 ['pendingPersonalProjectDecision:true',"pendingPersonalProjectDecision:false,userDecision:'KEEP_OPEN_OFFLINE_ONLY',userDecisionText:'New 1 offen lassen; offline weiterarbeiten',nativeActionsAllowedByCurrentDecision:false"]
]){assert.ok(s.includes(before),before);s=s.replace(before,after);}
await writeFile(path,s);
const findings='docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md';
let f=await readFile(findings,'utf8');
const start=f.indexOf('Build c2ee8c'),end=f.indexOf('\n\nMonitoring:',start);assert.ok(start>0&&end>start);
f=f.slice(0,start)+'Build c2ee8c23554c87ac8ee5f1a409253979b6515aea07708c3d7979bd10023f7a9b ist offline vollständig geprüft und mit751Dateien eingefroren. Java-Phase des einzigen Vollbuilds erfolgreich; dessen ursprünglicher Node-Lauf blieb3563/3565 EXIT1 wegen zweier veralteter Testverträge. Nach eng begrenzten Testkorrekturen vollständiger Node-/SDK-/HTTP-Nachlauf3576/3576 EXIT0, Sourceverifier grün; kein zweiter Java-/Extensionbuild. Maßgeblich BINDING_CLUSTER_FINAL_OFFLINE_VERIFIED_20261018.json und BINDING_CLUSTER_FROZEN_CANDIDATE_20261018.json. Tatsächliche Offline-SDK-Erkennung191Tools/1228Varianten;0nativeAufrufe. Installierte/zuletztgeladene Extension weiterhin13a/f426. Nutzerentscheidung: „New 1 offen lassen; offline weiterarbeiten“. Keine offene Freigabefrage, Installation oder Bitwig-Neustart; keine erneute Nachfrage zu derselben Grenze. Neue Korrekturen bis eigener nativer Abnahme ausschließlich offline belegt.'+f.slice(end);
f=f.replace('Nur gezieltes Overlaykompilat; noch kein vollständigerExtensionbuild, keineInstallation oder nativePatchabnahme.','Dieser frühere Teilnachweis wurde inzwischen in den vollständig offline geprüften c2ee-Kandidaten aufgenommen; keine Installation oder native Patchabnahme.');
await writeFile(findings,f);
await import('./checkpoint-binding-cluster-ready-20261018.mjs');
