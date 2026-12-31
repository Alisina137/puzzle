import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {retryDatabaseRead} from "@/lib/read-retry";

// One authorized, ordered snapshot for the editor. Do not make the page wait
// for a second project metadata request or fetch a different owner's book.
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const headers={"Cache-Control":"private, no-store"};
 try{
  const session=await getServerSession(authOptions);
  if(!session?.user?.id)return Response.json({error:"Please sign in again"},{status:401,headers});
  const {id}=await params;
  if(!id||id.length>200)return Response.json({error:"Project unavailable"},{status:404,headers});
  const book=await retryDatabaseRead(()=>prisma.book.findFirst({
   where:{id,userId:session.user.id},
   select:{id:true,title:true,theme:true,puzzleCount:true,status:true,qualityScore:true,updatedAt:true,generationSettings:true,
    generationJobs:{orderBy:{createdAt:"desc"},take:1,select:{id:true,status:true}},
    bookPuzzles:{orderBy:[{position:"asc"},{id:"asc"}],select:{
     id:true,position:true,displayNumber:true,
     puzzle:{select:{id:true,difficulty:true,qualityScore:true,data:true}},
     puzzleVersion:{select:{id:true,versionNumber:true,data:true}},
     solution:{select:{id:true,data:true}}
    }}
   }
  }));
  return book?Response.json({data:book},{headers}):Response.json({error:"Project unavailable"},{status:404,headers});
 }catch{return Response.json({error:"Could not load the project. Please retry."},{status:503,headers});}
}
