import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
await import('./check-current-release.mjs');
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const files=(await readdir(join(release.releaseDirectory,'test'))).filter(n=>n.endsWith('.test.mjs')).sort().map(n=>join(release.releaseDirectory,'test',n));
execFileSync(process.execPath,['--test',...files],{cwd:release.releaseDirectory,stdio:'inherit'});
