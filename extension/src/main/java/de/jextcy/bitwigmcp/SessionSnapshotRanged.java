package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.RangedValue;
import com.google.gson.JsonObject;
import java.util.*;

/** Snapshot composition of existing observed reads and explicit later-tick ranged getter proofs. */
final class SessionSnapshotRanged {
    static final class Read {
        final String path;final CommandEvidence.Frame evidence;RangedGetterState.Operation operation;
        Map<String,Object> failure;boolean done;
        Read(String p){path=p;JsonObject q=new JsonObject();q.addProperty("op","rangedValue");q.addProperty("path",p);evidence=new CommandEvidence.Frame(q);}
        void failed(Exception error){String code=error.getMessage()==null?"":error.getMessage().split(":",2)[0];if(!(error instanceof IllegalArgumentException)||!Set.of("STALE_TARGET","VALUE_NOT_SUBSCRIBED","VALUE_GETTER_INVALID","VALUE_INTEREST_NOT_PROVEN","VALUE_DISPLAY_BINDING_UNAVAILABLE","VALUE_NOT_RANGED","OBSERVATION_NOT_READY","TARGET_NOT_FOUND","HANDLE_NOT_FOUND","PROJECT_NOT_READY").contains(code))code="READBACK_FAILED";failure=evidence.failure(code,error.getClass().getSimpleName());done=true;}
        Map<String,Object> result(){return failure!=null?failure:operation.result();}
    }
    static final class Operation {
        final Graph g;final JsonObject request;final Map<String,Object> initial,registry,identity;
        final Map<String,String> contexts=new LinkedHashMap<>();final Map<String,Long> witnessRevisions=new LinkedHashMap<>();
        final List<Read> reads=new ArrayList<>();final long rootRevision,nameRevision;boolean stale;
        Operation(Graph graph,JsonObject r,long tick){
            g=graph;request=r.deepCopy();initial=SessionSnapshot.read(g,r);registry=new LinkedHashMap<>(g.nodes);
            identity=initial.get("projectIdentity") instanceof Map<?,?> m?copy(m):Map.of();
            rootRevision=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L);nameRevision=g.revisions.getOrDefault("application.projectName",0L);
            if(!(initial.get("entries") instanceof List<?> entries))return;
            for(Object raw:entries){Map<?,?> entry=(Map<?,?>)raw;String path=(String)entry.get("target");
                if(entry.get("sample") instanceof Map<?,?> sample&&sample.get("context") instanceof String context)contexts.put(path,context);
                if(entry.get("absenceEvidence") instanceof Map<?,?> witness){
                    witness(witness,"existsPath","existsObservedRevision");witness(witness,"existsPath","observedRevision");witness(witness,"contentPath","contentObservedRevision");
                }
                if(!(entry.get("error") instanceof Map<?,?> error)||!"OBSERVATION_NOT_READY".equals(error.get("code"))||!(Graph.valueObject(registry.get(path)) instanceof RangedValue))continue;
                Read read=new Read(path);reads.add(read);JsonObject q=new JsonObject();q.addProperty("op","rangedValue");q.addProperty("path",path);
                try{guard();read.operation=new RangedGetterState.Operation(g,q,tick,read.evidence);guard();}
                catch(Exception failure){read.failed(failure);if("STALE_TARGET".equals(SessionSnapshot.code(failure)))stale=true;}
                if(stale)break;
            }
        }
        static Map<String,Object> copy(Map<?,?> map){Map<String,Object> out=new LinkedHashMap<>();map.forEach((k,v)->out.put((String)k,v));return out;}
        void witness(Map<?,?> evidence,String pathKey,String revisionKey){if(evidence.get(pathKey) instanceof String path&&evidence.get(revisionKey) instanceof Number revision)witnessRevisions.put(path,revision.longValue());}
        boolean pending(){return !stale&&reads.stream().anyMatch(read->!read.done);}
        void guard(){
            if(stale)throw new IllegalArgumentException("STALE_TARGET");
            try{
                if(!registry.keySet().equals(g.nodes.keySet())||registry.entrySet().stream().anyMatch(e->g.nodes.get(e.getKey())!=e.getValue())||rootRevision!=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L)||nameRevision!=g.revisions.getOrDefault("application.projectName",0L)||!identity.equals(ProjectIdentity.snapshot(g)))throw new IllegalArgumentException("STALE_TARGET");
                for(var e:contexts.entrySet())if(!e.getValue().equals(g.context(e.getKey())))throw new IllegalArgumentException("STALE_TARGET");
                for(var e:witnessRevisions.entrySet())if(e.getValue()!=g.revisions.getOrDefault(e.getKey(),0L).longValue())throw new IllegalArgumentException("STALE_TARGET");
                if(rootRevision!=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L)||nameRevision!=g.revisions.getOrDefault("application.projectName",0L)||!identity.equals(ProjectIdentity.snapshot(g)))throw new IllegalArgumentException("STALE_TARGET");
            }catch(Exception failure){stale=true;throw new IllegalArgumentException("STALE_TARGET");}
        }
        boolean advance(long tick){
            if(stale)return true;try{guard();}catch(Exception failure){return true;}
            for(Read read:reads){if(read.done)continue;
                try{read.done=read.operation.advance(tick);if(read.operation.stale)stale=true;}
                catch(Exception failure){read.failed(failure);if("STALE_TARGET".equals(SessionSnapshot.code(failure)))stale=true;}
                if(stale)return true;
            }
            try{guard();}catch(Exception failure){return true;}return !pending();
        }
        Map<String,Object> result(){
            if(reads.isEmpty())return initial;
            if(!stale)try{guard();}catch(Exception ignored){}
            Map<String,Map<String,Object>> proofs=new LinkedHashMap<>();
            for(Read read:reads){Map<String,Object> proof=read.result();proofs.put(read.path,proof);if(read.operation!=null&&read.operation.stale)stale=true;}
            if(stale)return staleResult(proofs);
            // Refresh observed entries at completion; every sample keeps its own readAt and scope.
            Map<String,Object> out=SessionSnapshot.read(g,request);
            try{guard();}catch(Exception failure){return staleResult(proofs);}
            if(!(out.get("entries") instanceof List<?> entries))return out;
            Map<String,Object> values=new LinkedHashMap<>();List<Object> merged=new ArrayList<>();int failed=0,unavailable=0,readbacks=0;
            for(Object raw:entries){Map<String,Object> entry=copy((Map<?,?>)raw);String path=(String)entry.get("target");Map<String,Object> proof=proofs.get(path);
                if(proof!=null){
                    entry.remove("sample");entry.remove("absenceEvidence");entry.remove("error");entry.put("getterReadback",proof);
                    boolean verified=Boolean.TRUE.equals(proof.get("verified"));entry.put("verified",verified);
                    entry.put("state",verified?"PUBLIC_RANGED_GETTERS_READ":"VALUE_NOT_VERIFIED");
                    if(verified){
                        Map<String,Object> sample=copy((Map<?,?>)proof.get("data"));sample.put("value",sample.get("normalized"));sample.put("context",proof.get("context"));sample.put("target",path);sample.put("source","actual_public_ranged_getters");
                        entry.put("observedRevision",sample.get("observedRevision"));entry.put("sample",sample);values.put(path,sample);readbacks++;
                    }else{entry.put("error",proof.getOrDefault("error",Map.of("code",proof.get("state"),"message","Spätere numerische Getter nicht bestätigt.")));failed++;}
                }else if(Boolean.TRUE.equals(entry.get("verified")))values.put(path,entry.get("sample"));
                else if(Set.of("TARGET_NOT_PRESENT","CLIP_CONTENT_NOT_PRESENT").contains(entry.get("state")))unavailable++;
                else failed++;
                merged.add(entry);
            }
            Map<String,Object> coverage=copy((Map<?,?>)out.get("coverage"));coverage.put("valuesRead",values.size());coverage.put("unavailableTargets",unavailable);coverage.put("failedValues",failed);coverage.put("allPresentValuesInPageVerified",failed==0);coverage.put("rangedGetterReadbacks",readbacks);coverage.put("rangedGetterAttempts",reads.size());
            out.put("data",values);out.put("entries",merged);out.put("coverage",coverage);out.put("success",failed==0);out.put("verified",failed==0);out.put("state",failed==0?"REGISTERED_VALUE_WINDOW_READ":"SNAPSHOT_INCOMPLETE");out.put("executed",false);out.put("executionScope","project_mutation_only");out.put("readAt",System.currentTimeMillis());out.put("observerRevisionCreated",false);out.put("verifiedScope","observed_public_values_and_explicit_two_later_tick_ranged_getters_with_stable_page_binding");
            if(failed==0)out.remove("error");else out.put("error",Map.of("code","SNAPSHOT_INCOMPLETE","message","Einzelne registrierte Werte nicht bestätigt; Getter-/Coverage-Belege prüfen."));
            addEvidence(out,proofs);try{guard();}catch(Exception failure){return staleResult(proofs);}return out;
        }
        Map<String,Object> staleResult(Map<String,Map<String,Object>> proofs){Map<String,Object> out=new LinkedHashMap<>(Extension.error("STALE_TARGET","Projekt-/Registry-/Zielbindung während Snapshot geändert; keine Teilwerte veröffentlichen."));out.put("executed",false);out.put("executionScope","project_mutation_only");out.put("observerRevisionCreated",false);addEvidence(out,proofs);return out;}
        void addEvidence(Map<String,Object> out,Map<String,Map<String,Object>> proofs){
            out.put("rangedGetterReadbacks",proofs);out.put("getterEnteredApiCalls",reads.stream().mapToInt(r->r.evidence.entered).sum());out.put("getterReturnedApiCalls",reads.stream().mapToInt(r->r.evidence.returned).sum());
            boolean unknown=proofs.values().stream().anyMatch(p->Boolean.TRUE.equals(p.get("executionUnknown")));out.put("getterExecutionUnknown",unknown);out.put("executionUnknown",unknown);out.put("noAutomaticRetry",unknown);
        }
    }
}
