import {readFile,writeFile} from 'node:fs/promises';
let text=await readFile(new URL('verify-dispatch-final-state.mjs',import.meta.url),'utf8');
text=text.replaceAll('DISPATCH_CANDIDATE','LATER_READBACK_CANDIDATE').replaceAll('SECOND_BRAIN_LATER_READBACK_CANDIDATE_EXPORT','SECOND_BRAIN_LATER_READBACK_EXPORT').replaceAll('audit.dispatchCandidate','audit.laterReadbackCandidate').replaceAll('filesPlusDependencyLock!==87','filesPlusDependencyLock!==89').replaceAll('sourceFilesPlusLock:87','sourceFilesPlusLock:89');
const anchor="const previous=await json('docs/MODULATION_CANDIDATE_BUILD_VERIFICATION.json');";
if(text.split(anchor).length!==2)throw Error('Final-Verifieranker fehlt.');
text=text.replace(anchor,"const dispatchBase=await json('docs/DISPATCH_CANDIDATE_BUILD_VERIFICATION.json');if(sha(await readFile(dispatchBase.archive))!==dispatchBase.archiveSha256)throw Error('Dispatchbasis verändert.');\n"+anchor);
await writeFile(new URL('verify-later-readback-final-state.mjs',import.meta.url),text);console.log('Finaler unabhängiger Readback-Verifier erstellt.');
