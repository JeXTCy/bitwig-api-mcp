// Discovery needs the SDK receiver; mutations retain the session outcome guard.
export function createSmokeClient(client,owned){
 return {listTools:(...args)=>client.listTools(...args),callTool:(...args)=>owned.client.callTool(...args)};
}
