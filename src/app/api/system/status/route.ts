import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {producerConnection,isRedisConfigured} from "@/lib/redis";
import {boundedCheck,storageStatus,workerHeartbeatKey} from "@/lib/studio-status";
import manifest from "../../../../../package.json";
export const dynamic="force-dynamic";
export async function GET(){
 const session=await getServerSession(authOptions);
 if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 const [database,queue,storage]=await Promise.all([
  boundedCheck(async()=>{await prisma.$queryRaw`SELECT 1`;return "available";},"unavailable"),
  boundedCheck(async()=>{
    if(!isRedisConfigured())return {state:"not configured",lastHeartbeat:null as string|null,worker:"unknown"};
    if(await producerConnection.ping()!=="PONG")throw new Error("Unavailable");
    const raw=await producerConnection.get(workerHeartbeatKey());
    const timestamp=raw?Number(raw):0;
    const valid=Number.isFinite(timestamp)&&timestamp>0&&timestamp<=Date.now()+5000;
    return {state:"available",lastHeartbeat:valid?new Date(timestamp).toISOString():null,worker:valid&&Date.now()-timestamp<=45000?"online":"not detected"};
  },{state:"unavailable",lastHeartbeat:null,worker:"unknown"}),
  boundedCheck(storageStatus,"unavailable" as const)
 ]);
 return Response.json({database,queue:queue.state,worker:queue.worker,lastHeartbeat:queue.lastHeartbeat,storage,version:manifest.version,environment:"Local workspace",checkedAt:new Date().toISOString()},{headers:{"Cache-Control":"private, no-store"}});
}
