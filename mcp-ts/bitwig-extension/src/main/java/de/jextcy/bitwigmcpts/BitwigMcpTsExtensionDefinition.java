package de.jextcy.bitwigmcpts;

import com.bitwig.extension.api.PlatformType;
import com.bitwig.extension.controller.AutoDetectionMidiPortNamesList;
import com.bitwig.extension.controller.ControllerExtension;
import com.bitwig.extension.controller.ControllerExtensionDefinition;
import com.bitwig.extension.controller.api.ControllerHost;
import java.util.UUID;

/** Registered through META-INF/services/com.bitwig.extension.ExtensionDefinition. */
public final class BitwigMcpTsExtensionDefinition extends ControllerExtensionDefinition {
    static final String VERSION = "0.1.0";
    private static final UUID ID = UUID.fromString("2fb93593-139e-429d-ac53-c5a9436432ba");

    @Override public String getName() { return "MCP Bridge (TypeScript server)"; }
    @Override public String getAuthor() { return "JeXTCy"; }
    @Override public String getVersion() { return VERSION; }
    @Override public UUID getId() { return ID; }
    @Override public int getRequiredAPIVersion() { return 25; }
    @Override public String getHardwareVendor() { return "JeXTCy"; }
    @Override public String getHardwareModel() { return "MCP Bridge TS"; }
    @Override public int getNumMidiInPorts() { return 0; }
    @Override public int getNumMidiOutPorts() { return 0; }
    @Override public void listAutoDetectionMidiPortNames(AutoDetectionMidiPortNamesList list, PlatformType platformType) { }
    @Override public ControllerExtension createInstance(ControllerHost host) { return new BitwigMcpTsExtension(this, host); }
}
