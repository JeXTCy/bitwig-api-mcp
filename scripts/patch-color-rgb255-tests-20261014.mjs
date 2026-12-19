import{readFileSync,writeFileSync}from'node:fs';
const d='release-candidates/note-preflight-evidence-20261010/';
let p=d+'extension/src/test/java/de/jextcy/bitwigmcp/TrackBankDetailsTest.java',s=readFileSync(p,'utf8');
s=s.replace('boolean throwGet;Runnable onGet;int reads,rawReads;','boolean throwGet;Runnable onGet;int reads,rawReads;String colorFault="none";int colorWrites;Runnable afterColorSet;');
s=s.replace('case "getRaw"->{rawReads++;yield 999.0;}',`case "getRaw"->{rawReads++;yield 999.0;}
    case "set"->{if(type!=SettableColorValue.class)throw new AssertionError("Only color fixture setter supported");var color=(com.bitwig.extension.api.Color)a[0];colorWrites++;double blue=color.getBlue255()/255.0;if(colorFault.equals("neighbor"))blue+=1.0/255;change(List.of(color.getRed255()/255.0,color.getGreen255()/255.0,blue,colorFault.equals("alpha")?.5:color.getAlpha()));if(afterColorSet!=null)afterColorSet.run();if(colorFault.equals("setterUnknown"))throw new IllegalStateException("PRIVATE_COLOR_SETTER");if(colorFault.equals("getterUnknown"))throwGet=true;yield null;}`);
writeFileSync(p,s);
p=d+'build.ps1';s=readFileSync(p,'utf8');let marker='  & (Join-Path $JdkHome \'bin\\java.exe\') -classpath ($testClasses+\';\'+$classes+\';\'+$cp) de.jextcy.bitwigmcp.SetValuePreflightTest';let i=s.indexOf(marker);if(i<0)throw Error('build marker');s=s.slice(0,i)+`  & (Join-Path $JdkHome 'bin\\java.exe') -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.ColorRgb255Test 'docs/color-rgb255-runtime.json' 'docs/color-rgb255-fixtures.json'
  if($LASTEXITCODE){throw 'ColorRgb255Test fehlgeschlagen'}
`+s.slice(i);writeFileSync(p,s);
