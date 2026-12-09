import { prisma } from "@/lib/prisma";
import { recoverLibraryRead } from "@/lib/read-retry";

// A library read must not initialize a Redis queue or hide a database failure.
export function listOwnedBooks(userId: string) {
  return recoverLibraryRead(() => prisma.book.findMany({
    where: { userId,status:{not:"archived"} },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { bookPuzzles: { select: { id: true } }, qualityReport: true },
  }));
}
