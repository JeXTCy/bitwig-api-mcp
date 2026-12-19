import {afterEach,expect,it,vi} from 'vitest';
import {usePlaygroundStore} from '../research/beat-twin/apps/playground/src/store';

afterEach(()=>{vi.unstubAllGlobals();usePlaygroundStore.setState(usePlaygroundStore.getInitialState(),true);});

it('remote document commit reports ok when fake storage rejects autosave',()=>{
  usePlaygroundStore.setState(usePlaygroundStore.getInitialState(),true);
  let writes=0;
  vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{writes++;throw Error('FAKE_QUOTA');},removeItem:()=>{}});
  const result=usePlaygroundStore.getState().executeRemoteCommandBatch({requestId:'diagnostic-storage-rejection',expectedRevision:0,commands:[{type:'CreateSong',id:'probe-song',title:'Probe only'}]});
  expect(result.ok).toBe(true);
  expect(writes).toBe(1);
  const state=usePlaygroundStore.getState();
  expect(state.commandState.revision).toBe(1);
  expect(state.commandState.song?.id).toBe('probe-song');
  expect(state.persistence).toMatchObject({phase:'error',label:'Autosave failed',detail:'FAKE_QUOTA',hasSavedSong:false});
  expect(state.undoStack).toHaveLength(1);
  expect(state.lastError).toBeNull();
});

it('fake storage read failure escapes autosave error status and prevents document commit',()=>{
  usePlaygroundStore.setState(usePlaygroundStore.getInitialState(),true);
  const before=usePlaygroundStore.getState().commandState;
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error('FAKE_READ_DENIED');},setItem:()=>{throw Error('FAKE_WRITE_DENIED');},removeItem:()=>{}});
  expect(()=>usePlaygroundStore.getState().executeRemoteCommandBatch({requestId:'diagnostic-storage-read-rejection',expectedRevision:0,commands:[{type:'CreateSong',id:'probe-song',title:'Probe only'}]})).toThrow('FAKE_READ_DENIED');
  expect(usePlaygroundStore.getState().commandState).toBe(before);
  expect(usePlaygroundStore.getState().commandState.revision).toBe(0);
});
