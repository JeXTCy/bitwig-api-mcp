import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const journal=JSON.parse(await readFile(new URL('logs/acceptance-journal.json',root),'utf8'));
const previous=JSON.parse(await readFile(new URL('docs/ACCEPTANCE_RESULTS.json',root),'utf8').catch(()=>'null'));
const testedBuildId=journal.finalRead.buildId||previous?.buildId;
if(!testedBuildId)throw new Error('Build-ID des getesteten Hosts fehlt; nicht aus aktuellem Source ableiten.');
const f=journal.finalRead;
const checks={
 actualTracks:journal.baseline.verified===true&&journal.baseline.count===3,
 kickDeviceChain:f.devices.length===2&&f.devices[0].name==='EQ+'&&f.devices[1].name==='Compressor+',
 eqParameters:!!journal.eq.prior.id&&journal.eq.prior.display==='80.0 Hz',
 lowCut30Hz:journal.eq.set.verified&&f.eqFrequency.display==='30.0 Hz'&&/^Low-cut/.test(f.eqType.display)&&f.eqEnable.display==='On',
 compressorThreshold:journal.compressor.find(c=>c.id==='CONTENTS/THRESHOLD').set.verified&&f.threshold.display==='-12.0 dB',
 compressorRatio:journal.compressor.find(c=>c.id==='CONTENTS/RATIO').set.verified&&f.ratio.display==='1:4.00',
 kickMinus1dB:journal.volume.set.verified&&journal.volume.before==='-10.0 dB'&&f.volume==='-11.0 dB',
 fourBarClip:journal.clip.create.verified&&f.length===16&&journal.transport['transport.timeSignature.numerator'].value===4&&journal.transport['transport.timeSignature.denominator'].value===4,
 sixteenthBassPattern:journal.clip.write.verified&&f.patternVerified,
 startAtBar33:journal.playback.position.value===128&&journal.playback.play.verified&&journal.playback.actualPlaying.value===true&&journal.playback.actualPosition.value>=128,
 transportRestored:journal.playback.restoredPosition.value===0&&journal.playback.restoredPlaying.value===false,
 ownTracksRemoved:journal.cleanup.length===2&&journal.cleanup.every(c=>c.absent===true),
 originalTrackPropertiesRestored:journal.restored===true,
};
const pass=Object.values(checks).every(Boolean);
const report={timestamp:new Date().toISOString(),status:pass?'SECTION_48_LIVE_PASS':'SECTION_48_INCOMPLETE',buildId:testedBuildId,endpoint:'http://127.0.0.1:8875/mcp',authorization:'Benutzer hat temporäre Kick-/Bass-Tracks im Projekt New 1 samt anschließender Entfernung freigegeben.',checks,observed:{regularTracksBefore:3,eqParameterCount:50,compressorParameterCount:26,eqOldDisplay:journal.eq.prior.display,eqActualDisplay:f.eqFrequency.display,eqType:f.eqType.display,thresholdDisplay:f.threshold.display,ratioRequested:'4:1',ratioActualDisplay:f.ratio.display,ratioDisplayConvention:'output:input',volumeBefore:journal.volume.before,volumeAfter:f.volume,noteCount:f.notes.notes.length,stepBeats:f.notes.stepBeats,clipLengthBeats:f.length,startBeat:journal.playback.position.value,playingPosition:journal.playback.actualPosition.value},ratioConventionSource:'https://www.bitwig.com/de/userguide/latest/dynamic/',verification:'Unabhängige MCP-Reads aus Controller-API-Gettern/Observern. Natürliche Werte sind bis zur Display-Auflösung bestätigt.',limitations:['Keine akustische Beurteilung.','Keine vollständige API-Abdeckung aus diesem Akzeptanzlauf ableiten.','UI-Auswahl und Undo-Historie wurden nicht auf den Ausgangszustand geprüft. Das Projekt wurde nicht gespeichert.','Bitwig schaltete beim Track-Anlegen die vorhandene Aufnahmebereitschaft um; diese wurde zurückgesetzt und gelesen.'],privateJournal:'logs/acceptance-journal.json (Git-ignoriert; eigener Track-ID- und Ausgangswertnachweis)'};
await writeFile(new URL('docs/ACCEPTANCE_RESULTS.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!pass)process.exitCode=1;

