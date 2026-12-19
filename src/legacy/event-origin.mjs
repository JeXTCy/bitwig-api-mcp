const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const build=/^[0-9a-f]{64}$/;
/** Self-reported binding identity, not authentication or complete state freshness. */
export function eventScope(value) {
  return typeof value?.extensionInstanceId==='string' && uuid.test(value.extensionInstanceId)
    && typeof value?.buildId==='string' && build.test(value.buildId)
    ? {extensionInstanceId:value.extensionInstanceId,buildId:value.buildId} : null;
}
export function sameEventScope(a,b) {
  const x=eventScope(a),y=eventScope(b);
  return x!==null&&y!==null&&x.extensionInstanceId===y.extensionInstanceId&&x.buildId===y.buildId;
}
export function eventEnvelopeMatches(message,state) {
  return typeof message?.event==='string'&&message.event.length>0&&Object.hasOwn(message,'data')
    && sameEventScope(message,message.event==='state'?message.data:state);
}
