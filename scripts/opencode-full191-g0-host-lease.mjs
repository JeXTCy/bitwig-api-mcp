export const FULL191_G0_HELD_HOST_LEASES = Object.freeze([
  Object.freeze({
    pid: 48512,
    processStartedAt: '2026-10-23T19:40:20.2066292Z'
  })
]);

export function isFull191G0HeldHostLease(host) {
  return FULL191_G0_HELD_HOST_LEASES.some(lease =>
    host?.pid === lease.pid && host?.processStartedAt === lease.processStartedAt
  );
}

export function powershellFull191G0HeldHostLeaseGuard() {
  const keys = FULL191_G0_HELD_HOST_LEASES
    .map(({ pid, processStartedAt }) => `'${pid}|${processStartedAt}'`)
    .join(',');
  return `if(@(${keys}) -contains ($pidValue.ToString()+'|'+$processStartedAt)){throw 'FULL191_G0_HELD_HOST_FORBIDDEN'}`;
}
