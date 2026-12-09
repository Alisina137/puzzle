import {createHash} from "node:crypto";
import Redis from "ioredis";
const state=globalThis as typeof globalThis & {puzzleAuthRedis?:Redis;puzzleAuthLimits?:Map<string,{count:number;expires:number}>};
const LIMITS={login:20,register:10} as const;
const SCRIPT="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";
function connection(){
  if(!state.puzzleAuthRedis){
    const r=new Redis(process.env.REDIS_URL||"",{lazyConnect:true,enableOfflineQueue:false,connectTimeout:1500,commandTimeout:1500,maxRetriesPerRequest:0,retryStrategy:n=>Math.min(1000*n,10000)});
    r.on("error",()=>{});state.puzzleAuthRedis=r;
    void r.connect().catch(()=>{});
  }
  return state.puzzleAuthRedis;
}
export async function allowAuthAttempt(kind:keyof typeof LIMITS):Promise<boolean>{
  // Global per-operation limit is appropriate for this loopback-only single-user app.
  // Do not trust forwarded IP headers. Never store passwords or email addresses.
  const key="puzzle:auth-limit:"+createHash("sha256").update(kind).digest("hex");
  const now=Date.now(),limit=LIMITS[kind];
  // Enforce the local limit even during Redis recovery; keep login usable if Redis is offline.
  const local=state.puzzleAuthLimits??=new Map();
  let entry=local.get(key);
  if(!entry||entry.expires<=now){entry={count:0,expires:now+60000};local.set(key,entry);}
  if(++entry.count>limit)return false;
  try{const client=connection();if(client.status!=="ready")return true;return Number(await client.eval(SCRIPT,1,key,"60"))<=limit;}
  catch{return true;}
}
