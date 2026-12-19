package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.Value;
import com.bitwig.extension.controller.api.ObjectProxy;
import com.bitwig.extension.controller.api.BooleanValue;
import com.bitwig.extension.controller.api.ClipLauncherSlot;
import com.bitwig.extension.controller.api.ColorValue;
import com.google.gson.*;
import java.util.*;

/** Paged registered public Values, with explicit unavailable/failed entries. No navigation or mutation. */
final class SessionSnapshot {
    /** A real registered observer on the same public proxy, never path/name equivalence. */
    record ObservedExistence(String binding,String path,ObjectProxy proxy,BooleanValue value,long revision) {
        boolean stillFalse(Graph g){
            try{
                if(g.nodes.get(binding)!=proxy||g.nodes.get(path)!=value||g.revisions.getOrDefault(path,0L)!=revision||proxy.exists()!=value)return false;
                boolean absent=!value.get();
                return absent&&g.nodes.get(binding)==proxy&&g.nodes.get(path)==value&&g.revisions.getOrDefault(path,0L)==revision&&proxy.exists()==value;
            }catch(Exception error){return false;}
        }
        Map<String,Object> receipt(){return Map.of("binding",binding,"existsPath",path,"observedRevision",revision,"source","observed_same_object_identity_exists_getter");}
    }
    static Map<ObjectProxy,List<ObservedExistence>> existenceWitnesses(Graph g,Map<String,Object> registry){
        Map<ObjectProxy,List<ObservedExistence>> witnesses=new IdentityHashMap<>();
        for(var e:registry.entrySet()){
            String path=e.getKey();if(!path.endsWith(".exists")||!(e.getValue() instanceof BooleanValue value))continue;
            String binding=path.substring(0,path.length()-7);long revision=g.revisions.getOrDefault(path,0L);
            // Index registry references only; validate the actual accessor when a witness is used.
            if(revision>0&&registry.get(binding) instanceof ObjectProxy proxy)
                witnesses.computeIfAbsent(proxy,k->new ArrayList<>()).add(new ObservedExistence(binding,path,proxy,value,revision));
        }
        return witnesses;
    }
    static ObservedExistence observedAbsentAncestor(Graph g,String path,Map<ObjectProxy,List<ObservedExistence>> witnesses){
        for(String p=path;!p.isEmpty();){
            if(g.nodes.get(p) instanceof ObjectProxy proxy)for(ObservedExistence witness:witnesses.getOrDefault(proxy,List.of()))if(witness.stillFalse(g))return witness;
            int end=p.lastIndexOf('.');if(end<0)break;p=p.substring(0,end);
        }
        return null;
    }
    /** Existing launcher slot is distinct from clip content: no clip color when hasContent is false. */
    record ObservedSlotContent(String binding,String contentPath,ClipLauncherSlot slot,BooleanValue content,long contentRevision,String existsPath,BooleanValue exists,long existsRevision) {
        boolean referencesMatch(Graph g){
            return g.nodes.get(binding)==slot&&g.nodes.get(contentPath)==content&&g.nodes.get(existsPath)==exists
                &&g.revisions.getOrDefault(contentPath,0L)==contentRevision&&g.revisions.getOrDefault(existsPath,0L)==existsRevision
                &&slot.hasContent()==content&&slot.exists()==exists;
        }
        Map<String,Object> receipt(){return Map.of("binding",binding,"contentPath",contentPath,"contentObservedRevision",contentRevision,"existsPath",existsPath,"existsObservedRevision",existsRevision,"source","observed_same_slot_identity_has_content_getter");}
    }
    record ObservedEmptyColor(ObservedSlotContent witness,String path,ColorValue color) {
        boolean stillEmpty(Graph g){
            try{
                if(!witness.referencesMatch(g)||g.nodes.get(path)!=color||witness.slot.color()!=color)return false;
                boolean empty=witness.exists.get()&&!witness.content.get();
                return empty&&witness.referencesMatch(g)&&g.nodes.get(path)==color&&witness.slot.color()==color;
            }catch(Exception error){return false;}
        }
    }
    static Map<ClipLauncherSlot,List<ObservedSlotContent>> contentWitnesses(Graph g,Map<String,Object> registry){
        Map<ClipLauncherSlot,List<ObservedSlotContent>> witnesses=new IdentityHashMap<>();
        for(var e:registry.entrySet()){
            String path=e.getKey();if(!path.endsWith(".hasContent")||!(e.getValue() instanceof BooleanValue content))continue;
            String binding=path.substring(0,path.length()-11),existsPath=binding+".exists";
            long contentRevision=g.revisions.getOrDefault(path,0L),existsRevision=g.revisions.getOrDefault(existsPath,0L);
            if(contentRevision>0&&existsRevision>0&&registry.get(binding) instanceof ClipLauncherSlot slot&&registry.get(existsPath) instanceof BooleanValue exists)
                witnesses.computeIfAbsent(slot,k->new ArrayList<>()).add(new ObservedSlotContent(binding,path,slot,content,contentRevision,existsPath,exists,existsRevision));
        }
        return witnesses;
    }
    static ObservedEmptyColor observedEmptyClipColor(Graph g,String path,Map<ClipLauncherSlot,List<ObservedSlotContent>> witnesses){
        if(!path.endsWith(".color")||!(g.nodes.get(path) instanceof ColorValue color))return null;
        String binding=path.substring(0,path.length()-6);if(!(g.nodes.get(binding) instanceof ClipLauncherSlot slot))return null;
        for(ObservedSlotContent witness:witnesses.getOrDefault(slot,List.of())){
            ObservedEmptyColor proof=new ObservedEmptyColor(witness,path,color);if(proof.stillEmpty(g))return proof;
        }
        return null;
    }
    static String code(Exception e){String s=e.getMessage()==null?"READBACK_FAILED":e.getMessage().split(":",2)[0];return s.matches("[A-Z_]+")?s:"READBACK_FAILED";}
    static int integer(JsonObject r,String key,int fallback){
        if(!r.has(key))return fallback;JsonElement v=r.get(key);
        if(!v.isJsonPrimitive()||!v.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_ARGUMENTS");
        double n=v.getAsDouble();if(!Double.isFinite(n)||n<0||n>Integer.MAX_VALUE||n!=(int)n)throw new IllegalArgumentException("INVALID_ARGUMENTS");return (int)n;
    }
    static Map<String,Object> read(Graph g,JsonObject r){
        Map<String,Object> result=new LinkedHashMap<>();result.put("executed",false);
        try{
            String prefix="";if(r.has("path")){if(!r.get("path").isJsonPrimitive()||!r.getAsJsonPrimitive("path").isString())throw new IllegalArgumentException("INVALID_ARGUMENTS");prefix=r.get("path").getAsString();}
            if(prefix.length()>1024)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            int offset=integer(r,"offset",0),limit=integer(r,"limit",128);if(limit<1||limit>256)throw new IllegalArgumentException("INVALID_ARGUMENTS");
            Map<String,Object> identity=ProjectIdentity.snapshot(g);long rootRevision=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L),nameRevision=g.revisions.getOrDefault("application.projectName",0L);
            Map<String,Object> registry=new LinkedHashMap<>(g.nodes);List<String> paths=new ArrayList<>();
            Map<ObjectProxy,List<ObservedExistence>> witnesses=existenceWitnesses(g,registry);Set<ObservedExistence> usedWitnesses=Collections.newSetFromMap(new IdentityHashMap<>());
            Map<ClipLauncherSlot,List<ObservedSlotContent>> clipWitnesses=contentWitnesses(g,registry);List<ObservedEmptyColor> emptyColors=new ArrayList<>();
            for(var e:registry.entrySet())if(e.getKey().startsWith(prefix)&&Graph.valueObject(e.getValue()) instanceof Value)paths.add(e.getKey());
            Collections.sort(paths);if(!prefix.isEmpty()&&paths.isEmpty())throw new IllegalArgumentException("HANDLE_NOT_FOUND");if(offset>paths.size())throw new IllegalArgumentException("SNAPSHOT_OFFSET_OUT_OF_RANGE");
            int end=(int)Math.min(paths.size(),(long)offset+limit),failed=0,unavailable=0;
            Map<String,Object> values=new LinkedHashMap<>();List<Object> entries=new ArrayList<>();
            for(String path:paths.subList(offset,end)){
                Map<String,Object> entry=new LinkedHashMap<>();entry.put("target",path);entry.put("observedRevision",g.revisions.getOrDefault(path,0L));
                try{
                    ObservedEmptyColor emptyColor=observedEmptyClipColor(g,path,clipWitnesses);
                    if(emptyColor!=null){
                        unavailable++;emptyColors.add(emptyColor);entry.put("state","CLIP_CONTENT_NOT_PRESENT");entry.put("verified",false);entry.put("absenceEvidence",emptyColor.witness.receipt());
                        entry.put("error",Map.of("code","CLIP_CONTENT_NOT_PRESENT","message","Vorhandener Launcher-Slot enthält keinen Clip; keine Clip-Farbe aus einem Defaultwert ableiten."));
                        entries.add(entry);continue;
                    }
                    long revision=g.revisions.getOrDefault(path,0L);String context=g.context(path);Object valueReceiver=Graph.valueObject(g.nodes.get(path));
                    Map<String,Object> value=g.value(path,"normalized");
                    if(g.nodes.get(path)!=registry.get(path)||Graph.valueObject(g.nodes.get(path))!=valueReceiver||revision!=g.revisions.getOrDefault(path,0L)||!context.equals(g.context(path)))throw new IllegalArgumentException("STALE_TARGET");
                    if(value.get("value")==null)throw new IllegalArgumentException("READBACK_UNAVAILABLE");
                    g.json.toJsonTree(value); // Reject non-finite or unserializable samples per entry.
                    entry.put("state","OBSERVED_VALUE_READ");entry.put("verified",true);entry.put("sample",value);values.put(path,value);
                }catch(Exception error){String c=code(error);ObservedExistence witness=c.equals("TARGET_NOT_FOUND")?observedAbsentAncestor(g,path,witnesses):null;boolean absent=witness!=null;if(absent){unavailable++;usedWitnesses.add(witness);entry.put("absenceEvidence",witness.receipt());}else failed++;
                    entry.put("state",absent?"TARGET_NOT_PRESENT":"VALUE_NOT_VERIFIED");entry.put("verified",false);entry.put("error",Map.of("code",c,"message","Registrierten Wert in dieser Zielbindung nicht bestätigt; kein Defaultwert erfunden."));}
                entries.add(entry);
            }
            for(ObservedExistence witness:usedWitnesses)if(!witness.stillFalse(g))throw new IllegalArgumentException("STALE_TARGET");
            for(ObservedEmptyColor proof:emptyColors)if(!proof.stillEmpty(g))throw new IllegalArgumentException("STALE_TARGET");
            if(!registry.keySet().equals(g.nodes.keySet())||registry.entrySet().stream().anyMatch(e->g.nodes.get(e.getKey())!=e.getValue())||!identity.equals(ProjectIdentity.snapshot(g))||rootRevision!=g.revisions.getOrDefault(ProjectIdentity.ROOT+".channelId",0L)||nameRevision!=g.revisions.getOrDefault("application.projectName",0L))throw new IllegalArgumentException("STALE_TARGET");
            Map<String,Object> coverage=new LinkedHashMap<>();coverage.put("prefix",prefix);coverage.put("offset",offset);coverage.put("limit",limit);coverage.put("totalRegisteredValues",paths.size());coverage.put("returnedEntries",entries.size());coverage.put("valuesRead",values.size());coverage.put("unavailableTargets",unavailable);coverage.put("failedValues",failed);coverage.put("nextOffset",end<paths.size()?end:null);coverage.put("completeRegistryPrefixCoverage",offset==0&&end==paths.size());coverage.put("allPresentValuesInPageVerified",failed==0);coverage.put("completeProjectState",false);coverage.put("pageOrder","sorted_registered_value_paths");coverage.put("crossPageAtomic",false);
            result.put("success",failed==0);result.put("verified",failed==0);result.put("state",failed==0?"REGISTERED_VALUE_WINDOW_READ":"SNAPSHOT_INCOMPLETE");result.put("data",values);result.put("entries",entries);result.put("coverage",coverage);result.put("projectIdentity",identity);result.put("atomic",false);result.put("selectionChanged",false);result.put("bankPagingChanged",false);result.put("readAt",System.currentTimeMillis());result.put("verifiedScope","sampled_observed_public_value_page_with_stable_root_registry_and_per_value_context");
            if(failed>0)result.put("error",Map.of("code","SNAPSHOT_INCOMPLETE","message","Einige registrierte Werte im angeforderten Fenster sind nicht bestätigt; Einzelfehler und Coverage prüfen."));
            return result;
        }catch(Exception error){result.putAll(Extension.error(code(error),"Snapshot-Ziel, Projektbindung oder Bereich nicht bestätigt."));return result;}
    }
}
