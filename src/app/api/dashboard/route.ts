import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {dashboardSummary} from "@/modules/dashboard-summary";
export const dynamic="force-dynamic";
export async function GET(){
 const session=await getServerSession(authOptions);
 if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 const userId=session.user.id;
 try{
  // Count in the database; never hydrate the entire library to render six cards.
  const result=await dashboardSummary(userId);
  return Response.json(result,{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Unable to load workspace summary. Retry without changing saved data."},{status:503});}
}
