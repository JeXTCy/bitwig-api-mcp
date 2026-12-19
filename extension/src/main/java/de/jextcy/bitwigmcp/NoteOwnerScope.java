package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import java.util.*;

/** Init-owned parent for the pinned note clip. Never creates or repairs a
 * cursor at request time. Observed change epochs retain ABA without treating
 * repeated identical callbacks as a new owner. No callback is fabricated.
 */
final class NoteOwnerScope {
    static final String OWNER="noteOwner";
    static boolean path(String path){return path.equals("clip")||path.startsWith("clip.")||path.equals(OWNER)||path.startsWith(OWNER+".");}
    static void need(boolean value,String code){if(!value)throw new IllegalArgumentException(code);}
    static final class Binding {
        final Graph graph;final CursorTrack owner,navigation;final PinnableCursorClip clip;
        final Track clipTrack;final ClipLauncherSlot slot;final String generation=UUID.randomUUID().toString();
        final Map<String,TrackBankWindow.Observed> values=new LinkedHashMap<>();
        Binding(Graph g,CursorTrack owner,CursorTrack navigation,PinnableCursorClip clip){
            this.graph=g;this.owner=owner;this.navigation=navigation;this.clip=clip;
            need(owner!=null&&navigation!=null&&owner!=navigation&&clip!=null,"INVALID_TARGET");
            clipTrack=clip.getTrack();slot=clip.clipLauncherSlot();
            g.register(OWNER,owner,0);
            for(var entry:references().entrySet()){
                g.register(entry.getKey(),entry.getValue(),0);
                values.put(entry.getKey(),new TrackBankWindow.Observed(g,entry.getKey(),entry.getValue(),()->{}));
            }
            fixed();
        }
        Map<String,Object> references(){
            Map<String,Object> refs=new LinkedHashMap<>();
            refs.put(OWNER+".exists",graph.inspectApi(OWNER+".exists","CursorTrack.exists()",owner::exists));refs.put(OWNER+".channelId",graph.inspectApi(OWNER+".channelId","Channel.channelId()",owner::channelId));refs.put(OWNER+".isPinned",graph.inspectApi(OWNER+".isPinned","PinnableCursor.isPinned()",owner::isPinned));
            refs.put("clip.exists",graph.inspectApi("clip.exists","ObjectProxy.exists()",clip::exists));refs.put("clip.isPinned",graph.inspectApi("clip.isPinned","PinnableCursor.isPinned()",clip::isPinned));
            refs.put("clip.track.exists",graph.inspectApi("clip.track.exists","Track.exists()",clipTrack::exists));refs.put("clip.track.channelId",graph.inspectApi("clip.track.channelId","Track.channelId()",clipTrack::channelId));
            refs.put("clip.clipLauncherSlot.exists",graph.inspectApi("clip.clipLauncherSlot.exists","ObjectProxy.exists()",slot::exists));refs.put("clip.clipLauncherSlot.sceneIndex",graph.inspectApi("clip.clipLauncherSlot.sceneIndex","ClipLauncherSlot.sceneIndex()",slot::sceneIndex));
            refs.put("clip.clipLauncherSlot.name",graph.inspectApi("clip.clipLauncherSlot.name","ClipLauncherSlot.name()",slot::name));refs.put("clip.clipLauncherSlot.hasContent",graph.inspectApi("clip.clipLauncherSlot.hasContent","ClipLauncherSlot.hasContent()",slot::hasContent));
            return refs;
        }
        void fixed(){
            Track currentTrack=graph.inspectApi("clip.track","Clip.getTrack()",clip::getTrack);ClipLauncherSlot currentSlot=graph.inspectApi("clip.clipLauncherSlot","Clip.clipLauncherSlot()",clip::clipLauncherSlot);
            need(graph.nodes.get(OWNER)==owner&&graph.nodes.get("cursorTrack")==navigation&&graph.nodes.get("clip")==clip&&currentTrack==clipTrack&&currentSlot==slot,"STALE_TARGET");
            var refs=references();for(var e:values.entrySet())need(graph.nodes.get(e.getKey())==e.getValue().ref&&refs.get(e.getKey())==e.getValue().ref,"STALE_TARGET");
        }
        List<Object> frame(boolean parentOnly){return frame(parentOnly,false);}
        List<Object> frame(boolean parentOnly,boolean renameAnchor){
            fixed();List<Object> out=new ArrayList<>();out.add(generation);
            for(var o:values.values()){
                if(parentOnly&&!o.path.startsWith(OWNER+"."))continue;
                need(o.epoch>0,"OBSERVATION_NOT_READY");long epoch=o.changeEpoch;
                Object current=graph.read(o.path,"normalized");
                need(o.changeEpoch==epoch&&Objects.equals(current,o.value),"STALE_TARGET");
                // The name is the requested mutable value only for the exact
                // clip.setName invocation anchor. Its fixed receiver and real
                // callback/getter consistency remain checked above and below.
                if(renameAnchor&&o.path.equals("clip.clipLauncherSlot.name"))out.add(List.of(o.path,"requested_mutable_name_receiver_retained"));
                else out.add(List.of(o.path,current,epoch));
            }
            fixed();return out;
        }
        void bound(){
            frame(false);
            Object id=graph.read(OWNER+".channelId","normalized");
            need(id instanceof String text&&!text.isBlank()&&Objects.equals(id,graph.read("clip.track.channelId","normalized")),"STALE_TARGET");
            for(String p:List.of(OWNER+".exists","clip.exists","clip.isPinned","clip.track.exists","clip.clipLauncherSlot.exists","clip.clipLauncherSlot.hasContent"))need(Boolean.TRUE.equals(graph.read(p,"normalized")),"STALE_TARGET");
        }
    }
    static void install(Graph g,CursorTrack owner,CursorTrack navigation,PinnableCursorClip clip){
        need(!g.noteOwnerInitAttempted,"INVALID_TARGET");g.noteOwnerInitAttempted=true;
        try{g.noteOwnerBinding=new Binding(g,owner,navigation,clip);}
        catch(RuntimeException error){g.noteOwnerBinding=null;g.initializationWarnings.add("NOTE_OWNER_BINDING_UNAVAILABLE");}
    }
    static Binding required(Graph g){need(g.noteOwnerBinding!=null,"OBSERVATION_NOT_READY");return g.noteOwnerBinding;}
    static void context(Graph g,List<Object> parts,String path){
        context(g,parts,path,false);
    }
    static void context(Graph g,List<Object> parts,String path,boolean renameAnchor){
        Binding b=required(g);boolean parentOnly=path.startsWith(OWNER)||path.equals("clip.isPinned");
        parts.add(List.of("independentNoteOwner",b.frame(parentOnly,renameAnchor)));
    }
    static void bound(Graph g,PinnableCursorClip clip){
        if(!g.noteOwnerInitAttempted)return; // Standalone legacy object fixtures retain their old contract.
        Binding b=required(g);need(b.clip==clip,"STALE_TARGET");b.bound();
    }
    static final class Selection {
        final Binding binding;final String target;final Track destination;
        boolean sent,dispatched,ready;int matching;List<Object> locked;
        Selection(Binding b,String target){binding=b;this.target=target;destination=b.navigation;}
        void guard(){
            need(binding.graph.noteOwnerBinding==binding,"STALE_TARGET");var current=binding.frame(true);
            if(locked!=null)need(locked.equals(current),"STALE_TARGET");
        }
        boolean advance(NoteBindingNavigation nav,Runnable unpinnedGuard){
            guard();Binding b=binding;
            need(Objects.equals(b.graph.read("cursorTrack.channelId","normalized"),target),"STALE_TARGET");
            var current=b.frame(true);
            boolean targetReady=Boolean.TRUE.equals(b.graph.read(OWNER+".exists","normalized"))&&Objects.equals(b.graph.read(OWNER+".channelId","normalized"),target);
            if(!sent){sent=true;if(!targetReady){nav.call(unpinnedGuard,OWNER,"CursorTrack.selectChannel",()->{dispatched=true;b.owner.selectChannel(destination);});return false;}}
            if(!targetReady)return false;
            if(locked==null){locked=current;matching=1;return false;}
            need(locked.equals(current),"STALE_TARGET");ready=++matching>=2;return ready;
        }
        Map<String,Object> evidence(){return Map.of("policy","independent_named_parent","ownerPath",OWNER,"ownerBindingGeneration",binding.generation,"ownerTarget",target,"parentSelectionDispatched",dispatched,"matchingParentFrames",matching,"independentParent",true);}
    }
    static Selection selection(Graph g,PinnableCursorClip clip,String target){
        if(!g.noteOwnerInitAttempted)return null;
        Binding b=required(g);need(b.clip==clip,"STALE_TARGET");return new Selection(b,target);
    }
}
