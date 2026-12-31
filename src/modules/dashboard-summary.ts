import {prisma} from "@/lib/prisma";
import {recoverLibraryRead} from "@/lib/read-retry";
const select={id:true,title:true,status:true,theme:true,puzzleCount:true,updatedAt:true,_count:{select:{bookPuzzles:true}}} as const;
export async function dashboardSummary(userId:string){
 return recoverLibraryRead(async()=>{
   const [activeProjects,activeJobs,recent,recentJobs,attention]=await Promise.all([
    prisma.book.count({where:{userId,status:{not:"archived"}}}),
    prisma.book.count({where:{userId,status:{in:["pending","generating"]}}}),
    prisma.book.findMany({where:{userId,status:{not:"archived"}},orderBy:[{updatedAt:"desc"},{id:"desc"}],take:6,select}),
    prisma.book.findMany({where:{userId,status:{in:["pending","generating"]}},orderBy:[{updatedAt:"desc"},{id:"desc"}],take:5,select}),
    prisma.$queryRaw<{n:bigint}[]>`SELECT count(*) AS n FROM books b WHERE b."userId"=${userId} AND
      (b.status IN ('failed','canceled') OR (b.status IN ('ready','exported') AND
       (SELECT count(*) FROM book_puzzles p WHERE p."bookId"=b.id) <> b."puzzleCount"))`
   ]);
   return {activeProjects,activeJobs,recent,recentJobs,needsReview:Number(attention[0]?.n??0)};
  });
}
