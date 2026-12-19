import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
const script=await readFile('release-candidates/note-preflight-evidence-20261010/build.ps1','utf8'),commands=[],metadata=[];
for(const originalLine of script.split(String.fromCharCode(10))){
 const line=originalLine.trimEnd();
 const match=/de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)\b(.*)$/.exec(line);if(!match)continue;
 if(!/^\s*&.*java\.exe/.test(line)){metadata.push(match[1]);continue;}
 const args=[...match[2].matchAll(/'([^']*)'/g)].map(m=>m[1]);assert.equal(match[2].replace(/'[^']*'/g,'').trim(),'');
 commands.push({main:'de.jextcy.bitwigmcp.'+match[1],args});
}
assert.equal(commands.length,133);assert.equal(metadata.length,8);
await writeFile('docs/API_FAILURE_POLICY_JAVA_SURVEY_COMMANDS_20261018.json',JSON.stringify(commands,null,2)+'\n',{flag:'wx'});
await writeFile('docs/JAVA_BUILD_MAIN_COUNT_CORRECTION_20261018.json',JSON.stringify({timestamp:new Date().toISOString(),status:'COUNTED_ACTUAL_JAVA_COMMANDS_EXCLUDING_RUNTIME_METADATA_REFERENCES',currentBuild:{actualDirectJavaCommands:133,classSymbolReferences:141,metadataOnlyReferences:metadata},previous97ffc:{actualDirectJavaCommands:132,previouslyReportedSymbolReferencesAsInvocations:140},scope:'Direct Java command statements in build.ps1 only. Additional pipeline JVM invocations inside Node tests and nested Java test functions are not counted here.',historicalLogsAndFrozenManifestsPreserved:true,correctionDoesNotChangePassedNodeCounts:true,nativeVerified:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({actualDirectJavaCommands:commands.length,metadataReferencesExcluded:metadata.length}));
