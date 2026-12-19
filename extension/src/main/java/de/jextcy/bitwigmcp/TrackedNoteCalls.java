package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.*;

/** Entry/return evidence for the bounded setStep/Velocity/Duration route.
 * Evidence counts describe calls, never target-state or persistence proof. */
final class TrackedNoteCalls {
    static String target(String path,int channel,int step,int pitch){return path+".notes["+channel+":"+step+":"+pitch+"]";}
    static void writeStep(Clip clip,JsonObject note,CommandEvidence.Frame evidence,String path){
        // Convert/validate before entry; malformed values are not API calls.
        int channel=Notes.channel(note),step=note.get("step").getAsInt(),pitch=note.get("pitch").getAsInt(),velocity=note.get("velocity").getAsInt();
        double duration=note.get("duration").getAsDouble();
        if(step<0||step>=128||pitch<0||pitch>127||velocity<1||velocity>127||!Double.isFinite(duration)||duration<=0)throw new IllegalArgumentException("INVALID_NOTE");
        CommandEvidence.dispatch(evidence,target(path,channel,step,pitch),"Clip.setStep(int,int,int,int,double)",()->clip.setStep(channel,step,pitch,velocity,duration));
    }
    static void apply(NoteStep note,JsonObject changes,CommandEvidence.Frame evidence,String path){
        Notes.validate(changes);
        for(var entry:changes.entrySet()){
            String property=entry.getKey();JsonElement value=entry.getValue();
            if(property.equals("velocity")||property.equals("duration")){
                double requested=value.getAsDouble();String target=target(path,note.channel(),note.x(),note.y());
                String method=property.equals("velocity")?"NoteStep.setVelocity(double)":"NoteStep.setDuration(double)";
                CommandEvidence.dispatch(evidence,target,method,()->{if(property.equals("velocity"))note.setVelocity(requested);else note.setDuration(requested);});
            }else{
                // No broad instrumentation claim for the legacy expression routes.
                if(evidence!=null)evidence.beforeUntrackedMutation();
                JsonObject one=new JsonObject();one.add(property,value);Notes.apply(note,one);
            }
        }
    }
    static Map<String,Object> dispatchEdit(Clip clip,List<NoteStep> targets,JsonArray changes,CommandEvidence.Frame evidence,String path){
        try{
            for(int i=0;i<targets.size();i++)apply(targets.get(i),changes.get(i).getAsJsonObject().getAsJsonObject("changes"),evidence,path);
            return Map.of("executed",true,"verified",false,"state","COMMAND_EXECUTED");
        }catch(RuntimeException failure){
            Map<String,Object> result=new LinkedHashMap<>();result.put("success",false);result.put("verified",false);result.put("executed",null);result.put("executionUnknown",true);result.put("state","EXECUTION_UNKNOWN");result.put("noAutomaticRetry",true);
            result.put("error",Map.of("code","EXECUTION_UNKNOWN","message","Ein Noten-API-Aufruf oder seine Argumentprüfung konnte während der Sequenz nicht sicher abgeschlossen werden.","solution","Bereich halten; keine Wiederholung, Rückstellung oder automatische Bereinigung."));return result;
        }
    }
}
