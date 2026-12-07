export function sameOrigin(origin:string|null,site:string|null,configured:string|undefined,requestUrl:string):boolean{
  if(site==="cross-site")return false;
  if(!origin)return true;
  try{
    const actual=new URL(requestUrl);
    const allowed=new URL(configured||requestUrl);
    const incoming=new URL(origin);
    if(incoming.origin===allowed.origin)return true;
    const local=(host:string)=>host==="127.0.0.1"||host==="localhost"||host==="[::1]";
    return local(allowed.hostname)&&local(actual.hostname)&&local(incoming.hostname)&&incoming.protocol===allowed.protocol&&incoming.port===allowed.port;
  }catch{return false;}
}
export function isSharedLibraryAdmin(email:string|null|undefined,configured:string|undefined):boolean{
  return Boolean(email&&configured&&email.trim().toLowerCase()===configured.trim().toLowerCase());
}
