import {eventEnvelopeMatches} from './event-origin.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex=/^[0-9a-f]{64}$/;
const version=/^\d+(?:\.\d+){0,3}(?:-[a-zA-Z0-9.]+)?$/;
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const stamp=x=>Number.isFinite(x)&&x>0?x:null;
const boolean=x=>typeof x==='boolean'?x:null;
const eventNames=new Set(['state','transport.value_changed','track.value_changed','device.value_changed','browser.value_changed','state.value_changed','scene.selection_changed','track.selection_changed','device.selection_changed','device.direct_parameter_changed','stream.gap','project.changed']);
const errorCodes=new Set(['EVENT_INVENTORY_VALUE_NOT_OBSERVED','EVENT_PROJECT_NOT_READY','EVENT_INVENTORY_INCOMPLETE','EVENT_INVENTORY_DUPLICATE_OR_INVALID_ID','EVENT_INVENTORY_CONCURRENT_CHANGE','EVENT_INVENTORY_READ_FAILED','EVENT_INVENTORY_EXECUTION_UNKNOWN']);

// This module reads existing status only. It never calls bridge.call, refresh,
// a cursor, or a native API. Only bounded allowlisted observation metadata is
// retained, never raw events, names, context strings or arbitrary payloads.
export function createDebugDiagnostics({bridge,service,cache,feed,port,buildInfo,latestProtocolVersion,supportedProtocolVersions,now=Date.now}){
 if(!bridge?.on||!bridge?.off||!Number.isInteger(port)||port<1||port>65535||typeof now!=='function')throw Error('INVALID_DEBUG_DIAGNOSTICS_OPTIONS');
 let lastBitwigEvent=null,lastSelectedDeviceObservation=null,instance=null,scopeBuild=null,closed=false;
 const sync=()=>{
  const next=uuid.test(bridge.state?.extensionInstanceId??'')?bridge.state.extensionInstanceId:null;
  const nextBuild=hex.test(bridge.state?.buildId??'')?bridge.state.buildId:null;
  if(bridge.connected!==true||next!==instance||nextBuild!==scopeBuild){lastBitwigEvent=null;lastSelectedDeviceObservation=null;instance=next;scopeBuild=nextBuild;}
 };
 const event=message=>{
  if(closed)return;sync();if(bridge.connected!==true||!eventEnvelopeMatches(message,bridge.state))return;
  lastBitwigEvent={name:eventNames.has(message?.event)?message.event:'UNKNOWN_EVENT',receivedAt:stamp(now()),extensionInstanceId:instance,payloadStored:false};
  if(['stream.gap','project.changed'].includes(message?.event))lastSelectedDeviceObservation=null;
  if(message?.event==='device.selection_changed'){
   lastSelectedDeviceObservation=null;const d=message.data;
   if(bridge.compatible===true&&d?.scopeVerified===true&&d.source==='public_selected_device_cursor_observer'&&d.cursorBinding==='eventDevice'&&d.followMode==='FOLLOW_SELECTION'&&d.pinned===false&&d.stableDeviceIdKnown===false&&typeof d.selected==='boolean'&&uuid.test(d.trackId??'')&&uuid.test(d.projectRootId??'')&&count(d.projectRootRevision)>0&&count(d.observedRevision)>0&&Number.isSafeInteger(d.position)&&(!d.selected||d.position>=0)){
    lastSelectedDeviceObservation={selected:d.selected,trackId:d.trackId,position:d.selected?d.position:null,projectRootId:d.projectRootId,projectRootRevision:d.projectRootRevision,observedRevision:d.observedRevision,receivedAt:stamp(now()),extensionInstanceId:instance,buildId:scopeBuild,source:'PUBLIC_FOLLOW_SELECTION_CURSOR',stableDeviceIdKnown:false,currentStateVerified:false,atomic:false};
   }
  }
 };
 bridge.on('event',event);
 return {
  snapshot(){
   sync();const connected=bridge.connected===true,compatible=bridge.compatible===true,source=bridge.state??{},c=cache?.status??{},f=feed?.status??{};
   const nativeFresh=connected&&compatible&&instance!==null;
   const fs=f.scope,ss=f.lastSuccessfulInventoryScope;
   const feedScopeMatches=nativeFresh&&f.connected===true&&uuid.test(fs?.extensionInstanceId??'')&&hex.test(fs?.buildId??'')&&count(fs?.generation)>0&&fs.extensionInstanceId===instance&&fs.buildId===source.buildId;
   const successfulInventoryScopeMatches=feedScopeMatches&&ss?.extensionInstanceId===fs.extensionInstanceId&&ss?.buildId===fs.buildId&&ss?.generation===fs.generation;
   const state={buildId:hex.test(source.buildId??'')?source.buildId:null,extensionInstanceId:instance,extensionVersion:version.test(source.extensionVersion??'')?source.extensionVersion:null,bitwigVersion:version.test(source.bitwigVersion??'')?source.bitwigVersion:null,apiVersion:count(source.apiVersion),requiredApiVersion:count(source.requiredApiVersion),trackCount:count(source.trackCount),selectedTrackId:uuid.test(source.selectedTrackId??'')?source.selectedTrackId:null,pendingCommands:count(source.pendingCommands),playing:boolean(source.playing),observedAt:stamp(source.observedAt)};
   return {
    schemaVersion:1,connected,buildMatches:compatible,nativeStateFresh:nativeFresh,state,
    serverVersion:'0.1.0',serverBuildId:hex.test(buildInfo?.buildId??'')?buildInfo.buildId:null,extensionVersion:state.extensionVersion,bitwigVersion:state.bitwigVersion,apiVersion:state.apiVersion,httpPort:port,
    mcp:{family:'Streamable HTTP',latestSupportedProtocolVersion:latestProtocolVersion??null,supportedProtocolVersions:[...(supportedProtocolVersions??[])],negotiatedProtocolVersion:null,negotiationScope:'MCP-Sitzung; Debug-GET gehört zu keiner MCP-Sitzung.'},
    numberOfTracks:nativeFresh?state.trackCount:null,trackCountScope:'Native ALL_CHANNELS-Bank itemCount; Master kann enthalten sein. Keine reguläre Trackzahl abgeleitet.',selectedTrack:nativeFresh?state.selectedTrackId:null,
    selectedDevice:null,selectedDeviceStatus:'NOT_REPORTED_BY_NATIVE_STATE',selectedDeviceScope:'Gebundener interner Device-Cursor bestätigt keine UI-Device-Auswahl.',
    lastSelectedDeviceObservation:nativeFresh&&lastSelectedDeviceObservation?{...lastSelectedDeviceObservation}:null,
    pendingCommands:count(service?.serial?.pending),queues:{serialExecutor:count(service?.serial?.pending),bridgeAwaitingResponses:count(bridge.pending?.size),nativeController:state.pendingCommands,aggregateCount:null,countsMayOverlap:true},
    stateCache:{source:'existing_semantic_event_projector_and_feed',connected:boolean(f.connected),cachedValues:count(c.cachedValues),rejectedObservations:count(c.rejectedObservations),sequence:count(c.sequence),projectKnown:boolean(c.projectKnown),completeTrackInventoryKnown:boolean(c.completeInventoryKnown),subscribers:count(c.subscribers),droppedSubscribers:count(c.droppedSubscribers),inventoryInFlight:boolean(f.inventoryInFlight),inventorySuspendedForUnknown:boolean(f.inventorySuspendedForUnknown),automaticInventoryRetryAllowed:boolean(f.automaticRetryAllowed),inventoryPasses:count(f.inventoryPasses),inventoryFailures:count(f.inventoryFailures),inventoryAbortedForScopeChange:count(f.inventoryAbortedForScopeChange),rejectedScopeEvents:count(f.rejectedScopeEvents),lastInventoryAttemptOrSuccessAt:stamp(f.lastInventoryAt),lastInventoryAttemptAt:stamp(f.lastInventoryAttemptAt),lastSuccessfulInventoryAt:successfulInventoryScopeMatches?stamp(f.lastSuccessfulInventoryAt):null,bridgeScope:uuid.test(fs?.extensionInstanceId??'')&&hex.test(fs?.buildId??'')&&count(fs?.generation)>0?{extensionInstanceId:fs.extensionInstanceId,buildId:fs.buildId,generation:fs.generation}:null,bridgeScopeMatchesNativeState:feedScopeMatches,lastSuccessfulInventoryScopeMatches:successfulInventoryScopeMatches,nativeEventPayloadIdentityVerified:false,eventEnvelopeRequired:f.eventEnvelopeRequired===true,acceptedScopedEvents:count(f.acceptedScopedEvents),bridgeAcceptedScopedEvents:count(bridge.acceptedScopedEvents),bridgeRejectedScopeEvents:count(bridge.rejectedScopeEvents),lastInventoryError:f.lastInventoryError==null?null:errorCodes.has(f.lastInventoryError)?f.lastInventoryError:'UNKNOWN_INVENTORY_ERROR',scopeAvailable:feedScopeMatches,scopeMeaning:'Ereignisse benötigen passende selbstberichtete Build-/Instanz-Tags. Kein Authentifizierungs-, unabhängiger Bitwig- oder vollständiger Frischenachweis.',completeProjectState:false,atomic:false,freshnessVerified:false},
    lastEvent:stamp(bridge.lastEvent),lastBitwigEvent,readAt:stamp(now()),dawCallsIssued:0,verificationScope:'Vorhandene HTTP-/Brücken-/Ereigniscache-Metadaten. Kein neuer nativer Getter-Readback, keine Projektänderung, keine vollständige Projekt-/Device-/Routinginventur.'
   };
  },
  close(){if(closed)return;closed=true;bridge.off('event',event);lastBitwigEvent=null;lastSelectedDeviceObservation=null;}
 };
}
