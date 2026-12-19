import { spawn } from 'node:child_process';

const version = '0.3.1';
const command = process.env.ComSpec ?? 'cmd.exe';
const commandLine = `npx --yes @wonderwhy-er/desktop-commander@${version} remote --disable-no-sleep`;
const childEnvironment = {};
for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
  if (process.env[key] !== undefined) childEnvironment[key] = process.env[key];
}
const child = spawn(command, ['/d', '/s', '/c', commandLine], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: childEnvironment
});

function redact(line) {
  return line
    .replace(/https?:\/\/\S+/gi, '[URL REDACTED]')
    .replace(/\b(user[_ -]?code|device[_ -]?code|access[_ -]?token|refresh[_ -]?token|authorization|bearer|token)\b\s*[:=]\s*([^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL REDACTED]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[ID REDACTED]')
    .replace(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/g, '[CODE REDACTED]');
}

function forward(label, stream) {
  let pending = '';
  const emit = line => process.stdout.write(`${label}: ${redact(line)}\n`);
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? '';
    for (const line of lines) emit(line);
  });
  stream.on('end', () => { if (pending) emit(pending); });
}

forward('remote-stdout', child.stdout);
forward('remote-stderr', child.stderr);
child.once('error', error => {
  process.stdout.write(`remote-launch-error: ${error.code ?? 'SPAWN_FAILED'}\n`);
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  process.stdout.write(`remote-exit: code=${code ?? 'null'} signal=${signal ?? 'none'}\n`);
  process.exitCode = code ?? 1;
});

process.once('SIGINT', () => { child.kill('SIGINT'); });
process.once('SIGTERM', () => { child.kill('SIGTERM'); });
