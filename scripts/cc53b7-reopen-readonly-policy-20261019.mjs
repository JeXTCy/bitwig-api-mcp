import assert from 'node:assert/strict';
export function allowReopenReadCommand(command) {
  const c = command ?? {};
  if (['read', 'capabilities', 'actions', 'inspect', 'tracks'].includes(c.op)) {
    assert.equal(c.navigate, undefined); assert.equal(c.action, undefined); return;
  }
  if (c.op === 'trackBankWindow' && c.action === 'state') return;
  if (c.op === 'cueMarkers' && c.action === 'window') return;
  if (c.op === 'notes' && c.navigate === undefined && ['selection', 'track'].includes(c.cursor)) return;
  if (['launcherWindow', 'launcherItems'].includes(c.op) && c.kind === 'clips' && c.offset !== -1 && c.action === undefined) return;
  throw Error('REOPEN_HOST_READ_ONLY_COMMAND_DENIED');
}
