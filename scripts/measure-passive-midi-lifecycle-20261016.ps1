$ErrorActionPreference = 'Stop'
$remainingMidiSource = @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class RemainingPassiveMidiOutputInventory {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public struct OutputCaps {
    public ushort manufacturer, product;
    public uint driverVersion;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string name;
    public ushort technology, voices, notes, channelMask;
    public uint support;
  }
  public class Port { public uint index; public uint result; public string name; }
  [DllImport("winmm.dll", ExactSpelling=true)] static extern uint midiOutGetNumDevs();
  [DllImport("winmm.dll", ExactSpelling=true, CharSet=CharSet.Unicode)] static extern uint midiOutGetDevCapsW(UIntPtr device, out OutputCaps caps, uint bytes);
  public static Port[] Read() {
    uint count=midiOutGetNumDevs();
    if(count>128) throw new InvalidOperationException("MIDI_ENUMERATION_BOUND_EXCEEDED");
    int size=Marshal.SizeOf<OutputCaps>();
    if(size!=84) throw new InvalidOperationException("MIDIOUTCAPSW_SIZE_MISMATCH");
    var ports=new List<Port>();
    for(uint i=0;i<count;i++) {
      OutputCaps caps; uint result=midiOutGetDevCapsW(new UIntPtr(i),out caps,(uint)size);
      ports.Add(new Port{index=i,result=result,name=result==0?caps.name:null});
    }
    return ports.ToArray();
  }
}
'@
Add-Type -TypeDefinition $remainingMidiSource
$remainingMidiPath = Join-Path (Get-Location) 'docs\LIFECYCLE_PASSIVE_WINMM_CORRELATION_20261016.ndjson'
$remainingMidiStream = [IO.File]::Open($remainingMidiPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
$remainingMidiWriter = [IO.StreamWriter]::new($remainingMidiStream,[Text.UTF8Encoding]::new($false))
$remainingMidiClock = [Diagnostics.Stopwatch]::StartNew()
$remainingMidiSamples = 0
$remainingMidiChanges = 0
$remainingInstanceChanges = 0
$remainingPreviousPorts = $null
$remainingPreviousInstance = $null
try {
  $remainingMidiHeader = @{recordType='passive_inventory_header';timestamp=[DateTime]::UtcNow.ToString('o');apis=@('midiOutGetNumDevs','midiOutGetDevCapsW');health='http://127.0.0.1:8875/health';durationTargetMs=45000;periodMs=500;midiPortsOpened=0;midiMessagesSent=0;nativeBitwigCommands=0;settingsChanged=$false}
  $remainingMidiWriter.WriteLine(($remainingMidiHeader | ConvertTo-Json -Depth 5 -Compress))
  do {
    $remainingPorts = @([RemainingPassiveMidiOutputInventory]::Read())
    $remainingPortSignature = ConvertTo-Json -InputObject $remainingPorts -Depth 4 -Compress
    $remainingHealth = $null
    $remainingHealthError = $null
    try {
      $remainingRawHealth = Invoke-RestMethod -Uri 'http://127.0.0.1:8875/health' -TimeoutSec 2
      $remainingHealth = @{connected=$remainingRawHealth.bitwigConnected;buildId=$remainingRawHealth.state.buildId;instanceId=$remainingRawHealth.state.extensionInstanceId;project=$remainingRawHealth.state.projectName;observedAt=$remainingRawHealth.state.observedAt;pending=$remainingRawHealth.pendingCommands;quarantined=$remainingRawHealth.nativeSafety.quarantined}
    } catch { $remainingHealthError = 'PASSIVE_HEALTH_UNAVAILABLE' }
    $remainingPortChanged = $null -ne $remainingPreviousPorts -and $remainingPortSignature -cne $remainingPreviousPorts
    $remainingInstanceChanged = $null -ne $remainingPreviousInstance -and $null -ne $remainingHealth.instanceId -and $remainingPreviousInstance -cne $remainingHealth.instanceId
    if ($remainingPortChanged) { $remainingMidiChanges++ }
    if ($remainingInstanceChanged) { $remainingInstanceChanges++ }
    $remainingSample = @{recordType='passive_sample';timestamp=[DateTime]::UtcNow.ToString('o');elapsedMs=$remainingMidiClock.ElapsedMilliseconds;ports=$remainingPorts;health=$remainingHealth;healthError=$remainingHealthError;portSetChanged=$remainingPortChanged;instanceChanged=$remainingInstanceChanged}
    $remainingMidiWriter.WriteLine(($remainingSample | ConvertTo-Json -Depth 6 -Compress))
    $remainingMidiWriter.Flush()
    $remainingMidiSamples++
    $remainingPreviousPorts = $remainingPortSignature
    if ($null -ne $remainingHealth.instanceId) { $remainingPreviousInstance = $remainingHealth.instanceId }
    if ($remainingMidiClock.ElapsedMilliseconds -lt 45000) { Start-Sleep -Milliseconds 500 }
  } while ($remainingMidiClock.ElapsedMilliseconds -lt 45000)
  $remainingMidiFooter = @{recordType='passive_inventory_complete';timestamp=[DateTime]::UtcNow.ToString('o');samples=$remainingMidiSamples;elapsedMs=$remainingMidiClock.ElapsedMilliseconds;observedPortSetChanges=$remainingMidiChanges;observedInstanceChanges=$remainingInstanceChanges;nativeBitwigCommands=0;midiPortsOpened=0;midiMessagesSent=0;settingsChanged=$false}
  $remainingMidiWriter.WriteLine(($remainingMidiFooter | ConvertTo-Json -Depth 5 -Compress))
  $remainingMidiWriter.Flush()
  $remainingMidiStream.Flush($true)
  $remainingMidiFooter | ConvertTo-Json -Compress
} finally { $remainingMidiWriter.Dispose() }
