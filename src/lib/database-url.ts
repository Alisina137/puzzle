export function databaseUrl(value:string|undefined):string|undefined {
  if(!value)return value;
  const url=new URL(value);
  if(url.hostname.endsWith(".neon.tech")){
    if(!url.searchParams.has("connect_timeout"))url.searchParams.set("connect_timeout","15");
    if(!url.searchParams.has("pool_timeout"))url.searchParams.set("pool_timeout","15");
    if(!url.searchParams.has("connection_limit"))url.searchParams.set("connection_limit","3");
  }
  return url.toString();
}
