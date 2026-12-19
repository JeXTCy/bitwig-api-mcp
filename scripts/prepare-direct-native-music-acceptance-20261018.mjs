// Current planning document only; this script never opens an application.
import assert from 'node:assert/strict';
import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const path='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json',priorPath='docs/MUSIC_MVP_COMPLEMENTARY_IMPORT_PLAN_PRESERVED_20261018.json';
const bytes=await readFile(path),prior=JSON.parse(bytes);
// This historical generator creates the initial plan only. Later reviews add
// candidate bindings, safety decisions and evidence that must survive reruns.
if(prior.goalMode==='DIRECT_NATIVE_MCP_PRODUCTION'){
 const error=new Error('CURRENT_NATIVE_PLAN_ALREADY_EXISTS: Bestehenden Folgeplan nicht durch historische Vorbereitung ersetzen.');
 error.code='CURRENT_NATIVE_PLAN_ALREADY_EXISTS';
 throw error;
}
if(prior.goalMode!=='DIRECT_NATIVE_MCP_PRODUCTION')await writeFile(priorPath,bytes,{flag:'wx'});
else await access(priorPath);
const p=await j('docs/DEVICE_SOURCE_HANDOFF_PACKAGE_PREPARED_20261018.json'),foundation=await j('docs/MUSIC_MVP_DIRECT_MCP_FOUNDATION_OFFLINE_20261018.json');
assert.equal(p.candidateBuildId,foundation.candidateBuildId);
let verified=null;try{verified=await j('docs/DEVICE_SOURCE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json');}catch(e){if(e.code!=='ENOENT')throw e;}
const plan={timestamp:new Date().toISOString(),status:'PREPARED_DIRECT_MCP_CHAIN_WITH_EXPLICIT_ARRANGER_AND_PERSISTENCE_GAPS',
 goalMode:'DIRECT_NATIVE_MCP_PRODUCTION',deadline:'2026-10-25',
 userClarification:'Tracks directly inside Bitwig through our MCP: create tracks, create MIDI clips, write/edit notes, place clips in Arranger, create section markers, save own project. Offline MIDI/DAWproject files are complementary and never a replacement.',
 executable:false,nativeActionsAllowed:false,userDecision:'KEEP_OPEN_OFFLINE_ONLY',requiresChangedUserDecision:true,
 protectedProjects:['New 1','all personal projects'],newNativeScope:null,runtimeIdentifiers:null,
 candidateBuildId:p.candidateBuildId,candidateArchiveSha256:p.archiveSha256,
 candidateOfflineProof:verified?'docs/DEVICE_SOURCE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json':null,
 candidateValidationComplete:verified!==null,candidateFrozen:verified?.frozen??null,candidateInstalled:false,candidateNativeAccepted:false,
 directFoundationProof:'docs/MUSIC_MVP_DIRECT_MCP_FOUNDATION_OFFLINE_20261018.json',
 apiEvidence:'docs/MUSIC_MVP_DIRECT_NATIVE_API_EVIDENCE_20261018.json',
 complementaryImportPlan:{path:priorPath,sha256:sha(await readFile(priorPath)),countsAsDirectMcpProductionAcceptance:false},
 target:{trackNames:['MCP MVP Drums','MCP MVP Bass','MCP MVP Chords','MCP MVP Melody'],tempo:120,timeSignature:[4,4],
  bars:32,totalQuarterNoteBeats:128,
  sections:[{key:'intro',name:'Intro',startBeat:0,lengthBeats:16},{key:'build',name:'Build',startBeat:16,lengthBeats:16},{key:'break',name:'Break',startBeat:32,lengthBeats:16},{key:'drop',name:'Drop',startBeat:48,lengthBeats:64},{key:'outro',name:'Outro',startBeat:112,lengthBeats:16}],
  desiredTimelineNoteCount:648,launcherFoundation:{tracks:4,sections:5,clips:20,basisNotes:156,compiledSteps:84,scope:'new_tracks_and_launcher_sections'},
  launcherFoundationIsCompleteTimeline:false},
 priorities:[
  {id:'P0',group:'G0',purpose:'Stable connection and current identity',tools:['bitwig_get_capabilities','bitwig_api_read','bitwig_list_tracks','bitwig_list_actions'],
   require:'Confirm exact supported tools first; loaded build/instance/root/project and own isolated target, positive independent readers, stopped/no record/no automation, current arm/mute/cursor state. Never reuse historical root/track/clip IDs.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P1',group:'G1/G2/G3',purpose:'Direct MCP creation of a minimal own MIDI track and clip, write and edit one non-overlapping note',tools:['bitwig_create_track','bitwig_set_track_property','bitwig_create_note_clip','bitwig_bind_note_clip','bitwig_get_notes','bitwig_set_notes','bitwig_edit_notes'],
   require:'First one owned muted/disarmed track and one independently empty launcher slot. Count all navigation/arm/pin/setter effects. Read target, neighboring notes and original controls independently twice after each completed write. Use deterministic velocity-only edit first; duration growth/humanize remains separate unresolved regression.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P2',group:'G1/G2/G3',purpose:'Grouped direct MCP Launcher foundation for four roles',tools:['bitwig_build_production','bitwig_batch_status'],
   require:'Only after P0/P1 pass. Actual compile validated offline: 84 operations, four own tracks, five launcher scenes, twenty MIDI clips and156 basis notes. Fresh preflight required; referenced dependent schemas are checked at runtime. No file import, no claim of Arranger placement.',offlineStatus:'ACTUAL_SDK_DRY_PLAN_VERIFIED',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P3',group:'G4/G5',purpose:'Actual instruments and safe musical sound generation',tools:['bitwig_find_device_files','bitwig_insert_device','bitwig_list_devices','bitwig_list_device_parameters','bitwig_set_parameter'],
   plan:'docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json',
   require:'Fresh actual names/IDs/classification, pinned source hash, own track/chain receivers, two independent postreads. Actual drum pads/sounds must be discovered. Factory filename does not prove loaded instrument or sound. Audition/playback only in a separately bounded later group.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P4',group:'G6',purpose:'Place actual MCP-created clips at explicit Arranger beat positions',tools:['bitwig_get_arranger_state','bitwig_get_notes','bitwig_list_actions','bitwig_invoke_action'],
   implementationStatus:'MISSING_VERIFIED_TIMELINE_PLACEMENT_PATH',
   require:'Reviewed API25 interfaces expose no beat-addressed Arranger clip-creation method; arranger cursor has no stable clip ID and is read-only in our note writers. Do not invent a tool/API, infer timeline from Launcher or use file import as fulfillment.',
   nextDevelopment:'Review freshly discovered exact Application Actions and supported placement/copy route in isolated future diagnostic. A guarded wrapper must bind own source/destination, explicit beat positions, one dispatch, and independent actual timeline/content readback; action ACK alone stays unverified. Native observation is needed before selecting a supported implementation.',
   excludedShortcut:'Historical realtime scene recording has no verified timeline; current recordGuard must not be weakened to force this route.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P5',group:'G6',purpose:'Create and name section markers at verified transport beats',tools:['bitwig_transport','bitwig_create_cue_marker','bitwig_cue_markers'],
   require:'Exact stopped transport position through actual double getters, fresh complete marker window/context and count. Create once then name only own unambiguous new row; double readback of every marker name/position and unchanged existing markers. Launcher scene names are not song markers.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P6',group:'G7',purpose:'Save own project through MCP and prove persistence',tools:['bitwig_list_actions','bitwig_invoke_action','bitwig_api_read'],
   implementationStatus:'MISSING_SPECIALIZED_VERIFIED_MCP_SAVE_WORKFLOW',
   require:'No direct save method on reviewed Application/Project interfaces. Discover exact save Action from actual catalog. Existing generic invocation proves dispatch only, not path/dialog completion. Design guarded workflow for an already assigned own path; initial own Save As may require supported native UI under later explicit scope.',
   successEvidence:'Current own project binding, expected own path, actual completed save, project.isModified=false, stable independent project-file bytes; close/reopen only own project and independently compare musical content. A file existing, matching checksum, false modified flag alone or GUI Save alone is not direct MCP save acceptance.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'},
  {id:'P7',group:'G8',purpose:'Continue full191-tool and variant verification after usable direct production chain',require:'Keep native evidence, partial cases, untested tools and confirmed faults separate. Preserve historical UNKNOWN without retry or reassignment.',nativeStatus:'NOT_TESTED_CURRENT_CANDIDATE'}
 ],
 safeReleaseConditions:{readyForNativeNow:false,
  currentMissingAuthorization:'User must explicitly change KEEP_OPEN_OFFLINE_ONLY for a concrete own TEST scope; current clarification authorizes no native RPC, restart or extension exchange.',
  beforeAnyNative:['Terminal passing validation, source/archive/manifest proof for the selected candidate.',
   'Separate concrete native permission; preserve New1 and all personal projects. No close/restart/install if personal unsaved work could be lost.',
   'Supported native interaction path available; safe candidate loading plan compatible with protected open projects.',
   'Fresh own project/root/build/instance/cursor identities; independent read-only baseline; no playback/record/automation.',
   'Bounded grouped action plan with effect accounting, independent double readbacks and UNKNOWN stop policy.'],
  firstPossibleRelease:'After these conditions are met, authorize P0 then minimal P1; this is not readiness for the whole track.',
  completeMusicReadiness:'Requires native acceptance of P1-P6 including actual Arranger placement, working instruments, section markers and MCP-driven save/reopen evidence. P4/P6 gaps are still open.'},
 unknownRule:'Stop affected scope immediately on unknown effect, disconnect, identity/owner loss or mismatched notes. No blind retry, undo, rollback or unchecked cleanup.',
 nativeCalls:0,nativeProductionVerified:false,arrangerTimelineVerified:false,persistenceVerified:false,audioVerified:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile(path,JSON.stringify(plan,null,2)+'\n');
console.log(JSON.stringify({status:plan.status,goalMode:plan.goalMode,validationComplete:plan.candidateValidationComplete,nativeActionsAllowed:false,placementGap:true,saveWorkflowGap:true}));
