import { prisma } from "@/lib/prisma";
import { retryDatabaseRead } from "@/lib/read-retry";

// A library read must not initialize a Redis queue or hide a database failure.
export function listOwnedBooks(userId: string) {
  return retryDatabaseRead(() => prisma.book.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { bookPuzzles: { select: { id: true } }, qualityReport: true },
  }));
}
