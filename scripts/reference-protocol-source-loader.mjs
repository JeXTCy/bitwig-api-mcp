import './reference-gateway-source-loader.mjs';
import {registerHooks} from 'node:module';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {appendFileSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../research/beat-twin'),testUrl=pathToFileURL(join(root,'tests/protocol-smoke.test.ts')).href,source=join(root,'packages/adapters/bitwig/src/index.ts');
// Read-only alias for the original test's unavailable package dist export.
// Test body and package sources remain unchanged; the existing source/network
// boundary loader still resolves workspace dependencies and owns all listeners.
registerHooks({resolve(specifier,context,next){if(context.parentURL===testUrl&&specifier==='../packages/adapters/bitwig/dist/index.js'){if(process.env.BT_REFERENCE_SOURCE_EVIDENCE)appendFileSync(process.env.BT_REFERENCE_SOURCE_EVIDENCE,JSON.stringify({kind:'explicit-dist-to-source-alias',originalSpecifier:specifier,path:'packages/adapters/bitwig/src/index.ts',requestingTest:'tests/protocol-smoke.test.ts'})+'\n');return {url:pathToFileURL(source).href,shortCircuit:true};}return next(specifier,context);}});
