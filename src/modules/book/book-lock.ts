import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export function withOwnedBookLock<T>(bookId:string,userId:string,run:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
  return prisma.$transaction(async tx=>{
    const rows=await tx.$queryRaw<{id:string}[]>`SELECT id FROM books WHERE id = ${bookId} AND "userId" = ${userId} FOR UPDATE`;
    if(!rows.length)throw new Error("Book not found or unauthorized");
    return run(tx);
  },{maxWait:10000,timeout:30000});
}
