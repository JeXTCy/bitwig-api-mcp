import{readFile,writeFile}from'node:fs/promises';import assert from'node:assert/strict';
const path='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/DeviceBankWindow.java';let source=await readFile(path,'utf8');
const replace=(a,b)=>{assert.equal(source.split(a).length,2,'Patch anchor is not unique');source=source.replace(a,b);};
replace('Map<String,Object> rowFreshnessFailure,deviceTypeFailure,lastDeviceTypeRead;','Map<String,Object> rowFreshnessFailure,deviceTypeFailure,lastDeviceTypeRead,enumLookupDiagnostic;');
replace('var match=EnumCallbackMatch.exactDefinition(enumValue,callback,actual,this,enumReceivers.computeIfAbsent(o.path,p->new Object[5]));','enumLookupDiagnostic=new LinkedHashMap<>();var match=EnumCallbackMatch.exactDefinition(enumValue,callback,actual,this,enumReceivers.computeIfAbsent(o.path,p->new Object[5]),enumLookupDiagnostic);');
replace('if(deviceTypeFailure!=null)out.put("deviceTypeFailure",deviceTypeFailure);','if(deviceTypeFailure!=null)out.put("deviceTypeFailure",deviceTypeFailure);if(enumLookupDiagnostic!=null)out.put("deviceTypeEnumLookupEvidence",Map.copyOf(enumLookupDiagnostic));');
await writeFile(path,source);console.log('DEVICE_ENUM_LOOKUP_PASSIVE_DIAGNOSTIC_ATTACHED_NO_ADDITIONAL_API_CALLS');
