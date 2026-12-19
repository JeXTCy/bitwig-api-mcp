package de.jextcy.bitwigmcp;
import java.util.*;

/** Only observed events, never proof that every voice or physical input is idle. */
final class NoteInputActivity {
    final int[][] held=new int[16][128];final boolean[][] pedals=new boolean[16][3];
    long epoch;boolean uncertain;
    synchronized void message(int status,int a,int b,boolean injected){
        epoch++;
        if(!injected&&status>=240&&status<=255&&a>=0&&a<=127&&b>=0&&b<=127)return;
        if(status<128||status>239||a<0||a>127||b<0||b>127){uncertain=true;return;}
        int channel=injected?0:status&15,kind=status&240;
        if(kind==144&&b>0){if(held[channel][a]==Integer.MAX_VALUE)uncertain=true;else held[channel][a]++;}
        else if(kind==128||kind==144){if(held[channel][a]>0)held[channel][a]--;}
        else if(kind==176){int index=a==64?0:a==66?1:a==69?2:-1;if(index>=0)pedals[channel][index]=b>=64;
            if(a==120||a==123)Arrays.fill(held[channel],0);
        }
    }
    synchronized void opaque(){epoch++;}
    synchronized void unknown(){epoch++;uncertain=true;}
    synchronized long epoch(){return epoch;}
    synchronized Map<String,Object> snapshot(){
        long notes=0;int holds=0;for(int[] row:held)for(int n:row)notes+=n;for(boolean[] row:pedals)for(boolean p:row)if(p)holds++;
        return Map.of("epoch",epoch,"heldNoteEvents",notes,"activeHoldPedals",holds,"executionUncertain",uncertain,"completeInputActivityVerified",false);
    }
    synchronized boolean busy(){return uncertain||(long)snapshot().get("heldNoteEvents")>0||(int)snapshot().get("activeHoldPedals")>0;}
}
