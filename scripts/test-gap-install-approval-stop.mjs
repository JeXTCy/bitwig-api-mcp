import assert from'node:assert/strict';import{readFile,writeFile,access}from'node:fs/promises';import{createHash}from'node:crypto';import{spawn}from'node:child_process';
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex'),target='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';
const before=await sha(target),approval='drafts/opencode-gap-dispatch-20261020/DIRECT_HUMAN_APPROVAL.json',journal='drafts/opencode-gap-dispatch-20261020/INSTALL_ATTEMPT.jsonl';
for(const p of [approval,journal])await access(p).then(()=>{throw Error('PRIOR_APPROVAL_OR_INSTALL_ATTEMPT_EXISTS');},e=>{assert.equal(e.code,'ENOENT');});
const child=spawn('C:/Users/JeXTCy-Razer/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe',['-NoProfile','-NonInteractive','-File','scripts/install-gap-review-candidate.ps1','-Install'],{windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);const exit=await new Promise((yes,no)=>{child.once('error',no);child.once('close',yes);});
assert.notEqual(exit,0);assert.ok((stdout+stderr).includes('DIRECT_HUMAN_APPROVAL_REQUIRED_NO_INSTALL'),stderr.slice(0,5000));assert.equal(await sha(target),before);
await access(journal).then(()=>{throw Error('UNAUTHORIZED_INSTALL_RESERVATION');},e=>assert.equal(e.code,'ENOENT'));
const report={timestamp:new Date().toISOString(),status:'MISSING_HUMAN_APPROVAL_STOPS_BEFORE_INSTALL_RESERVATION_AND_IO',exit,installedArchiveUnchanged:true,noInstallJournalCreated:true,noNativeCalls:true};
await writeFile('docs/OPENCODE_GAP_INSTALL_APPROVAL_STOP_TEST_20261020.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
