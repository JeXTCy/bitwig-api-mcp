import assert from 'node:assert/strict';
const apiPrefix='com.bitwig.extension.controller.';
export const matrixColumns='| Bereich | API-Funktion | Read | Write | Observe | MCP Tool | Verifiziert | Anmerkung |';

// Count documented declarations separately from reflected method signatures:
// Javadoc includes constructors and one row may match several overloads.
export function inventoryCounts(inventory){
 assert.ok(Array.isArray(inventory.methods));assert.equal(inventory.methodCount,inventory.methods.length);assert.equal(inventory.classificationIsRuntimeVerification,false);
 const constructors=[],methods=[],unclassified=[],signatures=new Set();
 for(const row of inventory.methods){
  assert.ok(row.type.startsWith(apiPrefix));assert.equal(typeof row.signature,'string');
  if(row.classificationSource==='installed_public_api_constructor'){
   assert.equal(row.method,row.type.split('.').at(-1));assert.equal(row.matchingOverloads,0);assert.ok(!row.reflectedMethods?.length);constructors.push(row);
  }else if(row.classificationSource==='installed_public_api_reflection'){
   assert.ok(Array.isArray(row.reflectedMethods)&&row.reflectedMethods.length>0);assert.equal(row.matchingOverloads,row.reflectedMethods.length);methods.push(row);
   for(const method of row.reflectedMethods){assert.equal(typeof method.signature,'string');signatures.add(method.signature);}
  }else unclassified.push(row);
 }
 return {documentedDeclarationRows:inventory.methods.length,constructorRows:constructors.length,reflectedMethodDeclarationRows:methods.length,unclassifiedDeclarationRows:unclassified.length,uniqueReflectedMethodSignatures:signatures.size,documentedTypes:new Set(inventory.methods.map(m=>m.type)).size};
}
const cell=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','&#124;').replace(/[\r\n]/g,' ');
const flag=value=>value===true?'Ja':value===false?'Nein':'Nicht klassifiziert';
export function renderCapabilityMatrix(inventory,{sourceBuildId,sourceSha256}){
 assert.match(sourceBuildId,/^[0-9a-f]{64}$/);assert.match(sourceSha256,/^[0-9a-f]{64}$/);const counts=inventoryCounts(inventory);
 const rows=inventory.methods.map(row=>{
  const constructor=row.classificationSource==='installed_public_api_constructor';
  const access=constructor?'Kein Runtime-MCP-Konstruktor; Init-Code':row.initFactory?'bitwig_api_inspect; Factory nur in init-Bindung':row.deprecated?'bitwig_api_inspect; generisch gesperrt, Spezialtool separat prüfen':'bitwig_api_inspect/query/read/set_value/invoke; echte Bindung prüfen';
  const evidence=row.runtimeEvidence;
  const verification=evidence?'Datierter Teilnachweis; nicht als aktuelle Ausführung bestätigt':'Nicht durch diese Inventur verifiziert';
  const note=[constructor?'Dokumentierter Konstruktor':'Dokumentierte Methodendeklaration',row.classificationSource??'Klassifikation offen','API '+row.since,row.available===true?'dokumentiert verfügbar':'Verfügbarkeit offen',row.matchingOverloads>1?'mehrere reflektierte Overloads; exakte Signatur prüfen':'',row.deprecated?'deprecated; kein pauschales API-Verbot':'',evidence?'Historischer Beleg: '+evidence.report+'; Build '+(evidence.testedBuildId??'unbekannt')+'; '+(evidence.scope??'Umfang unbekannt'):''].filter(Boolean).join('; ');
  return'| '+[row.type.split('.').at(-1),row.signature,flag(row.readable),flag(row.writable),flag(row.observable),access,verification,note].map(cell).join(' | ')+' |';
 });
 return `# Bitwig API Capability Matrix

Vorbereitete vollständige Tabelle aus der unveränderten Inventur von Build ${sourceBuildId}; Inventur-SHA256 ${sourceSha256}. Dies ist ein Dokumentationsvorschlag für einen späteren Release, keine Änderung des aktiven oder freigegebenen Kandidaten.

${counts.documentedDeclarationRows} dokumentierte Deklarationen: ${counts.reflectedMethodDeclarationRows} reflektierte Methodendeklarationen, ${counts.constructorRows} Konstruktoren und ${counts.unclassifiedDeclarationRows} nicht klassifizierte Deklarationen. ${counts.uniqueReflectedMethodSignatures} unterschiedliche reflektierte Methodensignaturen in ${counts.documentedTypes} dokumentierten Typen. Höchste dokumentierte API-Version: ${inventory.highestDocumentedApiVersion}.

Read/Write/Observe sind statische Klassifikation des API-Vertrags. Verfügbar bedeutet in der installierten API dokumentiert. Runtime-Bindung, Observerbereitschaft, aktuelle Entität und tatsächliche Ausführung sind davon getrennt. Eine generische Policy-Sperre oder fehlende Serverimplementierung beweist kein unsupported_by_bitwig_api. Konstruktoren werden nicht als ausführbare Runtime-Methoden gezählt. Historische Teilbelege bleiben mit ihrem ursprünglichen Build und Umfang bezeichnet; diese Ausgabe erhebt keinen neuen Methoden-Ausführungsnachweis.

${matrixColumns}
|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
}
