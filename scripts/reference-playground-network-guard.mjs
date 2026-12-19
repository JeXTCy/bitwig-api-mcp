import net from 'node:net';
import {syncBuiltinESMExports} from 'node:module';
import {appendFileSync} from 'node:fs';
import {threadId} from 'node:worker_threads';

const evidence = process.env.BT_REFERENCE_NETWORK_EVIDENCE;
if (evidence) appendFileSync(evidence, JSON.stringify({kind: 'network-guard-loaded',
  pid: process.pid, threadId}) + '\n');
net.Socket.prototype.connect = function () {
  if (evidence) appendFileSync(evidence, JSON.stringify({kind: 'connection-blocked',
    pid: process.pid, threadId}) + '\n');
  throw Error('REFERENCE_PLAYGROUND_REAL_NETWORK_FORBIDDEN');
};
net.Server.prototype.listen = function () {
  if (evidence) appendFileSync(evidence, JSON.stringify({kind: 'listener-blocked',
    pid: process.pid, threadId}) + '\n');
  throw Error('REFERENCE_PLAYGROUND_REAL_LISTENER_FORBIDDEN');
};
syncBuiltinESMExports();
