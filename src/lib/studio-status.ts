import {createHash} from "node:crypto";
import {access,stat} from "node:fs/promises";
import {constants} from "node:fs";
import path from "node:path";
export function workerHeartbeatKey():string{
 let scope="local";
 try{const url=new URL(process.env.DATABASE_URL||"");scope=url.hostname.replace("-pooler.","." )+url.pathname;}catch{}
 return "puzzleforge:heartbeat:v1:"+createHash("sha256").update(scope).digest("hex").slice(0,24);
}
export async function boundedCheck<T>(fn:()=>Promise<T>,fallback:T,ms=6000):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([Promise.resolve().then(fn).catch(()=>fallback),new Promise<T>(resolve=>{timer=setTimeout(()=>resolve(fallback),ms);})]);}finally{if(timer)clearTimeout(timer);}
}
export async function storageStatus():Promise<"available"|"unavailable"|"not initialized">{
 const target=path.resolve(process.env.STORAGE_PATH||"./storage","exports");
 let current=target;
 for(let i=0;i<20;i++){
  try{const info=await stat(current);if(!info.isDirectory())return "unavailable";await access(current,constants.R_OK|constants.W_OK|constants.X_OK);return current===target?"available":"not initialized";}
  catch(error){if((error as NodeJS.ErrnoException).code!=="ENOENT")return "unavailable";const parent=path.dirname(current);if(parent===current)return "unavailable";current=parent;}
 }
 return "unavailable";
}
