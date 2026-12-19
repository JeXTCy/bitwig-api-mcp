import { resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--evidence-directory' || !args[1]) {
  console.error('Usage: node scripts/reconcile-native-scope-writer-lock.mjs --evidence-directory <directory>');
  process.exitCode = 2;
} else {
  // Deliberately bind to this main repository original ledger. No alternate
  // ledger argument is supported; reconciliation cannot bypass its quarantine.
  const ledgerDirectory = fileURLToPath(new URL('../logs/', import.meta.url));
  const buildsDirectory = fileURLToPath(new URL('../builds/', import.meta.url));
  const evidenceDirectory = resolve(args[1]);
  const evidenceRelative = relative(buildsDirectory, evidenceDirectory);
  let ledger;
  try {
    if (evidenceRelative === '..' || evidenceRelative.startsWith('..\\') || evidenceRelative.startsWith('../') || isAbsolute(evidenceRelative)) throw Object.assign(new Error('CLI evidence must stay inside the main repository builds directory'), { code: 'INVALID_ARGUMENT' });
    ledger = await openNativeScopeQuarantineLedger(ledgerDirectory, { recoverWriterLock: { evidenceDirectory } });
    const result = { status: ledger.writerLockRecoveryEvidence ? 'ORIGINAL_LEDGER_LOCK_RECONCILED' : 'ORIGINAL_LEDGER_ALREADY_UNLOCKED', evidenceDirectory: ledger.writerLockRecoveryEvidence, ledger: ledger.status };
    await ledger.close(); ledger = null;
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ status: 'RECONCILIATION_STOPPED', code: error.code ?? 'ERROR', message: error.message }));
    process.exitCode = 1;
  } finally { await ledger?.close(); }
}
