import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {recoverLibraryRead} from "@/lib/read-retry";
export const dynamic="force-dynamic";
export async function GET(){
 const session=await getServerSession(authOptions);
 if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
 const userId=session.user.id;
 const books=await recoverLibraryRead(()=>prisma.book.findMany({where:{userId},orderBy:[{updatedAt:"desc"},{id:"desc"}],select:{id:true,title:true,status:true,theme:true,puzzleCount:true,updatedAt:true,_count:{select:{bookPuzzles:true}}}}));
 const active=books.filter(b=>b.status!=="archived");
 const recent=active.slice(0,6);
 // Books retain status for legacy and newly tracked jobs.
 const running=active.filter(b=>["pending","generating"].includes(b.status));
 const attention=active.filter(b=>["failed","canceled"].includes(b.status)||(["ready","exported"].includes(b.status)&&b._count.bookPuzzles!==b.puzzleCount));
 return Response.json({activeProjects:active.length,needsReview:attention.length,activeJobs:running.length,recent,recentJobs:running.slice(0,5)}, {headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Unable to load workspace summary. Retry without changing saved data."},{status:503});}
}
