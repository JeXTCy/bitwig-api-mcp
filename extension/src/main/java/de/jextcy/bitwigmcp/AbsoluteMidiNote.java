package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.NoteStep;
import com.google.gson.JsonObject;
import java.math.BigDecimal;
import java.util.Map;
import java.util.LinkedHashMap;

/** Absolute-key note contract anchored by documented Clip.scrollToKey(midiNote), which maps that key to y=0. */
final class AbsoluteMidiNote {
    record Target(int channel,int step,int midiNote,int velocity,double duration) {
        int gridY(){return 0;}
        JsonObject gridWrite(){
            JsonObject note=new JsonObject();note.addProperty("channel",channel);note.addProperty("step",step);
            note.addProperty("pitch",gridY());note.addProperty("velocity",velocity);note.addProperty("duration",duration);return note;
        }
        boolean matches(NoteStep note){
            return note.channel()==channel&&note.x()==step&&note.y()==gridY()
                &&note.state().toString().equals("NoteOn")
                &&Math.abs(note.velocity()-velocity/127.0)<=1e-5
                &&Math.abs(note.duration()-duration)<=1e-5;
        }
        Map<String,Object> read(NoteStep note){
            Map<String,Object> value=Notes.read(note);value.put("midiNote",midiNote);
            value.put("midiNoteSource","requested_key_under_documented_scroll_contract");
            value.put("absolutePitchIndependentlyRead",false);return value;
        }
    }
    private AbsoluteMidiNote(){}

    /** Local y=0 readback cannot prove the absolute pitch without an independent origin getter. */
    static Map<String,Object> readbackResult(boolean localCellMatched){
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("success",false);result.put("verified",false);result.put("executed",true);
        result.put("state",localCellMatched?"ABSOLUTE_PITCH_VERIFICATION_UNAVAILABLE":"READBACK_MISMATCH");
        result.put("absolutePitchContractMatched",localCellMatched);
        result.put("absolutePitchIndependentlyRead",false);result.put("localCellReadbackVerified",localCellMatched);
        result.put("error",Map.of("code",localCellMatched?"VERIFICATION_UNAVAILABLE":"READBACK_MISMATCH",
            "message",localCellMatched?"Lokale Notenzelle bestätigt; absolute Tonhöhe nicht unabhängig ausgelesen.":"Lokale Notenzelle nicht vollständig bestätigt.",
            "solution","Zielzustand unabhängig über Bitwig prüfen; kein automatischer Retry oder Rollback."));
        return result;
    }

    static Target parse(JsonObject request){
        int channel=request.has("channel")?integer(request,"channel"):0;
        int step=integer(request,"step"),midiNote=integer(request,"midiNote"),velocity=integer(request,"velocity");
        double duration=request.has("duration")&&request.get("duration").isJsonPrimitive()&&request.getAsJsonPrimitive("duration").isNumber()?request.get("duration").getAsDouble():Double.NaN;
        if(channel<0||channel>15||step<0||step>127||midiNote<0||midiNote>127||velocity<1||velocity>127||!Double.isFinite(duration)||duration<=0)
            throw new IllegalArgumentException("INVALID_NOTE");
        return new Target(channel,step,midiNote,velocity,duration);
    }
    private static int integer(JsonObject request,String field){
        if(!request.has(field)||!request.get(field).isJsonPrimitive()||!request.getAsJsonPrimitive(field).isNumber())throw new IllegalArgumentException("INVALID_NOTE");
        try{return request.get(field).getAsBigDecimal().intValueExact();}catch(ArithmeticException|NumberFormatException error){throw new IllegalArgumentException("INVALID_NOTE");}
    }
}
