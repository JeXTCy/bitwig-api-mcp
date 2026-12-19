import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectOwnedMvpReexport} from './music-mvp-reexport-evidence-20261018.mjs';

// Local comparison only. A matching file cannot establish that Bitwig created
// it, saved a project, closed it or reopened it. No application is contacted.
export async function checkOwnedMvpReexport(args){
 assert.equal(args.length,4,'MVP_REEXPORT_CLI_ARGUMENTS');
 assert.equal(args[0],'--file','MVP_REEXPORT_CLI_ARGUMENTS');
 assert.equal(args[2],'--expected-sha256','MVP_REEXPORT_CLI_ARGUMENTS');
 assert.match(args[3],/^[a-f0-9]{64}$/,'MVP_REEXPORT_CLI_SHA256');
 const root=resolve(import.meta.dirname,'..'),proof=JSON.parse(await readFile(resolve(root,'docs/MUSIC_MVP_EXCHANGE_CREATED_20261018.json'),'utf8'));
 const template=await readFile(proof.template),sha=b=>createHash('sha256').update(b).digest('hex');
 assert.equal(sha(template),proof.templateSha256,'MVP_EXPECTED_TEMPLATE_CHANGED');
 const result=await inspectOwnedMvpReexport(args[1],JSON.parse(template));
 assert.equal(result.file.sha256,args[3],'MVP_REEXPORT_EXPECTED_FILE_HASH_MISMATCH');
 return {...result,expectedFileHashMatched:true,expectedTemplateSha256:proof.templateSha256,nativeJournalRequired:true,fullGoalComplete:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(JSON.stringify(await checkOwnedMvpReexport(process.argv.slice(2))));}
 catch{
  // Parser/OS/argument exceptions may contain private paths or payloads.
  console.log(JSON.stringify({success:false,verified:false,error:{code:'MVP_REEXPORT_LOCAL_CHECK_FAILED',message:'Lokaler MIDI-Vergleich nicht bestätigt; Argumente, eigene Datei, erwarteten Hash und Vorlage prüfen.'},nativeCalls:0,nativeReexportOriginVerified:false,bitwigSaveReopenVerified:false,persistenceVerified:false,fullGoalComplete:false}));
  process.exitCode=1;
 }
}
