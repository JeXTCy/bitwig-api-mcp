import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const base = process.env.BITWIG_MCP_URL || 'http://127.0.0.1:8875/mcp';
const client = new Client({ name: 'bitwig-live-smoke', version: '0.1.0' });
const results = []; let status = 'FAIL';
const call = async (name, args = {}) => {
  const raw = await client.callTool({ name, arguments: args }); const result = raw.structuredContent || JSON.parse(raw.content[0].text);
  results.push({ name, success: result.success, verified: result.verified, error: result.error?.code, state: result.state });
  if (!result.success) throw new Error(result.error?.code || result.state || 'MCP_TOOL_FAILED'); return result;
};
try {
  await client.connect(new StreamableHTTPClientTransport(new URL(base), process.env.BITWIG_MCP_TOKEN ? { requestInit: { headers: { Authorization: `Bearer ${process.env.BITWIG_MCP_TOKEN}` } } } : undefined));
  const tools = await client.listTools(); results.push({ name: 'MCP initialize/tools/list', success: true, toolCount: tools.tools.length });
  const capabilities = await call('bitwig_get_capabilities', { limit: 1 });
  if (!capabilities.bitwigConnected) throw new Error('EXTENSION_NOT_CONNECTED');
  await call('bitwig_get_session_snapshot', { prefix: 'application.' });
  const list = await call('bitwig_list_tracks');
  const selection=await call('bitwig_get_track_selection');
  if(!selection.verified||selection.tracks.length!==list.bankItemCount||selection.primaryTrackId&&![...list.tracks,list.master].some(t=>t.id===selection.primaryTrackId))throw new Error('TRACK_SELECTION_NOT_VERIFIED');
  const track = list.tracks[0]; if (!track) throw new Error('NO_TRACK_FOR_SMOKE');
  const devices = await call('bitwig_list_devices', { track: { id: track.id } });
  if (devices.devices.length) await call('bitwig_list_device_parameters', { track: { id: track.id }, device: { index: devices.devices[0].index } });
  if (process.argv.includes('--write')) {
    // Metronome is safer than changing an arbitrary user's instrument or mixer.
    const old = await call('bitwig_api_read', { path: 'transport.isMetronomeEnabled' });
    try {
      const change = await call('bitwig_api_set_value', { path: 'transport.isMetronomeEnabled', value: !old.value, expectedCurrent: old.value });
      if (!change.verified) throw new Error('WRITE_NOT_VERIFIED');
      const readback = await call('bitwig_api_read', { path: 'transport.isMetronomeEnabled' }); if (readback.value !== !old.value) throw new Error('INDEPENDENT_READBACK_MISMATCH');
    } finally {
      const restore = await call('bitwig_api_set_value', { path: 'transport.isMetronomeEnabled', value: old.value });
      if (!restore.verified) throw new Error('RESTORE_NOT_VERIFIED');
      const final = await call('bitwig_api_read', { path: 'transport.isMetronomeEnabled' }); if (final.value !== old.value) throw new Error('RESTORE_READBACK_MISMATCH');
    }
  }
  status = process.argv.includes('--write') ? 'LIVE_WRITE_READBACK_RESTORE_PASS' : 'LIVE_READ_ONLY_PASS';
} catch (e) { results.push({ name: 'failure', success: false, error: e.message }); process.exitCode = 1; }
finally {
  await client.close();const health=await fetch(new URL('/health',base),process.env.BITWIG_MCP_TOKEN?{headers:{Authorization:`Bearer ${process.env.BITWIG_MCP_TOKEN}`}}:undefined).then(r=>r.json()).catch(()=>null);
  if(!health?.bitwigConnected||!health.buildMatches){status='FAIL';process.exitCode=1;}
  const report = { timestamp: new Date().toISOString(), endpoint: base, currentBuildId:health?.state?.buildId,currentBuildMatches:health?.buildMatches,status, results };
  await mkdir(resolve(import.meta.dirname, '../docs'), { recursive: true });
  await writeFile(resolve(import.meta.dirname, '../docs/LIVE_SMOKE.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
