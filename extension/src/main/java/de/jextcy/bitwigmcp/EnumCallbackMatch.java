package de.jextcy.bitwigmcp;
import com.bitwig.extension.controller.api.*;
import java.util.*;
import java.util.function.Supplier;

/** The public enum definition disambiguates callback/getter ID casing.
 * Exact callback equality stays unchanged. No display-name/toString/default mapping. */
final class EnumCallbackMatch {
    interface Getter { <T>T get(String api,Supplier<T> call); }
    static boolean id(Object value){return value instanceof String s&&s.matches("[A-Za-z][A-Za-z0-9_]{0,63}");}
    static String folded(String value){return value.toUpperCase(Locale.ROOT);}
    static boolean exactId(Object value){return value instanceof String s&&s.matches("[A-Za-z][A-Za-z0-9_-]{0,63}");}
    /** No heuristic aliases: both exact public ID lookups must identify one fixed declared value. */
    static Map<String,Object> exactDefinition(EnumValue value,Object callback,Object current,Getter getter,Object[] receivers){
        return exactDefinition(value,callback,current,getter,receivers,new LinkedHashMap<>());
    }
    /** Passive facts from the existing guarded calls only. Never inspect a receiver or call an API for diagnostics. */
    static Map<String,Object> exactDefinition(EnumValue value,Object callback,Object current,Getter getter,Object[] receivers,Map<String,Object> diagnostic){
        diagnostic.clear();diagnostic.put("diagnosticOnly",true);diagnostic.put("additionalPublicApiCalls",0);diagnostic.put("completed",false);diagnostic.put("stage","INPUT_IDS");
        if(!exactId(callback)||!exactId(current)||Objects.equals(callback,current))return null;
        diagnostic.put("stage","ENUM_DEFINITION_GETTER");
        EnumDefinition definition=getter.get("EnumValue.enumDefinition()",value::enumDefinition);diagnostic.put("definitionGetterReturned",true);diagnostic.put("definitionPresent",definition!=null);if(definition==null)return null;
        diagnostic.put("stage","FIXED_DEFINITION_RECEIVER");diagnostic.put("definitionReceiverPreviouslyBound",receivers[0]!=null);diagnostic.put("definitionReceiverMatches",receivers[0]==null||receivers[0]==definition);
        if(receivers[0]!=null)TrackBankWindow.need(receivers[0]==definition,"STALE_TARGET");
        diagnostic.put("stage","VALUE_COUNT_GETTER");
        int count=getter.get("EnumDefinition.getValueCount()",definition::getValueCount);diagnostic.put("valueCountGetterReturned",true);diagnostic.put("valueCountInRange",count>=1&&count<=32);if(count<1||count>32)return null;diagnostic.put("valueCount",count);
        diagnostic.put("stage","CALLBACK_ID_LOOKUP");
        EnumValueDefinition callbackValue=getter.get("EnumDefinition.valueDefinitionFor(callbackId)",()->definition.valueDefinitionFor((String)callback));
        diagnostic.put("callbackLookupReturned",true);diagnostic.put("callbackLookupPresent",callbackValue!=null);diagnostic.put("stage","GETTER_ID_LOOKUP");
        EnumValueDefinition getterValue=getter.get("EnumDefinition.valueDefinitionFor(getterId)",()->definition.valueDefinitionFor((String)current));
        diagnostic.put("getterLookupReturned",true);diagnostic.put("getterLookupPresent",getterValue!=null);diagnostic.put("exactLookupsSameNonNullReceiver",callbackValue!=null&&callbackValue==getterValue);diagnostic.put("stage","EXACT_LOOKUP_RECEIVER_CHECK");
        if(callbackValue==null||callbackValue!=getterValue)return null;
        diagnostic.put("stage","FIXED_VALUE_RECEIVER");diagnostic.put("valueReceiverMatches",receivers[1]==null||receivers[1]==callbackValue);
        if(receivers[1]!=null)TrackBankWindow.need(receivers[1]==callbackValue,"STALE_TARGET");
        diagnostic.put("stage","VALUE_DEFINITION_OWNER_GETTER");
        TrackBankWindow.need(getter.get("EnumValueDefinition.enumDefinition()",callbackValue::enumDefinition)==definition,"STALE_TARGET");
        diagnostic.put("valueDefinitionOwnerMatches",true);diagnostic.put("stage","VALUE_INDEX_GETTER");
        int index=getter.get("EnumValueDefinition.getValueIndex()",callbackValue::getValueIndex);
        diagnostic.put("indexGetterReturned",true);diagnostic.put("valueIndexInRange",index>=0&&index<count);if(index>=0&&index<count)diagnostic.put("valueIndex",index);diagnostic.put("stage","CANONICAL_ID_GETTER");
        String canonical=getter.get("EnumValueDefinition.getId()",callbackValue::getId);
        diagnostic.put("canonicalIdGetterReturned",true);diagnostic.put("canonicalIdBounded",exactId(canonical));diagnostic.put("canonicalMatchesOneInput",Objects.equals(canonical,callback)||Objects.equals(canonical,current));diagnostic.put("stage","DECLARED_VALUE_METADATA_CHECK");
        if(index<0||index>=count||!exactId(canonical)||!canonical.equals(callback)&&!canonical.equals(current))return null;
        diagnostic.put("stage","FIXED_DECLARED_METADATA");
        if(receivers[2]!=null)TrackBankWindow.need(Objects.equals(receivers[2],count)&&Objects.equals(receivers[3],index)&&Objects.equals(receivers[4],canonical),"STALE_TARGET");
        diagnostic.put("stage","DECLARED_INDEX_RECEIVER_GETTER");
        TrackBankWindow.need(getter.get("EnumDefinition.valueDefinitionAt(int)",()->definition.valueDefinitionAt(index))==callbackValue,"STALE_TARGET");
        diagnostic.put("declaredIndexReceiverMatches",true);diagnostic.put("stage","DEFINITION_RECHECK");
        TrackBankWindow.need(getter.get("EnumValue.enumDefinition()",value::enumDefinition)==definition,"STALE_TARGET");
        diagnostic.put("stage","VALUE_COUNT_RECHECK");
        TrackBankWindow.need(getter.get("EnumDefinition.getValueCount()",definition::getValueCount)==count,"STALE_TARGET");
        diagnostic.put("stage","CALLBACK_LOOKUP_RECHECK");
        TrackBankWindow.need(getter.get("EnumDefinition.valueDefinitionFor(callbackId)",()->definition.valueDefinitionFor((String)callback))==callbackValue,"STALE_TARGET");
        diagnostic.put("stage","GETTER_LOOKUP_RECHECK");
        TrackBankWindow.need(getter.get("EnumDefinition.valueDefinitionFor(getterId)",()->definition.valueDefinitionFor((String)current))==callbackValue,"STALE_TARGET");
        diagnostic.put("stage","INDEX_AND_CANONICAL_RECHECK");
        TrackBankWindow.need(getter.get("EnumValueDefinition.getValueIndex()",callbackValue::getValueIndex)==index&&Objects.equals(getter.get("EnumValueDefinition.getId()",callbackValue::getId),canonical),"STALE_TARGET");
        diagnostic.put("stage","ENUM_VALUE_RECHECK");
        TrackBankWindow.need(Objects.equals(getter.get("EnumValue.get()",value::get),current),"STALE_TARGET");
        diagnostic.put("stage","EXACT_DECLARATION_VERIFIED");diagnostic.put("completed",true);
        receivers[0]=definition;receivers[1]=callbackValue;receivers[2]=count;receivers[3]=index;receivers[4]=canonical;Map<String,Object> proof=new LinkedHashMap<>();proof.put("mode","exact_public_enum_definition_lookup");proof.put("callbackId",callback);proof.put("getterId",current);proof.put("canonicalId",canonical);proof.put("valueIndex",index);proof.put("valueCount",count);proof.put("exactLookupsSameReceiver",true);proof.put("declaredIndexReceiverVerified",true);proof.put("definitionReceiverStable",true);proof.put("exactLookupsRechecked",true);proof.put("getterRechecked",true);return Map.copyOf(proof);
    }
    static Map<String,Object> match(EnumValue value,Object callback,Object current,Getter getter){
        if(!id(callback)||!id(current)||Objects.equals(callback,current)||!folded((String)callback).equals(folded((String)current)))return null;
        EnumDefinition definition=getter.get("EnumValue.enumDefinition()",value::enumDefinition);
        if(definition==null)return null;
        int count=getter.get("EnumDefinition.getValueCount()",definition::getValueCount);
        if(count<1||count>32)return null;
        List<String> ids=new ArrayList<>();List<EnumValueDefinition> receivers=new ArrayList<>();Set<String> unique=new HashSet<>();String canonical=null;
        for(int i=0;i<count;i++){
            final int index=i;EnumValueDefinition item=getter.get("EnumDefinition.valueDefinitionAt(int)",()->definition.valueDefinitionAt(index));
            if(item==null)return null;
            int actualIndex=getter.get("EnumValueDefinition.getValueIndex()",item::getValueIndex);
            String identifier=getter.get("EnumValueDefinition.getId()",item::getId);
            if(actualIndex!=i||!id(identifier)||!unique.add(folded(identifier)))return null;
            if(folded(identifier).equals(folded((String)current)))canonical=identifier;
            ids.add(identifier);receivers.add(item);
        }
        if(canonical==null)return null;
        TrackBankWindow.need(getter.get("EnumValue.enumDefinition()",value::enumDefinition)==definition,"STALE_TARGET");
        TrackBankWindow.need(getter.get("EnumDefinition.getValueCount()",definition::getValueCount)==count,"STALE_TARGET");
        for(int i=0;i<count;i++){
            final int index=i;EnumValueDefinition item=receivers.get(i);
            TrackBankWindow.need(getter.get("EnumDefinition.valueDefinitionAt(int)",()->definition.valueDefinitionAt(index))==item,"STALE_TARGET");
            TrackBankWindow.need(Objects.equals(getter.get("EnumValueDefinition.getId()",item::getId),ids.get(i)),"STALE_TARGET");
        }
        TrackBankWindow.need(Objects.equals(getter.get("EnumValue.get()",value::get),current),"STALE_TARGET");
        return Map.of("mode","unique_public_enum_id_case_match","getterId",current,"callbackId",callback,"canonicalId",canonical,"declaredIds",List.copyOf(ids));
    }
}
