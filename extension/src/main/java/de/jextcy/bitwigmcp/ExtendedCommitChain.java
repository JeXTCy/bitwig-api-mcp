package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;

/** Dedicated metadata-only bank created during init; never a runtime factory or legacy bank retarget. */
final class ExtendedCommitChain {
    static final String PATH="browserCommitChain";
    static final int CAPACITY=128;
    record Bindings(CursorTrack owner,PinnableCursorDevice probe,DeviceBank bank) {}
    static void install(Graph g,CursorTrack owner,PinnableCursorDevice probe){
        g.extendedCommitChain=null;
        try{
            DeviceBank bank=owner.createDeviceBank(CAPACITY);if(bank==null||bank.getCapacityOfBank()!=CAPACITY)throw new IllegalArgumentException("CAPACITY_MISMATCH");
            g.register(PATH,bank,0);g.register(PATH+".exists",bank.exists(),0);g.register(PATH+".itemCount",bank.itemCount(),0);g.register(PATH+".scrollPosition",bank.scrollPosition(),0);
            for(int i=0;i<CAPACITY;i++){Object slot=bank.getItemAt(i);if(!(slot instanceof Device d))throw new IllegalArgumentException("DEVICE_BINDING_MISMATCH");String p=PATH+"."+i;g.register(p,d,0);g.register(p+".exists",d.exists(),0);g.register(p+".name",d.name(),0);g.register(p+".position",d.position(),0);g.register(p+".deviceType",d.deviceType(),0);g.register(p+".isEnabled",d.isEnabled(),0);g.register("deviceProbe.equals."+p,probe.createEqualsValue(d),0);}
            if(g.nodes.get(PATH)!=bank)throw new IllegalArgumentException("PARTIAL_BINDING");for(String key:new String[]{"exists","itemCount","scrollPosition"})if(!g.nodes.containsKey(PATH+"."+key))throw new IllegalArgumentException("PARTIAL_BINDING");for(int i=0;i<CAPACITY;i++)for(String key:BrowserDeviceCommit.ITEM)if(!g.nodes.containsKey(PATH+"."+i+"."+key))throw new IllegalArgumentException("PARTIAL_BINDING");
            for(int i=0;i<CAPACITY;i++)if(!g.nodes.containsKey("deviceProbe.equals."+PATH+"."+i))throw new IllegalArgumentException("PARTIAL_BINDING");
            g.extendedCommitChain=new Bindings(owner,probe,bank);
        }catch(Exception error){g.initializationWarnings.add("BROWSER_COMMIT_EXTENDED_BINDING_UNAVAILABLE");}
    }
    static void require(Graph g){Bindings b=g.extendedCommitChain;if(b==null)throw new IllegalArgumentException("EXTENDED_COMMIT_CHAIN_UNAVAILABLE");if(g.nodes.get("cursorTrack")!=b.owner||g.nodes.get("deviceProbe")!=b.probe||g.nodes.get(PATH)!=b.bank)throw new IllegalArgumentException("STALE_TARGET");}
}
