package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.lang.reflect.Method;
import java.util.*;

/** MIDI channel voice messages only. Invalid SysEx must never reach the API. */
final class MidiMessages {
    record Message(int status,int data1,int data2,String sysex) {
        boolean isSysex(){return sysex!=null;}
        Map<String,Object> summary(){return isSysex()?Map.of("type","sysex","bytes",sysex.length()/2):Map.of("type","short","status",status,"data1",data1,"data2",data2,"channel",status&15);}
    }
    static int number(JsonObject r,String key,int min,int max){return MethodArguments.integer(r.get(key),min,max).intValue();}
    static void keys(JsonObject r,String... keys){if(!r.keySet().equals(Set.of(keys)))throw new IllegalArgumentException("INVALID_MIDI_MESSAGE");}
    static Message shortMessage(int status,int first,int second){
        if(status<0x80||status>0xEF||first<0||first>127||second<0||second>127||Set.of(0xC0,0xD0).contains(status&0xF0)&&second!=0)throw new IllegalArgumentException("INVALID_MIDI_MESSAGE");
        return new Message(status,first,second,null);
    }
    static String sysex(String hex){
        if(hex==null||hex.length()<6||hex.length()>8192||(hex.length()&1)!=0||!hex.matches("[0-9a-fA-F]+"))throw new IllegalArgumentException("INVALID_SYSEX");
        String value=hex.toUpperCase(Locale.ROOT);
        if(!value.startsWith("F0")||!value.endsWith("F7"))throw new IllegalArgumentException("INVALID_SYSEX");
        for(int i=2;i<value.length()-2;i+=2)if(Integer.parseInt(value.substring(i,i+2),16)>127)throw new IllegalArgumentException("INVALID_SYSEX");
        if(value.startsWith("F000")&&value.length()<10)throw new IllegalArgumentException("INVALID_SYSEX");
        return value;
    }
    static Message compile(JsonObject r){
        String type=Extension.str(r,"type","");
        if(type.equals("sysex")){keys(r,"type","hex");return new Message(0,0,0,sysex(MethodArguments.string(r.get("hex"))));}
        if(type.equals("raw")){keys(r,"type","status","data1","data2");return shortMessage(number(r,"status",128,239),number(r,"data1",0,127),number(r,"data2",0,127));}
        int channel=number(r,"channel",0,15),first,second,status;
        switch(type){
            case "noteOn","noteOff"->{keys(r,"type","channel","note","velocity");status=type.equals("noteOn")?0x90:0x80;first=number(r,"note",0,127);second=number(r,"velocity",0,127);}
            case "cc"->{keys(r,"type","channel","controller","value");status=0xB0;first=number(r,"controller",0,127);second=number(r,"value",0,127);}
            case "pitchBend"->{keys(r,"type","channel","value");status=0xE0;int value=number(r,"value",0,16383);first=value&127;second=value>>7;}
            case "channelPressure"->{keys(r,"type","channel","value");status=0xD0;first=number(r,"value",0,127);second=0;}
            case "polyPressure"->{keys(r,"type","channel","note","value");status=0xA0;first=number(r,"note",0,127);second=number(r,"value",0,127);}
            case "programChange"->{keys(r,"type","channel","program");status=0xC0;first=number(r,"program",0,127);second=0;}
            default->throw new IllegalArgumentException("INVALID_MIDI_MESSAGE");
        }
        return shortMessage(status|channel,first,second);
    }
    static boolean sendingMethod(Method m){return m.getDeclaringClass()==MidiOut.class&&Set.of("sendMidi","sendSysex","sendSysexBytes").contains(m.getName())||m.getDeclaringClass()==NoteInput.class&&m.getName().equals("sendRawMidiEvent");}
}
