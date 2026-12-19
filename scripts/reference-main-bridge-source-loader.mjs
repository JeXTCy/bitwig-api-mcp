import './reference-gateway-source-loader.mjs';
import {registerHooks} from 'node:module';
import {appendFileSync} from 'node:fs';
const ref=new URL('../research/beat-twin/',import.meta.url),dist=new URL('packages/adapters/bitwig/dist/index.js',ref).href,source=new URL('packages/adapters/bitwig/src/index.ts',ref).href;
let recorded=false;
registerHooks({resolve(specifier,context,next){if(context.parentURL?.startsWith(ref.href)&&specifier.startsWith('.')&&new URL(specifier,context.parentURL).href===dist){if(!recorded&&process.env.BT_REFERENCE_SOURCE_EVIDENCE){appendFileSync(process.env.BT_REFERENCE_SOURCE_EVIDENCE,JSON.stringify({kind:'source-import',path:'packages/adapters/bitwig/src/index.ts',reason:'exact_original_test_dist_import_to_actual_source'})+'\n');recorded=true;}return {url:source,shortCircuit:true};}return next(specifier,context);}});
