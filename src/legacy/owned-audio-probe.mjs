import {spawn} from 'node:child_process';
import {dirname} from 'node:path';
/** Only the child created here can be stopped. Completion waits for close. */
export async function runOwnedAudioProbe(executable,args,{signal,timeoutMs=10000,stdoutLimit=1048576,stderrLimit=65536}={}){
 const lifecycle={started:false,closed:false,exitCode:null,ownChildStopped:false,stdoutBytes:0,stderrBytes:0,ffreportRemovedFromChildEnvironment:true,workingDirectoryIsExecutableDirectory:true};
 if(signal?.aborted)return{success:false,code:'REQUEST_CANCELLED',lifecycle};
 return new Promise(resolve=>{
  let child,timer,reason=null,chunks=[];const stop=code=>{reason??=code;if(child&&!lifecycle.closed&&child.exitCode===null&&!lifecycle.ownChildStopped){lifecycle.ownChildStopped=child.kill();}},abort=()=>stop('REQUEST_CANCELLED');
  const environment={...process.env};for(const key of Object.keys(environment))if(key.toUpperCase()==='FFREPORT')delete environment[key];
  try{child=spawn(executable,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],shell:false,cwd:dirname(executable),env:environment});}catch{resolve({success:false,code:'AUDIO_PROBE_UNAVAILABLE',lifecycle});return;}
  child.once('spawn',()=>{lifecycle.started=true;});child.once('error',()=>{reason??='AUDIO_PROBE_UNAVAILABLE';});
  child.stdout.on('data',b=>{lifecycle.stdoutBytes+=b.length;if(lifecycle.stdoutBytes>stdoutLimit){chunks=[];stop('AUDIO_PROBE_OUTPUT_LIMIT');}else if(!reason)chunks.push(b);});
  // Count and discard stderr; it may contain private tags or file content.
  child.stderr.on('data',b=>{lifecycle.stderrBytes+=b.length;if(lifecycle.stderrBytes>stderrLimit)stop('AUDIO_PROBE_OUTPUT_LIMIT');});
  child.once('close',code=>{lifecycle.closed=true;lifecycle.exitCode=code;clearTimeout(timer);signal?.removeEventListener('abort',abort);resolve({success:!reason&&code===0,code:reason??(code===0?null:'AUDIO_PROBE_FAILED'),...(!reason&&code===0?{stdout:Buffer.concat(chunks).toString('utf8')}:{}),lifecycle});});
  signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>stop('AUDIO_PROBE_TIMEOUT'),timeoutMs);if(signal?.aborted)abort();
 });
}
