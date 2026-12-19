package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.CursorRemoteControlsPage;
import java.util.*;
import java.util.regex.*;

/** Remote Parameter handles are mappings within a page, never stable device parameters. */
final class RemoteControlScopes {
    static final Pattern BANK=Pattern.compile("^(devices\\.\\d+\\.remote)(?:\\..*)?$");
    static void append(Graph g,List<Object> parts,String path){
        Matcher match=BANK.matcher(path);if(!match.matches())return;
        String base=match.group(1);if(!(g.nodes.get(base) instanceof CursorRemoteControlsPage))return;
        List<Object> page=new ArrayList<>(List.of("remotePageOwner",base));
        // The index setter's target remains the same object after a legitimate page change.
        // Its preconditions still compare the old index and revision before dispatch.
        for(String key:List.of("pageNames","pageCount","selectedPageIndex")){
            if(path.equals(base+".selectedPageIndex")&&key.equals("selectedPageIndex"))continue;
            String value=base+"."+key;page.add(List.of(key,g.read(value,"normalized"),g.revisions.getOrDefault(value,0L)));
        }
        parts.add(page);
        Matcher parameter=Pattern.compile("^"+Pattern.quote(base)+"\\.([0-7])(?:\\..*)?$").matcher(path);
        if(parameter.matches()){
            String owner=base+"."+parameter.group(1);
            for(String key:List.of("exists","name")){
                String value=owner+"."+key;if(g.nodes.containsKey(value))parts.add(List.of("remoteParameterIdentity",value,g.read(value,"normalized"),g.revisions.getOrDefault(value,0L)));
            }
        }
    }
}
