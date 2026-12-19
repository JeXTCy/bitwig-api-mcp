package de.jextcy.bitwigmcp;

import com.bitwig.extension.controller.api.*;
import com.google.gson.*;
import java.util.Map;
import java.util.Objects;

/** Public setter payload contract. Never invokes a setter or installs an observer. */
final class SetValuePreflight {
    static Map<String,Object> check(Graph graph,String path,JsonElement value,String mode) {
        TrackBankGuards.set(graph,path);
        if(!"normalized".equals(mode)&&!"raw".equals(mode))throw new IllegalArgumentException("INVALID_VALUE: unsupported value mode");
        if(path.startsWith("arrangerClip."))throw new IllegalArgumentException("TARGET_IDENTITY_UNAVAILABLE: arranger cursor has no stable clip addressing in this binding");
        Object object=Graph.valueObject(graph.require(path));
        boolean enumDomainChecked=false;
        if(object instanceof SettableRangedValue) {
            double number=number(value);
            if(!"raw".equals(mode)&&(number<0||number>1))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");
        } else if(object instanceof SettableBooleanValue) {
            if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isBoolean())throw new IllegalArgumentException("INVALID_VALUE: boolean required");
        } else if(object instanceof SettableIntegerValue) {
            double number=number(value);
            if(number!=Math.rint(number)||number<Integer.MIN_VALUE||number>Integer.MAX_VALUE)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE: integer payload outside public setter range");
        } else if(object instanceof SettableDoubleValue) {
            number(value);
        } else if(object instanceof SettableStringValue) {
            string(value);
        } else if(object instanceof SettableEnumValue enumeration) {
            String id=string(value);EnumDefinition definition=enumeration.enumDefinition();
            if(definition!=null){EnumValueDefinition choice=definition.valueDefinitionFor(id);if(choice==null||!Objects.equals(id,choice.getId()))throw new IllegalArgumentException("INVALID_VALUE: enum ID not defined");enumDomainChecked=true;}
        } else if(object instanceof TimeSignatureValue) {
            string(value); // Public API accepts a string; no undocumented grammar is invented.
        } else if(object instanceof SettableColorValue) {
            if(value==null||!value.isJsonArray()||value.getAsJsonArray().size()!=4)throw new IllegalArgumentException("INVALID_VALUE: four color components required");
            for(JsonElement component:value.getAsJsonArray()){double number=number(component);if(number<0||number>1)throw new IllegalArgumentException("VALUE_OUT_OF_RANGE");}
        } else throw new IllegalArgumentException("VALUE_READ_ONLY");
        return Map.of("validationScope","public_setter_json_type_and_exposed_bounds","enumDomainChecked",enumDomainChecked,"semanticDomainGuaranteed",false);
    }
    private static double number(JsonElement value) {
        if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isNumber())throw new IllegalArgumentException("INVALID_VALUE: JSON number required");
        double number=value.getAsDouble();if(!Double.isFinite(number))throw new IllegalArgumentException("VALUE_OUT_OF_RANGE: finite number required");return number;
    }
    private static String string(JsonElement value) {
        if(value==null||!value.isJsonPrimitive()||!value.getAsJsonPrimitive().isString())throw new IllegalArgumentException("INVALID_VALUE: JSON string required");return value.getAsString();
    }
}
