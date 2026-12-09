export function safeReturnPath(value:string|null|undefined):string{
 if(!value||!value.startsWith("/")||value.startsWith("//")||value.includes("\\")||/[\x00-\x1f\x7f]/.test(value))return "/dashboard";
 try{const url=new URL(value,"http://studio.local");if(url.origin!=="http://studio.local")return "/dashboard";if(!(/^\/(dashboard|books|settings|help)(\/|$)/.test(url.pathname)))return "/dashboard";return url.pathname+url.search+url.hash;}catch{return "/dashboard";}
}
