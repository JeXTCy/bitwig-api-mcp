import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
const api = process.env.BITWIG_API_DOCS || 'C:/Program Files/Bitwig Studio/resources/doc/control-surface/api';
const root = resolve(import.meta.dirname, '..');
const clean = s => s.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const entries = [];
async function walk(dir) {
  for (const file of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, file.name);
    if (file.isDirectory()) await walk(path);
    else if (file.name.endsWith('.html') && path.includes('controller')) {
      const text = await readFile(path, 'utf8');
      const type = path.slice(api.length + 1).replace(/[/\\]/g, '.').replace(/\.html$/, '');
      for (const block of text.matchAll(/<section class="detail"[^>]*>([\s\S]*?)<\/section>/g)) {
        const signature = block[1].match(/<div class="member-signature">([\s\S]*?)<\/div>/)?.[1];
        if (!signature) continue;
        const sig = clean(signature); const method = sig.match(/(\w+)\s*\(/)?.[1];
        if (!method) continue;
        entries.push({ type, method, signature: sig, since: Number(block[1].match(/API version (\d+)/)?.[1] || 1), deprecated: /Deprecated/.test(sig), description: clean(block[1].match(/<div class="block">([\s\S]*?)<\/div>/)?.[1] || ''), source: path, available: true, binding: 'inspect_runtime', verified: false });
      }
    }
  }
}
await walk(join(api, 'com', 'bitwig', 'extension', 'controller'));
const version = Math.max(...entries.map(e => e.since));
await mkdir(join(root, 'docs'), { recursive: true });
const report = { generatedAt: new Date().toISOString(), source: api, bitwigInstalledVersion: '6.1.0', highestDocumentedApiVersion: version, methodCount: entries.length, types: [...new Set(entries.map(e => e.type))], methods: entries };
await writeFile(join(root, 'docs/api-inventory.json'), JSON.stringify(report, null, 2));
const rows = entries.map(e => `| ${e.type.split('.').at(-1)} | ${e.signature.replaceAll('|', '\\|')} | ${/Value| get| is| name| count| position/.test(e.signature) ? 'API prüfen' : '—'} | ${/^void |Settable| set| inc|create|delete|launch/.test(e.signature) ? 'API prüfen' : '—'} | ${/Observer|Value/.test(e.signature) ? 'API' : '—'} | bitwig_api_inspect; Laufzeitbindung prüfen | Nein | API ${e.since}${e.deprecated ? '; deprecated' : ''} |`);
await writeFile(join(root, 'docs/BITWIG_API_CAPABILITY_MATRIX.md'), `# Bitwig API Capability Matrix\n\nQuelle: installierte Bitwig-6.1.0-Javadoc. Höchste dokumentierte API: ${version}. ${entries.length} Methodensignaturen. Diese Inventur belegt Existenz, nicht vollständige Implementierung oder erfolgreiche Ausführung. Read/Write-Marker sind Suchhinweise; Details und Verfügbarkeit der Objekthandles müssen geprüft werden. Runtime-Capabilities liefern genaue angebundene Methoden. Keine API-Limitierung aus einer fehlenden Implementierung ableiten.\n\n| Bereich | API-Funktion | Read | Write | Observe | MCP Tool | Verifiziert | Anmerkung |\n|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
console.log(JSON.stringify({ methods: entries.length, types: report.types.length, highestDocumentedApiVersion: version }));
