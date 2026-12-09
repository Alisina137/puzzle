export function safeReturnPath(value:string|null|undefined,origin="http://studio.local"):string{
 if(!value||value.startsWith("//")||value.includes("\\")||/[\x00-\x1f\x7f]/.test(value))return "/dashboard";
 try{const url=new URL(value,origin);if(url.origin!==new URL(origin).origin||!value.startsWith("/")&&!value.startsWith(origin+"/"))return "/dashboard";if(!(/^\/(dashboard|books|settings|help|projects|jobs|generators|library|templates|exports)(\/|$)/.test(url.pathname)))return "/dashboard";if(url.pathname.startsWith("/generators")&&!["/generators","/generators/word-search","/generators/maze","/generators/word-scramble","/generators/crossword","/generators/secret-code"].includes(url.pathname))return "/dashboard";return url.pathname+url.search+url.hash;}catch{return "/dashboard";}
}
