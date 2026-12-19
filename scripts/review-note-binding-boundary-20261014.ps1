$ErrorActionPreference='Stop'
$taskRoot=Split-Path $PSScriptRoot -Parent
$taskRuntime=Get-Content -LiteralPath (Join-Path $taskRoot 'release-candidates/note-preflight-evidence-20261010/docs/track-browser-index-runtime.json') -Raw|ConvertFrom-Json
$taskDir=Join-Path $taskRoot ('builds/note-binding-boundary-review-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $taskDir|Out-Null
$taskSource=Join-Path $taskDir 'NoteBindingBoundaryReview.java'
$taskJava=@'
package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;import com.google.gson.*;import java.lang.reflect.*;import java.nio.file.*;import java.util.*;
public final class NoteBindingBoundaryReview {
 static ClipLauncherSlot wrap(Graph g,ClipLauncherSlot original,List<String> events){return (ClipLauncherSlot)Proxy.newProxyInstance(NoteBindingBoundaryReview.class.getClassLoader(),new Class[]{ClipLauncherSlot.class},(p,m,a)->{
  Object result;try{result=m.invoke(original,a);}catch(InvocationTargetException e){throw e.getCause();}
  if(m.getName().equals("select")){g.nodes.put(ProjectIdentity.ROOT+".channelId",GraphTest.observedValue(StringValue.class,"synthetic-different-root"));g.bump(ProjectIdentity.ROOT+".channelId");events.add("synthetic-root-changed-after-select");}
  if(m.getName().equals("showInEditor"))events.add("show-entered-after-root-change");return result;
 });}
 public static void main(String[] args)throws Exception{
  List<Object> rows=new ArrayList<>();var track=new NoteBindingTest.Fixture();List<String> events=new ArrayList<>();var slot=wrap(track.graph,(ClipLauncherSlot)track.graph.nodes.get("cursorTrack.clips.1"),events);track.graph.nodes.put("cursorTrack.clips.1",slot);ClipSlotBindingGuardTest.install(track.graph,track.request,slot);var binding=track.binding();binding.advance();track.observePin(false);binding.advance();binding.advance();
  if(!events.equals(List.of("synthetic-root-changed-after-select","show-entered-after-root-change"))||!track.calls.equals(List.of("pin:false","select","showInEditor"))||Boolean.TRUE.equals(binding.result().get("verified")))throw new AssertionError("Track reproduction not exact");rows.add(Map.of("cursor","track","events",List.copyOf(events),"calls",List.copyOf(track.calls),"result",binding.result(),"secondWriteEnteredAfterRootChange",true));
  var selection=new SelectionNoteBindingTest.Fixture();events=new ArrayList<>();slot=wrap(selection.g,(ClipLauncherSlot)selection.g.nodes.get("cursorTrack.clips.1"),events);selection.g.nodes.put("cursorTrack.clips.1",slot);ClipSlotBindingGuardTest.install(selection.g,selection.r,slot);var selected=selection.binding();selected.advance();selected.advance();
  if(!events.equals(List.of("synthetic-root-changed-after-select","show-entered-after-root-change"))||!selection.calls.equals(List.of("select","showInEditor"))||Boolean.TRUE.equals(selected.result().get("verified")))throw new AssertionError("Selection reproduction not exact");rows.add(Map.of("cursor","selection","events",List.copyOf(events),"calls",List.copyOf(selection.calls),"result",selected.result(),"secondWriteEnteredAfterRootChange",true));
  var out=Map.of("status","NOTE_BINDING_SELECT_SHOW_BOUNDARY_GAP_REPRODUCED","rows",rows,"publicApiProxiesOnly",true,"nativeBitwigVerified",false,"userProjectsAccessed",false,"productChanged",false,"nextRequiredFix","Guard and instrument each select/show transition separately; preserve returned first-call evidence and stop second call on root/slot/getter uncertainty. No native or visual editor verification implied.");Files.writeString(Path.of(args[0]),new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(out)+"\n");System.out.println("NOTE_BINDING_BOUNDARY_GAP_REPRODUCED rows=2 native=false productChanged=false");
 }
}
'@
[IO.File]::WriteAllText($taskSource,$taskJava,[Text.UTF8Encoding]::new($false))
$taskJavac=Join-Path (Split-Path $taskRuntime.java -Parent) 'javac.exe'
& $taskJavac -proc:none --release 21 -encoding UTF-8 -classpath $taskRuntime.classpath -d $taskDir $taskSource
if($LASTEXITCODE){throw 'Grenzprüfung kompiliert nicht'}
& $taskRuntime.java -classpath ($taskDir+';'+$taskRuntime.classpath) de.jextcy.bitwigmcp.NoteBindingBoundaryReview (Join-Path $taskRoot 'docs/NOTE_BINDING_SELECT_SHOW_BOUNDARY_REVIEW_20261014.json')
if($LASTEXITCODE){throw 'Grenzprüfung nicht reproduziert'}
