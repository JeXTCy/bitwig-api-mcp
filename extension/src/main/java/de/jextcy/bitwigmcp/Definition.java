package de.jextcy.bitwigmcp;

import com.bitwig.extension.api.PlatformType;
import com.bitwig.extension.controller.*;
import com.bitwig.extension.controller.api.ControllerHost;
import java.util.UUID;

public final class Definition extends ControllerExtensionDefinition {
    public String getName() { return "Bitwig API MCP"; }
    public String getAuthor() { return "JeXTCy"; }
    public String getVersion() { return "0.1.0"; }
    public UUID getId() { return UUID.fromString("806d1fae-533b-4b2c-9d78-e58d7761f124"); }
    public int getRequiredAPIVersion() { return 25; }
    public String getHardwareVendor() { return "JeXTCy"; }
    public String getHardwareModel() { return "Bitwig API MCP"; }
    public int getNumMidiInPorts() { return MidiBindings.INPUT_PORTS; }
    public int getNumMidiOutPorts() { return MidiBindings.OUTPUT_PORTS; }
    public void listAutoDetectionMidiPortNames(AutoDetectionMidiPortNamesList list, PlatformType platform) {}
    public ControllerExtension createInstance(ControllerHost host) { return new Extension(this, host); }
}
