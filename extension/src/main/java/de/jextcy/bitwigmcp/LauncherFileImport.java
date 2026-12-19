package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.ClipLauncherSlot;
import com.google.gson.*;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.security.MessageDigest;
import java.util.*;

/** One guarded local-file dispatch; verification is only public slot metadata. */
final class LauncherFileImport {
    static final int VERSION=1,MAX_BYTES=8*1024*1024;
    static final List<String> PATHS=List.of("application.projectName","project.getRootTrackGroup.channelId","launcherTarget.track.exists","launcherTarget.track.channelId","launcherTarget.track.name","launcherTarget.track.isPinned","launcherTarget.track.arm","launcherTarget.bank.itemCount","launcherTarget.bank.scrollPosition","launcherTarget.slot.exists","launcherTarget.slot.sceneIndex","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled");
    static final class Operation {
        final Graph graph;final JsonObject request,before;final LaterReadback readback;final long contentRevision;boolean entered;
        Operation(Graph graph,JsonObject r,long tick) {
            this.graph=graph;request=r;before=r.getAsJsonObject("beforeTarget");
            if(!Extension.flag(r,"confirm"))throw new IllegalArgumentException("CONFIRM_REQUIRED");
            if(before==null||!r.has("preconditions")||Extension.str(r,"expectedClipName","").isBlank()||!r.has("expectedExtensionInstanceId"))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            JsonArray conditions=r.getAsJsonArray("preconditions");Set<String> supplied=new HashSet<>();
            for(JsonElement condition:conditions){JsonObject c=condition.getAsJsonObject();String path=Extension.str(c,"path","");if(!PATHS.contains(path)||!supplied.add(path)||!c.has("observedRevision")||c.get("observedRevision").getAsLong()<1)throw new IllegalArgumentException("INVALID_PRECONDITIONS");}
            if(!supplied.equals(new HashSet<>(PATHS)))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            preflight();contentRevision=graph.revisions.getOrDefault("launcherTarget.slot.hasContent",0L);if(contentRevision<1)throw new IllegalArgumentException("OBSERVATION_NOT_READY");
            file(r);preflight();
            readback=new LaterReadback(graph,tick,this::current,this::observed);
        }
        void preflight(){
            ProjectIdentity.check(graph,request);Extension.checkPreconditions(graph,request.getAsJsonArray("preconditions"));
            Map<String,Object> actual=LauncherScopes.snapshot(graph,"launcherTarget");
            for(String field:List.of("project","trackId","trackPinned","slotCount","offset","exists","sceneIndex","name","hasContent","isPlaying","isRecording","isPlaybackQueued","isRecordingQueued","isStopQueued"))if(!before.has(field))throw new IllegalArgumentException("INVALID_PRECONDITIONS");
            if(!LauncherScopes.identity(actual,before)||!LauncherScopes.equalState(actual,before))throw new IllegalArgumentException("STALE_TARGET");
            if(!Boolean.TRUE.equals(actual.get("trackPinned")))throw new IllegalArgumentException("LAUNCHER_TRACK_NOT_PINNED");
            if(!Boolean.TRUE.equals(actual.get("exists")))throw new IllegalArgumentException("CLIP_NOT_FOUND");
            if(!Boolean.FALSE.equals(actual.get("hasContent")))throw new IllegalArgumentException("CLIP_OVERWRITE_FORBIDDEN");
            if(LauncherScopes.active(actual))throw new IllegalArgumentException("CLIP_ACTIVE");
            stopped();
        }
        void stopped(){for(String path:List.of("launcherTarget.track.arm","transport.isPlaying","transport.isArrangerRecordEnabled","transport.isArrangerAutomationWriteEnabled","transport.isClipLauncherAutomationWriteEnabled"))if(!Boolean.FALSE.equals(graph.read(path,"normalized")))throw new IllegalArgumentException("TRANSPORT_OR_TRACK_ACTIVE");}
        boolean current(){try{ProjectIdentity.check(graph,request);Extension.checkPreconditions(graph,request.getAsJsonArray("preconditions"));Map<String,Object> state=LauncherScopes.snapshot(graph,"launcherTarget");return LauncherScopes.identity(state,before)&&Boolean.TRUE.equals(state.get("trackPinned"))&&!LauncherScopes.active(state);}catch(RuntimeException e){return false;}}
        boolean observed(){return Boolean.TRUE.equals(graph.read("launcherTarget.slot.hasContent","normalized"))&&Extension.str(request,"expectedClipName","").equals(graph.read("launcherTarget.slot.name","normalized"))&&graph.revisions.getOrDefault("launcherTarget.slot.hasContent",0L)>contentRevision;}
        void dispatch(){if(!current())throw new IllegalArgumentException("STALE_TARGET");preflight();ClipLauncherSlot slot=(ClipLauncherSlot)graph.require("launcherTarget.slot");var point=slot.replaceInsertionPoint();if(point==null)throw new IllegalArgumentException("BITWIG_API_UNSUPPORTED");entered=true;graph.trackNoteBindingInvalidated=true;CommandEvidence.dispatch(graph.evidence,"launcherTarget.slot","InsertionPoint.insertFile",()->point.insertFile(Extension.str(request,"filePath","")));}
        boolean advance(long tick){return readback.advance(tick);}
        Map<String,Object> result(){boolean verified=readback.verified();Map<String,Object> out=new LinkedHashMap<>();out.put("success",verified);out.put("verified",verified);out.put("executed",entered);out.put("executionUnknown",false);out.put("state",readback.state(verified));out.put("getterPasses",readback.passes);out.put("apiCall","InsertionPoint.insertFile");out.put("verificationScope","public_target_slot_content_presence_expected_name");out.put("contentVerified",false);out.put("sourceBytesConsumedByBitwigVerified",false);out.put("filePreflightSha256",Extension.str(request,"sha256",""));if(!verified)out.put("error",Map.of("code",readback.state(false),"message","Dateiimport kehrte zurück, aber Slot-/Inhaltsbeobachtung nicht bestätigt. Nicht wiederholen."));return out;}
    }
    static void file(JsonObject request){
        String supplied=Extension.str(request,"filePath",""),hash=Extension.str(request,"sha256","");
        if(!hash.matches("[a-f0-9]{64}")||supplied.contains("\0")||supplied.startsWith("\\\\")||supplied.startsWith("//")||supplied.matches("(?i)^[a-z]:.*:.*"))throw new IllegalArgumentException("INVALID_IMPORT_FILE");
        try {
            Path path=Path.of(supplied);if(!path.isAbsolute()||!Set.of("mid","midi","wav").contains(supplied.substring(supplied.lastIndexOf('.')+1).toLowerCase(Locale.ROOT))||Files.isSymbolicLink(path)||!path.toRealPath().equals(path.toAbsolutePath().normalize()))throw new IllegalArgumentException("INVALID_IMPORT_FILE");
            BasicFileAttributes before=Files.readAttributes(path,BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS);long expected=request.get("fileBytes").getAsLong();
            if(!before.isRegularFile()||before.size()<1||before.size()>MAX_BYTES||before.size()!=expected)throw new IllegalArgumentException("IMPORT_FILE_CHANGED");
            MessageDigest digest=MessageDigest.getInstance("SHA-256");long count=0;
            try(var stream=Files.newInputStream(path)){byte[] buffer=new byte[16384];int n;while((n=stream.read(buffer))!=-1){count+=n;if(count>MAX_BYTES)throw new IllegalArgumentException("IMPORT_FILE_CHANGED");digest.update(buffer,0,n);}}
            BasicFileAttributes after=Files.readAttributes(path,BasicFileAttributes.class,LinkOption.NOFOLLOW_LINKS);
            if(count!=expected||!after.isRegularFile()||before.size()!=after.size()||!before.lastModifiedTime().equals(after.lastModifiedTime())||!Objects.equals(before.fileKey(),after.fileKey())||!hash.equals(HexFormat.of().formatHex(digest.digest()))||!path.toRealPath().equals(path.toAbsolutePath().normalize()))throw new IllegalArgumentException("IMPORT_FILE_CHANGED");
        }catch(IllegalArgumentException e){throw e;}catch(Exception e){throw new IllegalArgumentException("IMPORT_FILE_UNREADABLE");}
    }
}
