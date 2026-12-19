import { allowReopenReadCommand } from './cc53b7-reopen-readonly-policy-20261019.mjs';
import { protectControlledHostBridge } from './controlled-host-scope-20261019.mjs';
export function protectReopenReadOnlyBridge(bridge, target, record, makeError, makeGateError) {
  // The read-only capability gate belongs outside the lifecycle/receipt wrapper.
  // A local refusal must not enter a wrapper that conservatively treats an
  // exception from its native delegate as an uncertain native request.
  const guarded = protectControlledHostBridge(bridge, target, record, makeError, makeGateError);
  const call = guarded.call.bind(guarded);
  guarded.call = async (command, ...rest) => {
    try {
      // Service.track() resolves the master alongside the regular bank. This is
      // the existing read-only master route, never targetTrack or a setter.
      if (!(command?.op === 'master' && command.action === undefined && command.navigate === undefined)) allowReopenReadCommand(command);
    } catch { throw makeGateError('REOPEN_HOST_READ_ONLY_COMMAND_DENIED', 'Read-only gate denied before native dispatch.'); }
    return call(command, ...rest);
  };
  return guarded;
}
