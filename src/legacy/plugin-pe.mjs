import {DomainError} from './core.mjs';
const fail=()=>{throw new DomainError('PLUGIN_PE_INVALID','Begrenzte öffentliche PE-Struktur ist ungültig oder unvollständig.');};
const machines={332:'x86',34404:'x86_64',43620:'arm64',42561:'arm64ec',42574:'arm64x'};
// Structural evidence only: no LoadLibrary, process start, entry invocation,
// executable mapping or signature/behavior assertion.
export async function inspectPluginPe(readAt,size,format){
 try{
  const dos=await readAt(0,64);if(dos.length!==64||dos.readUInt16LE(0)!==0x5a4d)fail();
  const offset=dos.readUInt32LE(60);if(offset<64||offset>1024*1024||offset+24>size)fail();const coff=await readAt(offset,24);if(coff.readUInt32LE(0)!==0x4550)fail();
  const machine=coff.readUInt16LE(4),sections=coff.readUInt16LE(6),optionalSize=coff.readUInt16LE(20),characteristics=coff.readUInt16LE(22);if(sections<1||sections>96||optionalSize<96||optionalSize>4096||!(characteristics&0x2000))fail();
  const header=await readAt(offset+24,optionalSize+40*sections);if(header.length!==optionalSize+40*sections)fail();const magic=header.readUInt16LE(0),directory=magic===0x20b?112:magic===0x10b?96:-1;if(directory<0||optionalSize<directory+8)fail();
  const numberOffset=magic===0x20b?108:92;if(header.readUInt32LE(numberOffset)<1)fail();const exportRva=header.readUInt32LE(directory),exportBytes=header.readUInt32LE(directory+4),rows=[];
  for(let i=0;i<sections;i++){const at=optionalSize+40*i;rows.push({rva:header.readUInt32LE(at+12),rawBytes:header.readUInt32LE(at+16),rawOffset:header.readUInt32LE(at+20)});}
  const fileOffset=(rva,length)=>{const row=rows.find(s=>rva>=s.rva&&rva-s.rva+length<=s.rawBytes);if(!row||row.rawOffset+rva-row.rva+length>size)fail();return row.rawOffset+rva-row.rva;};
  const expected=format==='vst3'?'GetPluginFactory':'clap_entry';let found=false,count=0;
  if(exportRva&&exportBytes){const exp=await readAt(fileOffset(exportRva,40),40);count=exp.readUInt32LE(24);if(count>4096)throw new DomainError('PLUGIN_PE_EXPORT_LIMIT','PE-Exportnamen überschreiten die statische Lesebegrenzung.');const namesRva=exp.readUInt32LE(32);if(count){const pointers=await readAt(fileOffset(namesRva,count*4),count*4);for(let i=0;i<count;i++){const rva=pointers.readUInt32LE(i*4),start=fileOffset(rva,1),row=rows.find(s=>rva>=s.rva&&rva-s.rva<s.rawBytes),max=Math.min(256,size-start,row.rawBytes-(rva-row.rva)),name=await readAt(start,max),end=name.indexOf(0);if(end<0)fail();if(name.subarray(0,end).equals(Buffer.from(expected)))found=true;}}}
  return{validPeDll:true,machine:machines[machine]??'unknown',machineCode:machine,optionalHeaderBits:magic===0x20b?64:32,expectedExport:expected,exportNamesCount:count,expectedExportPresent:found,formatEvidence:found?'expected_PE_export_name_present':'expected_PE_export_name_not_found',pluginCodeExecuted:false,entryPointBehaviorVerified:false,signatureVerified:false,hostCompatibilityVerified:false};
 }catch(e){return{validPeDll:false,expectedExportPresent:false,error:{code:e instanceof DomainError?e.code:'PLUGIN_PE_INVALID',message:'Statische PE-/Exportstruktur konnte innerhalb der Grenzen nicht bestätigt werden.'},pluginCodeExecuted:false,entryPointBehaviorVerified:false,signatureVerified:false,hostCompatibilityVerified:false};}
}
