import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {LiveComparisonLab} from '../research/beat-twin/apps/playground/src/LiveComparisonLab';
import {BitwigRemote} from '../research/beat-twin/apps/playground/src/BitwigRemote';

afterEach(cleanup);
function deferredEngine(){let complete!: (v:any)=>void;const pending=new Promise<any>(ok=>{complete=ok;});const engine={setTrackState:vi.fn(),stop:vi.fn()};return {pending,engine,complete};}
const snapshot={bridge:{scope:'loopback',sessionTool:'bitwig_session_inspect'},commands:[{name:'transport_play',policy:'transport'}],session:{connected:true,scope:'read-only',transport:{tempo:120,position:0,isPlaying:false,isRecording:false}}} as const;

it('reference comparison lab can become running after stop while its factory was pending',async()=>{
 const f=deferredEngine(),onRunningChange=vi.fn();
 render(<LiveComparisonLab audioEngineFactory={()=>f.pending} onRunningChange={onRunningChange}/>);
 fireEvent.click(screen.getByRole('button',{name:'Start clock'}));
 fireEvent.click(screen.getByRole('button',{name:'Stop lab'}));
 expect(screen.getByText('Clock stopped')).toBeInTheDocument();
 await act(async()=>{f.complete(f.engine);await f.pending;});
 expect(screen.getByText('Clock running')).toBeInTheDocument();
 expect(onRunningChange).toHaveBeenLastCalledWith(true);
 expect(f.engine.stop).not.toHaveBeenCalled();
});

it('reference comparison lab leaves a late factory engine unclosed after unmount',async()=>{
 const f=deferredEngine(),onRunningChange=vi.fn();
 const view=render(<LiveComparisonLab audioEngineFactory={()=>f.pending} onRunningChange={onRunningChange}/>);
 fireEvent.click(screen.getByRole('button',{name:'Start clock'}));view.unmount();
 await act(async()=>{f.complete(f.engine);await f.pending;});
 expect(f.engine.stop).not.toHaveBeenCalled();
 expect(onRunningChange).toHaveBeenCalledWith(true);
});

it('reference remote acknowledges fake execution while refreshed playing state remains false',async()=>{
 const client={inspect:vi.fn().mockResolvedValue(snapshot),execute:vi.fn().mockResolvedValue({ok:true})};
 render(<BitwigRemote client={client} onClose={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Play'}));
 fireEvent.click(screen.getByRole('button',{name:'Confirm once'}));
 expect(await screen.findByText('Play acknowledged by Bitwig.')).toBeInTheDocument();
 await waitFor(()=>expect(client.inspect).toHaveBeenCalledTimes(2));
 expect(snapshot.session.transport.isPlaying).toBe(false);
 expect(client.execute).toHaveBeenCalledTimes(1);
});

it('reference remote keeps stale connected snapshot and enabled command after refresh failure',async()=>{
 const client={inspect:vi.fn().mockResolvedValueOnce(snapshot).mockRejectedValueOnce(Error('FAKE_INSPECTION_FAILED')),execute:vi.fn()};
 render(<BitwigRemote client={client} onClose={()=>{}}/>);
 await screen.findByRole('heading',{name:'Session online'});
 fireEvent.click(screen.getByRole('button',{name:'Refresh'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('FAKE_INSPECTION_FAILED');
 expect(screen.getByRole('button',{name:'Play'})).toBeEnabled();
 expect(screen.getByText('Connected')).toBeInTheDocument();
 expect(client.execute).not.toHaveBeenCalled();
});
