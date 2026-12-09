import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {getServerSession} from 'next-auth';
import {authOptions} from '@/lib/auth';
import {withOwnedBookLock} from '@/modules/book/book-lock';
import {validatePuzzle,puzzleIdentity,puzzleKind} from '@/lib/book-integrity';
import {z} from 'zod';

export async function PATCH(req:Request,{ params: routeParams }:{params:Promise<{bookId:string}>}){
  const params = await routeParams;
  const session=await getServerSession(authOptions);
  if(!session?.user?.id)return Response.json({error:'Unauthorized'},{status:401});
  try{
  const parsed=z.object({expected:z.number().int().nonnegative(),actual:z.number().int().positive(),confirm:z.literal(true)}).safeParse(await readBoundedJson(req));
  if(!parsed.success)return Response.json({error:'Explicit count confirmation required'},{status:400});
    const count=await withOwnedBookLock(params.bookId,session.user.id,async tx=>{
      const book=await tx.book.findUniqueOrThrow({where:{id:params.bookId},include:{bookPuzzles:{include:{puzzleVersion:true,puzzle:true,solution:true}}}});
      if(['pending','generating','exporting','cancel-requested','archived'].includes(book.status))throw new Error('Wait until active work finishes');
      const links=book.bookPuzzles;
      if(book.puzzleCount!==parsed.data.expected||links.length!==parsed.data.actual)throw new Error('Book changed; reload before confirming');
      if(links.some(link=>link.puzzle.type!==puzzleKind(link.puzzleVersion.data)||link.puzzleVersion.puzzleId!==link.puzzleId||link.solution?.isValid===false||validatePuzzle(link.puzzleVersion.data,link.solution?.data).length>0))throw new Error('Fix invalid or missing solutions before confirming');
      if(new Set(links.map(link=>puzzleIdentity(link.puzzleVersion.data))).size!==links.length)throw new Error('Regenerate duplicate grids first');
      await tx.book.update({where:{id:book.id},data:{puzzleCount:links.length,status:'ready'}});
      return links.length;
    });
    const {QualityReportService}=await import("@/modules/quality/quality-report.service");
    await QualityReportService.generateReport(params.bookId).catch(()=>null);
    return Response.json({success:true,data:{puzzleCount:count}});
  }catch(error){if(error instanceof BodyLimitError)return Response.json({error:error.message},{status:413});return Response.json({error:error instanceof Error&&['Wait until active work finishes','Book changed; reload before confirming','Fix invalid or missing solutions before confirming','Regenerate duplicate grids first'].includes(error.message)?error.message:'Unable to confirm count. Verify ownership and connection.'},{status:409});}
}
