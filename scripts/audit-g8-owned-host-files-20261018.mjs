import assert from 'node:assert/strict';
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,sep,basename} from 'node:path';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const source='docs/G8_OWNED_HOST_FILES_RUNTIME_CORRECTED_20261018.json',r=await json(source);
assert.equal(r.status,'PASS_HOST_RUNTIME_PARTIAL_NO_NATIVE_BITWIG_CLAIM');
assert.equal(r.actions.length,27);assert.equal(r.cases.length,27);
assert.equal(r.toolCount,6);assert.equal(r.nativeBitwigVerified,false);
assert.deepEqual(r.bridge,{closed:true,connected:false,callAttempts:0,connectAttempts:0,pending:0});
assert.equal(r.ownHttpServerClosed,true);assert.equal(r.ownSessionTerminated,true);
assert.equal(r.audit.length,27);
for(const a of r.audit)for(const key of ['bridgeAttempts','bridgeSends','bridgeReceipts','bridgeExceptions','bridgeUnknownResults','nativeEvidenceReceipts'])assert.equal(a[key],0,key);
for(const a of r.actions){assert.equal(a.result.executionUnknown===true,false);if('dawCallsIssued' in a.result)assert.equal(a.result.dawCallsIssued,0);}
assert.equal(r.cases.filter(c=>c.expectedFailure).length,15);
const root=resolve(r.root),files=[];
for(const f of r.ownedFiles){const path=resolve(f.path);assert.ok(path.startsWith(root+sep));assert.equal((await lstat(path)).isSymbolicLink(),false);const bytes=await readFile(path);assert.equal(bytes.length,f.bytes);assert.equal(sha(bytes),f.sha256);files.push({...f,independentlyRehashed:true});}
const wav=await readFile(files.find(f=>basename(f.path)==='owned-sine-1000.wav').path);
assert.equal(wav.toString('ascii',0,4),'RIFF');assert.equal(wav.toString('ascii',8,12),'WAVE');
assert.equal(wav.readUInt32LE(4)+8,wav.length);assert.equal(wav.readUInt16LE(20),1);assert.equal(wav.readUInt16LE(22),1);assert.equal(wav.readUInt32LE(24),48000);assert.equal(wav.readUInt16LE(34),16);
let squares=0,peak=0;for(let i=44;i<wav.length;i+=2){const n=wav.readInt16LE(i)/32768;squares+=n*n;peak=Math.max(peak,Math.abs(n));}
const frames=(wav.length-44)/2,rmsDbfs=20*Math.log10(Math.sqrt(squares/frames)),samplePeakDbfs=20*Math.log10(peak);
const measured=r.actions.find(a=>a.label==='audio_real_ffmpeg_pcm_math').result;
assert.equal(measured.measurements.decodedSampleFrames,frames);assert.ok(Math.abs(measured.measurements.rmsDbfs-rmsDbfs)<.002);assert.ok(Math.abs(measured.measurements.samplePeakDbfs-samplePeakDbfs)<.002);
assert.equal(measured.analysis.closed,true);assert.equal(measured.inspectionProbe.closed,true);
const midi=await readFile(files.find(f=>basename(f.path)==='owned-two-notes.mid').path);
assert.equal(midi.toString('hex'),'4d546864000000060000000101e04d54726b0000001700903c648170803c008170904050836080400000ff2f00');
const programProof=[];
for(const [config,kind] of [['audio-libraries.json','probe'],['analysis-backend.json','backend']]){
 const cfg=await json(resolve(root,config)),p=kind==='probe'?cfg.probe:cfg;
 const h=createHash('sha256');for await(const chunk of createReadStream(p.path))h.update(chunk);
 const actual=h.digest('hex');assert.equal(actual,p.sha256);assert.equal((await lstat(p.path)).size,p.bytes);
 programProof.push({kind,path:p.path,sha256:actual,bytes:p.bytes});
}
const byTool=[...new Set(r.cases.map(c=>c.name))].map(name=>({name,status:'PASS_HOST_RUNTIME_PARTIAL',positiveCases:r.cases.filter(c=>c.name===name&&!c.expectedFailure).length,negativeCases:r.cases.filter(c=>c.name===name&&c.expectedFailure).length,nativeBitwigVerified:false}));
const out={timestamp:new Date().toISOString(),status:'HOST_RUNTIME_EVIDENCE_INDEPENDENTLY_VERIFIED',source,sourceSha256:sha(await readFile(source)),candidateBuildId:r.candidateBuildId,toolContractsSha256:r.toolContractsSha256,cases:27,positiveCases:12,expectedNegativeCases:15,tools:byTool,files,programProof,independentPcmMath:{frames,rmsDbfs,samplePeakDbfs,observedRmsDbfs:measured.measurements.rmsDbfs,observedSamplePeakDbfs:measured.measurements.samplePeakDbfs,toleranceDb:.002},zeroBridgeAttemptsAndSends:true,ownServerAndSessionClosed:true,userDecision:'KEEP_OPEN_OFFLINE_ONLY',nativeBitwigVerified:false,bitwigActions:0,secondBrainSynced:false,fullGoalComplete:false};
await writeFile('docs/G8_OWNED_HOST_FILES_VERIFIED_20261018.json',JSON.stringify(out,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:out.status,cases:out.cases,tools:byTool.length,files:files.length,programs:programProof.length,independentPcmMath:out.independentPcmMath,nativeCalls:0}));
